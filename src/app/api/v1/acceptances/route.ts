import { type NextRequest, NextResponse } from "next/server";

import { z } from "zod";

import { withApiHandler } from "@/lib/api-handler";
import { auditLog, getClientInfo } from "@/lib/audit";
import { sendInterestReceivedEmail } from "@/lib/email";
import { logger } from "@/lib/logger";
import { deriveNeedOffers } from "@/lib/need-offers";
import { createNotification } from "@/lib/notifications";
import { requireVerifiedParticipation } from "@/lib/participation";
import { prisma } from "@/lib/prisma";
import { rateLimit, getRateLimitIdentifier } from "@/lib/rate-limit";
import { detectRegulatedTrade, hasVerifiedLicence } from "@/lib/regulated-trades";
import { isIdPrefixLike, isUuid, resolveEntityId } from "@/lib/resolve-id";
import { createClient } from "@/lib/supabase/server";

const createSchema = z.object({
  needId: z.string().uuid(),
  message: z.string().max(1000).optional(),
  // Offers v2: which offer lines the fulfiller is taking (1–3). Posted as a
  // set so a "combine" post can be taken as several (or all) offers. The
  // element cap is loose — the route checks against the post's actual offer
  // count so stale clients get a friendly message, not a schema error.
  offerIndexes: z.array(z.number().int().min(0).max(9)).max(3).optional(),
  // Legacy alias kept for old clients — mapped into a single-element set.
  offerIndex: z.number().int().min(0).max(2).optional().nullable(),
});

export const POST = withApiHandler(async (req: NextRequest) => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!user.email_confirmed_at) {
    return NextResponse.json(
      { error: "Email verification required", code: "EMAIL_NOT_VERIFIED" },
      { status: 403 }
    );
  }

  const participation = await requireVerifiedParticipation(user.id);
  if (!participation.ok) return participation.response;

  // Rate limit: 10 expressions of interest per hour per user
  const limit = await rateLimit(
    getRateLimitIdentifier(req, user.id),
    {
      windowMs: 60 * 60_000,
      maxRequests: 10,
    },
    "acceptances-post"
  );
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many expressions of interest. Please try again later." },
      { status: 429 }
    );
  }

  const body = await req.json();
  // Accept unique id prefixes (as printed in terminal tables) for needId;
  // leave clearly malformed ids to schema validation (400)
  if (
    body?.needId &&
    typeof body.needId === "string" &&
    !isUuid(body.needId) &&
    isIdPrefixLike(body.needId)
  ) {
    const resolved = await resolveEntityId("need", body.needId);
    if (!resolved) {
      return NextResponse.json({ error: "Need not found" }, { status: 404 });
    }
    body.needId = resolved;
  }
  const parseResult = createSchema.safeParse(body);
  if (!parseResult.success) {
    return NextResponse.json({ error: parseResult.error.issues }, { status: 400 });
  }
  const { needId, message, offerIndexes: rawOfferIndexes, offerIndex } = parseResult.data;

  // Verify need exists and is open
  const need = await prisma.need.findUnique({
    where: { id: needId },
    select: {
      status: true,
      posterId: true,
      title: true,
      offerType: true,
      offerDescription: true,
      offerValue: true,
      offers: true,
      offerSelection: true,
      requiredSkills: { select: { name: true } },
    },
  });

  if (!need) {
    return NextResponse.json({ error: "Need not found" }, { status: 404 });
  }
  if (need.status !== "open") {
    return NextResponse.json({ error: "Need is not open" }, { status: 400 });
  }

  // The chosen offer lines must exist and obey the post's selection mode:
  // "pick_one" = exactly one line; "pick_one_or_all" = one line or the whole
  // set; "bundle" = every line is included, the fulfiller doesn't pick
  // (legacy "combine" rows behave like "pick_one_or_all"). Empty set = the
  // legacy flow where the poster decides.
  const offerLines = deriveNeedOffers(need.offers, {
    offerType: need.offerType,
    offerDescription: need.offerDescription,
    offerValue: need.offerValue,
  });
  let selection = need.offerSelection ?? "pick_one";
  if (selection === "combine") selection = "pick_one_or_all"; // legacy alias
  if (offerLines.length <= 1) selection = "pick_one";
  let chosen: number[] | undefined =
    selection === "bundle"
      ? offerLines.map((_, i) => i)
      : rawOfferIndexes
        ? [...new Set(rawOfferIndexes)].sort((a, b) => a - b)
        : offerIndex != null
          ? [offerIndex]
          : undefined;
  if (chosen && chosen.length === 0) chosen = undefined;
  if (chosen) {
    if (chosen.some((i) => i >= offerLines.length)) {
      return NextResponse.json(
        { error: "That offer isn't available on this post anymore." },
        { status: 400 }
      );
    }
    if (selection === "pick_one" && chosen.length > 1) {
      return NextResponse.json(
        {
          error:
            "This post takes one offer per person — pick a single offer, or ask the poster if they'd allow the full bundle.",
        },
        { status: 400 }
      );
    }
    if (selection === "pick_one_or_all" && chosen.length > 1 && chosen.length < offerLines.length) {
      return NextResponse.json(
        {
          error:
            "This post takes a single offer or the whole bundle — pick one offer, or tick all of them.",
        },
        { status: 400 }
      );
    }
  }

  // Prevent accepting your own need
  const profile = await prisma.profile.findUnique({
    where: { userId: user.id },
    select: { id: true, fullName: true },
  });

  if (!profile) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  if (need.posterId === profile.id) {
    return NextResponse.json({ error: "Cannot accept your own need" }, { status: 400 });
  }

  // NSW licensed-work gating: needs naming a regulated trade may only be
  // fulfilled by users holding a matching verified licence credential.
  const regulatedTrade = detectRegulatedTrade({
    title: need.title,
    skills: need.requiredSkills.map((s) => s.name),
  });
  if (regulatedTrade) {
    const licences = await prisma.credential.findMany({
      where: { profileId: profile.id, type: "license", isVerified: true },
      select: { type: true, title: true, isVerified: true },
    });
    if (!hasVerifiedLicence(licences, regulatedTrade)) {
      return NextResponse.json(
        {
          error: `This need involves ${regulatedTrade.label} work, which NSW law requires to be carried out by a licensed tradesperson. Add a verified ${regulatedTrade.licenceLabel} to your credentials to fulfil it.`,
          code: "LICENCE_REQUIRED",
          trade: regulatedTrade.id,
        },
        { status: 403 }
      );
    }
  }

  // Check for existing acceptance
  const existing = await prisma.acceptance.findFirst({
    where: { needId, userId: profile.id },
  });

  if (existing) {
    return NextResponse.json(
      { error: "You have already expressed interest in this need" },
      { status: 400 }
    );
  }

  let acceptance;
  try {
    acceptance = await prisma.acceptance.create({
      data: {
        needId,
        userId: profile.id,
        message: message || null,
        offerIndexes: chosen ?? [],
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            avatarUrl: true,
            ratingAvg: true,
            skills: true,
          },
        },
      },
    });
  } catch (err) {
    // Race-safe guard behind the check above: the (needId, userId) unique
    // constraint rejects double-clicks and concurrent submissions.
    if (typeof err === "object" && err !== null && (err as { code?: string }).code === "P2002") {
      return NextResponse.json(
        { error: "You have already expressed interest in this need" },
        { status: 409 }
      );
    }
    throw err;
  }

  // Notify need poster
  try {
    const posterProfile = await prisma.profile.findUnique({
      where: { id: need.posterId },
      select: { email: true, fullName: true },
    });
    if (posterProfile?.email) {
      await sendInterestReceivedEmail(
        posterProfile.email,
        need.title,
        profile.fullName || "Someone"
      );
    }
    // In-app notification
    await createNotification({
      userId: need.posterId,
      type: "interest",
      title: "New interest received",
      body: `${profile.fullName || "Someone"} is interested in your need: "${need.title}"`,
      data: { needId, acceptanceId: acceptance.id },
    });
  } catch (emailErr) {
    logger.error("Failed to send offer email:", emailErr instanceof Error ? emailErr : undefined);
  }

  const { ip, userAgent } = getClientInfo(req);
  await auditLog({
    event: "INTEREST_EXPRESSED",
    userId: user.id,
    email: user.email,
    ip,
    userAgent,
    path: "/api/v1/acceptances",
    metadata: { needId, acceptanceId: acceptance.id },
  });

  return NextResponse.json({ acceptance }, { status: 201 });
});
