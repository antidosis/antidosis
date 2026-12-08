import { type NextRequest, NextResponse } from "next/server";

import { type Prisma } from "@prisma/client";

import { withApiHandler } from "@/lib/api-handler";
import { auditLog, getClientInfo } from "@/lib/audit";
import { getBusinessPostingEligibility } from "@/lib/business-posting";
import { GIFT_REQUEST_OPEN_LIMIT, giftRequestExpiry, giveawayExpiry } from "@/lib/categories";
import { moderationFlagValue, rejectionMessage, screenContent } from "@/lib/content-screen";
import { isValidCentralCoastSuburb } from "@/lib/data/central-coast-suburbs";
import { sendAdminAlert, sendRegulatedWorkEmail } from "@/lib/email";
import { awardXp } from "@/lib/gamification";
import { logger } from "@/lib/logger";
import { primaryOfferFields, stripOfferValues } from "@/lib/need-offers";
import { requireVerifiedParticipation } from "@/lib/participation";
import { prisma } from "@/lib/prisma";
import { professionDisplayLabel } from "@/lib/professions";
import { getPublicNeeds } from "@/lib/public-content";
import { rateLimit, getRateLimitIdentifier } from "@/lib/rate-limit";
import {
  credentialTypeLabel,
  detectRegulatedWork,
  regulatedRequirementMessage,
} from "@/lib/regulated-work";
import { createNeedSchema } from "@/lib/schemas";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { sanitizeUrlArray } from "@/lib/security/url";
import { createClient } from "@/lib/supabase/server";

export const GET = withApiHandler(async (req: NextRequest) => {
  const { searchParams } = new URL(req.url);
  const requestedPage = Number.parseInt(searchParams.get("page") || "1", 10);
  const requestedLimit = Number.parseInt(searchParams.get("limit") || "12", 10);
  const data = await getPublicNeeds({
    q: searchParams.get("q")?.slice(0, 100),
    skill: searchParams.get("skill")?.slice(0, 50),
    offerType: searchParams.get("type") ?? undefined,
    location: searchParams.get("location")?.slice(0, 100),
    category: searchParams.get("category")?.slice(0, 50),
    page: Number.isFinite(requestedPage) ? Math.max(1, requestedPage) : 1,
    limit: Number.isFinite(requestedLimit) ? Math.min(50, Math.max(1, requestedLimit)) : 12,
  });

  return NextResponse.json(data, {
    headers: {
      // Fresh posts must be visible immediately — no shared caching.
      "Cache-Control": "no-store",
    },
  });
});

export const POST = withApiHandler(async (req: NextRequest) => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  if (!user.email_confirmed_at) {
    return NextResponse.json(
      { error: "Email verification required", code: "EMAIL_NOT_VERIFIED" },
      { status: 403 }
    );
  }

  const participation = await requireVerifiedParticipation(user.id);
  if (!participation.ok) return participation.response;

  // Rate limit: 5 needs per hour per user
  const limit = await rateLimit(
    getRateLimitIdentifier(req, user.id),
    {
      windowMs: 60 * 60_000,
      maxRequests: 5,
    },
    "needs-post"
  );
  if (!limit.allowed) {
    return NextResponse.json({ error: "Too many posts. Please try again later." }, { status: 429 });
  }

  const profile = await prisma.profile.findUnique({
    where: { userId: user.id },
  });

  if (!profile) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = createNeedSchema.safeParse(body);
  if (!parsed.success) {
    const messages = parsed.error.issues.map((e) => `${e.path.join(".")}: ${e.message}`);
    return NextResponse.json({ error: messages.join("; ") }, { status: 400 });
  }
  const data = parsed.data;

  // Offers v2: typed offer lines (≤3, e.g. "SEO work, a pentest, or $20").
  // The first line is the primary offer — it mirrors into the legacy
  // offerType/offerDescription/offerValue columns so mobile builds, list
  // filters and SERR exports keep working unchanged.
  const rawOfferLines = data.offers?.length ? data.offers : null;
  const offerLines = rawOfferLines
    ? rawOfferLines.map((line) => ({
        type: line.type,
        description: sanitizePlainText(line.description),
        valueLow: line.valueLow ?? null,
        valueHigh: line.valueHigh ?? null,
      }))
    : null;
  const primaryOffer = primaryOfferFields(offerLines);
  const effectiveOfferType = primaryOffer?.offerType ?? data.offerType;

  if (data.allowUrgentContact && (!profile.mobileVerified || !profile.mobile)) {
    return NextResponse.json(
      {
        error: "Verify your mobile before offering direct urgent contact.",
        code: "URGENT_CONTACT_NOT_AVAILABLE",
      },
      { status: 400 }
    );
  }

  // Trial restriction: Central Coast NSW only
  if (!data.isLocal || !data.locationName || !isValidCentralCoastSuburb(data.locationName)) {
    return NextResponse.json(
      { error: "Only Central Coast NSW locations are available during the trial period." },
      { status: 400 }
    );
  }

  // Business posting is verified against the live directory listing, and the
  // business identity is snapshotted onto the need — later profile edits must
  // never rewrite who the counterparty was.
  let posterBusinessName: string | null = null;
  let posterAbn: string | null = null;
  if (data.postedAs === "business") {
    const eligibility = await getBusinessPostingEligibility(profile.id);
    if (!eligibility.eligible) {
      return NextResponse.json(
        {
          error: eligibility.reason ?? "Business posting is not available for this account.",
          code: "BUSINESS_POSTING_NOT_AVAILABLE",
        },
        { status: 403 }
      );
    }
    posterBusinessName = eligibility.businessName;
    posterAbn = eligibility.abn;
  }

  // Regulated work (children, older people, people with disability) needs a
  // verified credential before the need can be posted — same gate as the
  // directory specialties, enforced here on the need's title and skills.
  const regulatedWork = detectRegulatedWork({
    title: data.title,
    skills: data.requiredSkills,
  });
  if (regulatedWork) {
    const verifiedCredential = await prisma.credential.findFirst({
      where: {
        profileId: profile.id,
        type: { in: regulatedWork.requirement.credentialTypes },
        isVerified: true,
      },
      select: { id: true },
    });
    if (!verifiedCredential) {
      const credentialName = regulatedWork.requirement.credentialTypes
        .map(credentialTypeLabel)
        .join(" or ");

      // Tell the member exactly what's missing and how to fix it, and alert
      // the admin inbox (fire-and-forget — never blocks the 403).
      try {
        if (user.email) {
          await sendRegulatedWorkEmail(user.email, data.title, credentialName, [
            "Open your Dashboard and go to Trust & ID.",
            `Add a new credential and choose ${credentialName}.`,
            "Upload a clear photo or PDF of the document.",
            "We review documents within one business day and email you once it's verified.",
            "Then post your need again — the check happens automatically.",
          ]);
        }
        await sendAdminAlert("Regulated work attempt blocked", [
          `Member: ${user.email || user.id}`,
          `Attempted need: "${data.title}" (${professionDisplayLabel(regulatedWork.profession)})`,
          `Missing credential: ${credentialName}`,
        ]);
      } catch (emailErr) {
        logger.error(
          "Regulated work email failed:",
          emailErr instanceof Error ? emailErr : undefined
        );
      }

      return NextResponse.json(
        {
          error: regulatedRequirementMessage(
            professionDisplayLabel(regulatedWork.profession),
            regulatedWork.requirement
          ),
          code: "REGULATED_CREDENTIAL_REQUIRED",
        },
        { status: 403 }
      );
    }
  }

  // Giveaway integrity: a giveaway asks for nothing in return, so dollar
  // values are meaningless (and would pollute the SERR export, which reads
  // offerValue as consideration received) and there is no exchange to
  // contract. A money offer contradicts the mode outright, and offering
  // nothing means there is nothing to give away.
  const isGiveaway = data.needCategory === "free-giveaway";
  if (isGiveaway && effectiveOfferType === "money") {
    return NextResponse.json(
      { error: "A giveaway can't offer money — choose goods or a service you're giving away." },
      { status: 400 }
    );
  }
  if (isGiveaway && effectiveOfferType === "nothing") {
    return NextResponse.json(
      { error: "A giveaway needs something to give — choose a service or an item." },
      { status: 400 }
    );
  }

  // Community asks are the mirror of giveaways: the poster asks for help
  // with nothing offered in return, so no contracts and no dollar values.
  // Giving is unlimited, asking is rationed to GIFT_REQUEST_OPEN_LIMIT open
  // asks per member.
  const isGiftRequest = data.needCategory === "gift-request";
  if (isGiftRequest) {
    if (effectiveOfferType !== "nothing" || offerLines) {
      return NextResponse.json(
        { error: "A community ask offers nothing in return — set the offer side to nothing." },
        { status: 400 }
      );
    }
    const openAsks = await prisma.need.count({
      where: {
        posterId: profile.id,
        status: "open",
        needCategory: "gift-request",
        // Expired asks awaiting the sweep must not eat the ration.
        OR: [{ deadline: null }, { deadline: { gte: new Date() } }],
      },
    });
    if (openAsks >= GIFT_REQUEST_OPEN_LIMIT) {
      return NextResponse.json(
        {
          error: `You already have ${GIFT_REQUEST_OPEN_LIMIT} open community asks. Once one is resolved or expires, you can post another — giving is unlimited, asking is rationed.`,
        },
        { status: 400 }
      );
    }
  }

  const freeExchange = isGiveaway || isGiftRequest;

  // Prohibited-content screening. Deny-tier terms (explicit solicitation,
  // named weapons/drugs) reject the post outright and alert the admin
  // inbox; flag-tier terms (ambiguous phrasing) quarantine the post —
  // it's created but hidden from the public list until an admin reviews.
  const screenHit = screenContent(
    data.title,
    data.description,
    primaryOffer?.offerDescription ?? data.offerDescription,
    ...(offerLines?.map((line) => line.description) ?? [])
  );
  if (screenHit?.tier === "deny") {
    try {
      await sendAdminAlert("Prohibited content blocked at posting", [
        `Member: ${user.email || user.id}`,
        `Category: ${screenHit.category} (matched "${screenHit.term}")`,
        `Title: "${data.title}"`,
      ]);
    } catch (alertErr) {
      logger.error(
        "Prohibited-content alert failed:",
        alertErr instanceof Error ? alertErr : undefined
      );
    }
    const { ip, userAgent } = getClientInfo(req);
    await auditLog({
      event: "PROHIBITED_CONTENT_BLOCKED",
      userId: user.id,
      email: user.email,
      ip,
      userAgent,
      path: "/api/v1/needs",
      metadata: { category: screenHit.category, term: screenHit.term, title: data.title },
    });
    return NextResponse.json(
      { error: rejectionMessage(screenHit), code: "PROHIBITED_CONTENT" },
      { status: 400 }
    );
  }
  const moderationFlag = screenHit?.tier === "flag" ? moderationFlagValue(screenHit) : null;
  if (moderationFlag) {
    try {
      await sendAdminAlert("Post quarantined for content review", [
        `Member: ${user.email || user.id}`,
        `Flag: ${moderationFlag}`,
        `Title: "${data.title}"`,
        "Review in the admin dashboard — clear the flag to publish, or remove the post.",
      ]);
    } catch (alertErr) {
      logger.error("Quarantine alert failed:", alertErr instanceof Error ? alertErr : undefined);
    }
  }

  const need = await prisma.need.create({
    data: {
      posterId: profile.id,
      postedAs: data.postedAs,
      posterBusinessName,
      posterAbn,
      title: sanitizePlainText(data.title),
      description: sanitizePlainText(data.description),
      needCategory: data.needCategory ? sanitizePlainText(data.needCategory) : undefined,
      offerType: effectiveOfferType,
      offerDescription: primaryOffer?.offerDescription ?? sanitizePlainText(data.offerDescription),
      offerValue: freeExchange ? null : (primaryOffer?.offerValue ?? data.offerValue),
      // Asks pin "nothing" as the offer — store an empty list so readers
      // never derive a phantom offer line from the legacy fallback. Giveaways
      // keep their lines but carry no consideration. Everything else stores
      // the lines exactly as offered.
      offers: (isGiftRequest
        ? []
        : offerLines
          ? isGiveaway
            ? stripOfferValues(offerLines)
            : offerLines
          : undefined) as Prisma.InputJsonValue | undefined,
      // Alternatives vs combinations only mean something with 2+ lines.
      offerSelection:
        !isGiftRequest && offerLines && offerLines.length > 1
          ? (data.offerSelection ?? "pick_one")
          : null,
      needValue: freeExchange ? null : (data.needValue ?? null),
      needValueLow: freeExchange ? null : (data.needValue ?? null),
      needValueHigh: freeExchange ? null : (data.needValueHigh ?? null),
      isLocal: data.isLocal,
      locationName: data.locationName ? sanitizePlainText(data.locationName) : undefined,
      destinationName: data.destinationName ? sanitizePlainText(data.destinationName) : null,
      latitude: data.latitude,
      longitude: data.longitude,
      urgency: isGiveaway ? 0 : data.urgency,
      allowUrgentContact: isGiveaway ? false : data.allowUrgentContact,
      deadline: isGiftRequest
        ? giftRequestExpiry()
        : isGiveaway
          ? giveawayExpiry(data.deadline)
          : data.deadline
            ? new Date(data.deadline)
            : null,
      timeRange: data.timeRange ? sanitizePlainText(data.timeRange) : null,
      availableDays: data.availableDays ?? null,
      images: isGiveaway ? [] : sanitizeUrlArray(data.images),
      offerImages: isGiftRequest ? [] : sanitizeUrlArray(data.offerImages),
      requiresContract: freeExchange ? false : data.requiresContract,
      moderationFlag,
      moderationFlaggedAt: moderationFlag ? new Date() : null,
      requiredSkills: {
        create: data.requiredSkills.map((name) => ({ name: sanitizePlainText(name) })),
      },
    },
    include: {
      requiredSkills: true,
      poster: {
        select: {
          id: true,
          fullName: true,
          avatarUrl: true,
          ratingAvg: true,
        },
      },
    },
  });

  await awardXp(profile.id, "post_need", need.id);

  const { ip, userAgent } = getClientInfo(req);
  await auditLog({
    event: "NEED_CREATED",
    userId: user.id,
    email: user.email,
    ip,
    userAgent,
    path: "/api/v1/needs",
    metadata: { needId: need.id, title: need.title, postedAs: need.postedAs },
  });

  return NextResponse.json({ need }, { status: 201 });
});
