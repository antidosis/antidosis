import { type NextRequest, NextResponse } from "next/server";

import { type Prisma } from "@prisma/client";

import { withApiHandler } from "@/lib/api-handler";
import { getBusinessPostingEligibility } from "@/lib/business-posting";
import { GIFT_REQUEST_OPEN_LIMIT, giftRequestExpiry, giveawayExpiry } from "@/lib/categories";
import { moderationFlagValue, rejectionMessage, screenContent } from "@/lib/content-screen";
import { isValidCentralCoastSuburb } from "@/lib/data/central-coast-suburbs";
import { sendAdminAlert } from "@/lib/email";
import { primaryOfferFields, stripOfferValues } from "@/lib/need-offers";
import { requireVerifiedParticipation } from "@/lib/participation";
import { prisma } from "@/lib/prisma";
import { resolveEntityId } from "@/lib/resolve-id";
import { updateNeedSchema } from "@/lib/schemas";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { sanitizeUrlArray } from "@/lib/security/url";
import { createClient } from "@/lib/supabase/server";

export const GET = withApiHandler(
  async (req: NextRequest, _ctx, { params }: { params: { id: string } }) => {
    // Accept full UUIDs or unique id prefixes (as printed in terminal tables)
    const needId = await resolveEntityId("need", params.id);
    if (!needId) {
      return NextResponse.json({ error: "Need not found" }, { status: 404 });
    }

    const supabase = await createClient();

    // Auth and the core need row race each other — the poster select is the
    // full one for everyone; guest fields are normalised away below, so the
    // query no longer waits on knowing who's asking.
    const [
      {
        data: { user },
      },
      need,
    ] = await Promise.all([
      supabase.auth.getUser(),
      prisma.need.findUnique({
        where: { id: needId },
        include: {
          poster: {
            select: {
              id: true,
              fullName: true,
              avatarUrl: true,
              bio: true,
              ratingAvg: true,
              ratingCount: true,
              locationName: true,
              isVerified: true,
              isPro: true,
              jobsCompleted: true,
              skills: true,
              socialLinks: { where: { isPublic: true } },
            },
          },
          requiredSkills: true,
          _count: { select: { watches: true } },
        },
      }),
    ]);
    const isAuthenticated = !!user;

    if (!need) {
      return NextResponse.json({ error: "Need not found" }, { status: 404 });
    }

    // The viewer's profile id decides which acceptances/contracts they see —
    // one lookup, then everything else batches in parallel.
    let profileId: string | null = null;
    if (user) {
      const profile = await prisma.profile.findUnique({
        where: { userId: user.id },
        select: { id: true },
      });
      profileId = profile?.id ?? null;
    }
    const isPoster = profileId !== null && need.posterId === profileId;

    const acceptanceSelect = {
      id: true,
      userId: true,
      message: true,
      status: true,
      // Offers v2: which offer lines this fulfiller is taking (empty = the
      // legacy flow where the poster decides).
      offerIndexes: true,
      posterMarkedComplete: true,
      fulfillerMarkedComplete: true,
      user: {
        select: {
          id: true,
          fullName: true,
          avatarUrl: true,
          bio: true,
          locationName: true,
          isVerified: true,
          ratingAvg: true,
          ratingCount: true,
          jobsCompleted: true,
          skills: true,
          credentials: {
            select: { id: true, title: true, issuedBy: true, isVerified: true },
          },
        },
      },
    } as const;

    const [acceptances, contracts, watch] = await Promise.all([
      // Poster sees all acceptances; a signed-in non-poster sees only their
      // own; guests see none.
      isPoster
        ? prisma.acceptance.findMany({
            where: { needId: need.id, status: { not: "removed" } },
            select: acceptanceSelect,
          })
        : profileId
          ? prisma.acceptance.findMany({
              where: { needId: need.id, userId: profileId },
              select: acceptanceSelect,
            })
          : Promise.resolve([]),
      isPoster
        ? prisma.contract.findMany({
            where: { needId: need.id, status: { not: "cancelled" } },
            include: {
              partyA: { select: { id: true, fullName: true } },
              partyB: { select: { id: true, fullName: true } },
            },
          })
        : Promise.resolve([]),
      profileId
        ? prisma.needWatch.findUnique({
            where: { needId_userId: { needId: need.id, userId: profileId } },
            select: { id: true },
          })
        : Promise.resolve(null),
    ]);
    const isWatching = !!watch;

    const merged = { ...need, acceptances, contracts };

    // Normalize poster fields for guests so the client doesn't crash
    const safeNeed =
      !isAuthenticated && merged.poster
        ? {
            ...merged,
            poster: {
              ...merged.poster,
              bio: null,
              ratingAvg: 0,
              ratingCount: 0,
              locationName: null,
              isPro: false,
              jobsCompleted: 0,
              skills: [],
              socialLinks: [],
            },
          }
        : merged;

    return NextResponse.json({ need: safeNeed, isWatching });
  }
);

export const PATCH = withApiHandler(
  async (req: NextRequest, _ctx, { params }: { params: { id: string } }) => {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const participation = await requireVerifiedParticipation(user.id);
    if (!participation.ok) return participation.response;

    const needId = await resolveEntityId("need", params.id);
    if (!needId) {
      return NextResponse.json({ error: "Need not found" }, { status: 404 });
    }

    const existingNeed = await prisma.need.findUnique({
      where: { id: needId },
      select: {
        posterId: true,
        status: true,
        isLocal: true,
        urgency: true,
        allowUrgentContact: true,
        postedAs: true,
        needCategory: true,
        offerType: true,
        deadline: true,
      },
    });
    if (!existingNeed) {
      return NextResponse.json({ error: "Need not found" }, { status: 404 });
    }
    if (existingNeed.posterId !== participation.profileId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (existingNeed.status !== "open" && existingNeed.status !== "archived") {
      return NextResponse.json({ error: "Can only edit open or archived needs" }, { status: 400 });
    }

    const body = await req.json();
    const parseResult = updateNeedSchema.safeParse(body);
    if (!parseResult.success) {
      const messages = parseResult.error.issues.map((e) => `${e.path.join(".")}: ${e.message}`);
      return NextResponse.json({ error: messages.join("; ") }, { status: 400 });
    }
    const data = parseResult.data;
    const nextUrgency = data.urgency ?? existingNeed.urgency;
    if (data.allowUrgentContact && nextUrgency < 7) {
      return NextResponse.json(
        { error: "Direct contact is available only for urgency 7 or higher" },
        { status: 400 }
      );
    }
    if (data.allowUrgentContact) {
      const poster = await prisma.profile.findUnique({
        where: { id: participation.profileId },
        select: { mobile: true, mobileVerified: true },
      });
      if (!poster?.mobileVerified || !poster.mobile) {
        return NextResponse.json(
          { error: "Verify your mobile before offering direct urgent contact." },
          { status: 400 }
        );
      }
    }

    // Identity switches are only allowed before anyone has engaged — after
    // that the poster's identity is part of the deal and stays locked.
    let postedAsUpdate: {
      postedAs: string;
      posterBusinessName: string | null;
      posterAbn: string | null;
    } | null = null;
    if (data.postedAs !== undefined && data.postedAs !== existingNeed.postedAs) {
      const engagementCount = await prisma.acceptance.count({
        where: { needId, status: { not: "removed" } },
      });
      if (engagementCount > 0) {
        return NextResponse.json(
          {
            error:
              "Posting identity is locked once someone has expressed interest — archive this need and post a new one instead.",
            code: "POSTED_AS_LOCKED",
          },
          { status: 400 }
        );
      }
      if (data.postedAs === "business") {
        const eligibility = await getBusinessPostingEligibility(participation.profileId);
        if (!eligibility.eligible) {
          return NextResponse.json(
            {
              error: eligibility.reason ?? "Business posting is not available for this account.",
              code: "BUSINESS_POSTING_NOT_AVAILABLE",
            },
            { status: 403 }
          );
        }
        postedAsUpdate = {
          postedAs: "business",
          posterBusinessName: eligibility.businessName,
          posterAbn: eligibility.abn,
        };
      } else {
        postedAsUpdate = { postedAs: "personal", posterBusinessName: null, posterAbn: null };
      }
    }

    // Trial restriction: Central Coast NSW only
    const isLocal = data.isLocal ?? existingNeed.isLocal ?? true;
    const locationName = data.locationName ?? undefined;
    if (!isLocal || (locationName !== undefined && !isValidCentralCoastSuburb(locationName))) {
      return NextResponse.json(
        { error: "Only Central Coast NSW locations are available during the trial period." },
        { status: 400 }
      );
    }

    const updateData: Prisma.NeedUpdateInput = {};
    if (data.title !== undefined) updateData.title = sanitizePlainText(data.title);
    if (data.description !== undefined)
      updateData.description = sanitizePlainText(data.description);
    if (data.needCategory !== undefined)
      updateData.needCategory = data.needCategory ? sanitizePlainText(data.needCategory) : null;
    if (data.offerType !== undefined) updateData.offerType = data.offerType;
    if (data.offerDescription !== undefined)
      updateData.offerDescription = sanitizePlainText(data.offerDescription);
    if (data.offerValue !== undefined) updateData.offerValue = data.offerValue;
    if (data.needValue !== undefined) {
      updateData.needValue = data.needValue;
      updateData.needValueLow = data.needValue;
    }
    if (data.needValueHigh !== undefined) updateData.needValueHigh = data.needValueHigh;
    // Offers v2: replacing the offer lines wholesale — the first line mirrors
    // into the legacy columns; category blocks below strip values where the
    // exchange carries no consideration.
    const nextOfferLines =
      data.offers != null
        ? data.offers.map((line) => ({
            type: line.type,
            description: sanitizePlainText(line.description),
            valueLow: line.valueLow ?? null,
            valueHigh: line.valueHigh ?? null,
          }))
        : undefined;
    const nextPrimary = primaryOfferFields(
      nextOfferLines && nextOfferLines.length > 0 ? nextOfferLines : null
    );
    if (nextOfferLines) {
      updateData.offers = nextOfferLines as Prisma.InputJsonValue;
      updateData.offerSelection =
        nextOfferLines.length < 2 ? null : (data.offerSelection ?? "pick_one");
      if (nextPrimary) {
        updateData.offerType = nextPrimary.offerType;
        updateData.offerDescription = nextPrimary.offerDescription;
        updateData.offerValue = nextPrimary.offerValue;
      }
    }
    if (data.isLocal !== undefined) updateData.isLocal = data.isLocal;
    if (data.locationName !== undefined)
      updateData.locationName = data.locationName ? sanitizePlainText(data.locationName) : null;
    if (data.destinationName !== undefined)
      updateData.destinationName = data.destinationName
        ? sanitizePlainText(data.destinationName)
        : null;
    if (data.needCategory !== undefined && data.needCategory !== "rideshare")
      updateData.destinationName = null;
    // Giveaway integrity (same rule as creation): no money offers, no dollar
    // values, no contract — a giveaway has no consideration to record and no
    // exchange to formalise.
    const effectiveCategory =
      data.needCategory !== undefined ? data.needCategory : existingNeed.needCategory;
    const effectiveOfferType =
      nextPrimary?.offerType ??
      (data.offerType !== undefined ? data.offerType : existingNeed.offerType);
    if (effectiveCategory === "free-giveaway") {
      if (effectiveOfferType === "money") {
        return NextResponse.json(
          { error: "A giveaway can't offer money — choose goods or a service you're giving away." },
          { status: 400 }
        );
      }
      if (effectiveOfferType === "nothing") {
        return NextResponse.json(
          { error: "A giveaway needs something to give — choose a service or an item." },
          { status: 400 }
        );
      }
      updateData.offerValue = null;
      updateData.needValue = null;
      updateData.needValueLow = null;
      updateData.needValueHigh = null;
      updateData.requiresContract = false;
      // Giveaways keep a member-picked valid-until (default 30 days, max 90)
      // instead of the urgency meter.
      updateData.deadline = giveawayExpiry(
        data.deadline !== undefined ? data.deadline : existingNeed.deadline?.toISOString()
      );
      updateData.urgency = 0;
      updateData.allowUrgentContact = false;
      // A giveaway's need side is "nothing" — need-photos never apply.
      if (data.images !== undefined) updateData.images = [];
      // A giveaway carries no consideration — strip any values on the lines.
      if (nextOfferLines)
        updateData.offers = stripOfferValues(nextOfferLines) as unknown as Prisma.InputJsonValue;
    }
    // Community asks mirror giveaways (nothing offered in return, no contracts,
    // no dollar values), and asking is rationed — the open-ask limit is only
    // checked when a need is being turned into an ask, and the need being
    // edited never counts against its own quota.
    if (effectiveCategory === "gift-request") {
      if (effectiveOfferType !== "nothing" || (nextOfferLines && nextOfferLines.length > 0)) {
        return NextResponse.json(
          { error: "A community ask offers nothing in return — set the offer side to nothing." },
          { status: 400 }
        );
      }
      if (existingNeed.needCategory !== "gift-request") {
        const openAsks = await prisma.need.count({
          where: {
            posterId: participation.profileId,
            status: "open",
            needCategory: "gift-request",
            id: { not: needId },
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
        // Asks run on a fixed 14-day server clock — editing the category in
        // starts it; later edits never extend it.
        updateData.deadline = giftRequestExpiry();
      }
      updateData.offerValue = null;
      updateData.needValue = null;
      updateData.needValueLow = null;
      updateData.needValueHigh = null;
      updateData.requiresContract = false;
      // An ask offers nothing — offer-photos and offer lines never apply.
      if (data.offerImages !== undefined) updateData.offerImages = [];
      updateData.offers = [];
      updateData.offerSelection = null;
    }
    if (data.latitude !== undefined) updateData.latitude = data.latitude;
    if (data.longitude !== undefined) updateData.longitude = data.longitude;
    if (data.urgency !== undefined && effectiveCategory !== "free-giveaway")
      updateData.urgency = data.urgency;
    if (data.allowUrgentContact !== undefined && effectiveCategory !== "free-giveaway")
      updateData.allowUrgentContact = data.allowUrgentContact;
    if (nextUrgency < 7) updateData.allowUrgentContact = false;

    // Prohibited-content screening on the fields being changed (same tiers
    // as creation: deny rejects, flag quarantines for admin review).
    const screenHit = screenContent(
      data.title,
      data.description,
      data.offerDescription,
      ...(nextOfferLines?.map((line) => line.description) ?? [])
    );
    if (screenHit?.tier === "deny") {
      try {
        await sendAdminAlert("Prohibited content blocked at edit", [
          `Member: ${user.email || user.id}`,
          `Need: ${needId}`,
          `Category: ${screenHit.category} (matched "${screenHit.term}")`,
        ]);
      } catch {
        // Never block the rejection on an email failure.
      }
      return NextResponse.json(
        { error: rejectionMessage(screenHit), code: "PROHIBITED_CONTENT" },
        { status: 400 }
      );
    }
    if (screenHit?.tier === "flag") {
      updateData.moderationFlag = moderationFlagValue(screenHit);
      updateData.moderationFlaggedAt = new Date();
      try {
        await sendAdminAlert("Edited post quarantined for content review", [
          `Member: ${user.email || user.id}`,
          `Need: ${needId}`,
          `Flag: ${moderationFlagValue(screenHit)}`,
        ]);
      } catch {
        // Alert failure must not block the edit.
      }
    }
    if (
      data.deadline !== undefined &&
      effectiveCategory !== "gift-request" &&
      effectiveCategory !== "free-giveaway"
    )
      updateData.deadline = data.deadline ? new Date(data.deadline) : null;
    if (data.timeRange !== undefined)
      updateData.timeRange = data.timeRange ? sanitizePlainText(data.timeRange) : null;
    if (data.availableDays !== undefined) updateData.availableDays = data.availableDays;
    if (data.images !== undefined && effectiveCategory !== "free-giveaway")
      updateData.images = sanitizeUrlArray(data.images);
    if (data.offerImages !== undefined && effectiveCategory !== "gift-request")
      updateData.offerImages = sanitizeUrlArray(data.offerImages);
    if (
      data.requiresContract !== undefined &&
      effectiveCategory !== "free-giveaway" &&
      effectiveCategory !== "gift-request"
    )
      updateData.requiresContract = data.requiresContract;
    if (data.status !== undefined) updateData.status = data.status;
    if (postedAsUpdate) {
      updateData.postedAs = postedAsUpdate.postedAs;
      updateData.posterBusinessName = postedAsUpdate.posterBusinessName;
      updateData.posterAbn = postedAsUpdate.posterAbn;
    }

    // Handle requiredSkills update atomically
    let need;
    if (data.requiredSkills !== undefined) {
      need = await prisma.$transaction(async (tx) => {
        await tx.needSkill.deleteMany({ where: { needId } });
        return tx.need.update({
          where: { id: needId },
          data: {
            ...updateData,
            requiredSkills: {
              create: data.requiredSkills!.map((name: string) => ({
                name: sanitizePlainText(name),
              })),
            },
          },
          include: {
            requiredSkills: true,
            poster: {
              select: {
                id: true,
                fullName: true,
                avatarUrl: true,
              },
            },
          },
        });
      });
    } else {
      need = await prisma.need.update({
        where: { id: needId },
        data: updateData,
        include: {
          requiredSkills: true,
          poster: {
            select: {
              id: true,
              fullName: true,
              avatarUrl: true,
            },
          },
        },
      });
    }

    return NextResponse.json({ need });
  }
);

export const DELETE = withApiHandler(
  async (req: NextRequest, _ctx, { params }: { params: { id: string } }) => {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const participation = await requireVerifiedParticipation(user.id);
    if (!participation.ok) return participation.response;

    const needId = await resolveEntityId("need", params.id);
    if (!needId) {
      return NextResponse.json({ error: "Need not found" }, { status: 404 });
    }

    const existingNeed = await prisma.need.findUnique({
      where: { id: needId },
      select: { posterId: true, status: true },
    });
    if (!existingNeed) {
      return NextResponse.json({ error: "Need not found" }, { status: 404 });
    }
    if (existingNeed.posterId !== participation.profileId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (existingNeed.status !== "open") {
      return NextResponse.json({ error: "Can only delete open needs" }, { status: 400 });
    }

    await prisma.need.delete({ where: { id: needId } });

    return NextResponse.json({ success: true });
  }
);
