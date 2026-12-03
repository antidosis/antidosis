import { type NextRequest, NextResponse } from "next/server";

import { z } from "zod";

import { withApiHandler } from "@/lib/api-handler";
import { reviewReceiverContext } from "@/lib/business-posting";
import { logContractEvent } from "@/lib/contract-events";
import { sendReviewReceivedEmail } from "@/lib/email";
import { awardXp } from "@/lib/gamification";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { rateLimit, getRateLimitIdentifier } from "@/lib/rate-limit";
import { isUuid, resolveEntityId } from "@/lib/resolve-id";
import { createReviewSchema } from "@/lib/schemas";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { createClient } from "@/lib/supabase/server";

export const POST = withApiHandler(async (req: NextRequest) => {
  try {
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

    const limit = await rateLimit(
      getRateLimitIdentifier(req, user.id),
      {
        windowMs: 60 * 60_000,
        maxRequests: 20,
      },
      "reviews-post"
    );
    if (!limit.allowed) {
      return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
    }

    const body = await req.json();
    // Accept unique id prefixes (as printed in terminal tables)
    if (typeof body?.contractId === "string" && !isUuid(body.contractId)) {
      body.contractId = await resolveEntityId("contract", body.contractId);
    }
    if (typeof body?.acceptanceId === "string" && !isUuid(body.acceptanceId)) {
      body.acceptanceId = await resolveEntityId("acceptance", body.acceptanceId);
    }
    const { contractId, acceptanceId, receiverId, rating, comment, privateFeedback } =
      createReviewSchema.parse(body);

    if (!contractId && !acceptanceId) {
      return NextResponse.json(
        { error: "Either contractId or acceptanceId is required" },
        { status: 400 }
      );
    }

    const profile = await prisma.profile.findUnique({
      where: { userId: user.id },
      select: { id: true, fullName: true },
    });

    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    let review;
    let reviewNeedTitle: string | undefined;
    let receiverContext: "personal" | "business" = "personal";

    if (contractId) {
      const contract = await prisma.contract.findUnique({
        where: { id: contractId },
        include: {
          reviews: true,
          need: { select: { postedAs: true, posterId: true, title: true } },
        },
      });

      if (!contract) {
        return NextResponse.json({ error: "Contract not found" }, { status: 404 });
      }

      if (contract.status !== "completed") {
        return NextResponse.json(
          { error: "Contract must be completed before reviewing" },
          { status: 400 }
        );
      }

      if (contract.partyAId !== profile.id && contract.partyBId !== profile.id) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const isPartyA = contract.partyAId === profile.id;
      const otherPartyId = isPartyA ? contract.partyBId : contract.partyAId;
      if (receiverId !== otherPartyId) {
        return NextResponse.json({ error: "Invalid review recipient" }, { status: 400 });
      }

      const existing = contract.reviews.find(
        (r) => r.giverId === profile.id && r.contractId === contractId
      );
      if (existing) {
        return NextResponse.json(
          { error: "You have already reviewed this contract" },
          { status: 400 }
        );
      }

      receiverContext = reviewReceiverContext({
        needPostedAs: contract.need?.postedAs,
        needPosterId: contract.need?.posterId,
        receiverId,
      });

      review = await prisma.review.create({
        data: {
          contractId,
          giverId: profile.id,
          receiverId,
          rating,
          comment: comment ? sanitizePlainText(comment) : null,
          privateFeedback: privateFeedback ? sanitizePlainText(privateFeedback) : null,
          receiverContext,
        },
      });
      reviewNeedTitle = contract.need?.title ?? undefined;
    } else {
      // acceptanceId path — free-form deal review
      const acceptance = await prisma.acceptance.findUnique({
        where: { id: acceptanceId },
        include: {
          need: true,
          reviews: true,
        },
      });

      if (!acceptance) {
        return NextResponse.json({ error: "Acceptance not found" }, { status: 404 });
      }

      if (acceptance.need.requiresContract) {
        return NextResponse.json(
          { error: "This need requires a contract. Use contract review instead." },
          { status: 400 }
        );
      }

      if (acceptance.status !== "completed") {
        return NextResponse.json(
          { error: "Deal must be completed before reviewing" },
          { status: 400 }
        );
      }

      const isPoster = acceptance.need.posterId === profile.id;
      const isFulfiller = acceptance.userId === profile.id;

      if (!isPoster && !isFulfiller) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const otherPartyId = isPoster ? acceptance.userId : acceptance.need.posterId;
      if (receiverId !== otherPartyId) {
        return NextResponse.json({ error: "Invalid review recipient" }, { status: 400 });
      }

      const existing = acceptance.reviews.find(
        (r) => r.giverId === profile.id && r.acceptanceId === acceptanceId
      );
      if (existing) {
        return NextResponse.json({ error: "You have already reviewed this deal" }, { status: 400 });
      }

      receiverContext = reviewReceiverContext({
        needPostedAs: acceptance.need.postedAs,
        needPosterId: acceptance.need.posterId,
        receiverId,
      });

      review = await prisma.review.create({
        data: {
          acceptanceId,
          giverId: profile.id,
          receiverId,
          rating,
          comment: comment ? sanitizePlainText(comment) : null,
          privateFeedback: privateFeedback ? sanitizePlainText(privateFeedback) : null,
          receiverContext,
        },
      });
      reviewNeedTitle = acceptance.need.title;
    }

    // Server-side XP for leaving a review — one award per review, idempotent
    // via the XpEvent unique key (awardXp never throws into the request path).
    await awardXp(profile.id, "leave_review", review.id);

    if (contractId) {
      await logContractEvent({
        contractId,
        actorId: profile.id,
        action: "review_submitted",
        detail: { rating },
        statusAfter: "completed",
      });
    }

    // Recompute both reputation buckets for the receiver. Personal and
    // business ratings are aggregated separately so a business deal never
    // moves the public-profile rating and vice versa. Generosity-lane
    // reviews (giveaways and community asks) are excluded from both
    // buckets — generosity builds the Giving back record, never the star
    // rating.
    const generosityLinked = [
      { contract: { need: { needCategory: { in: ["free-giveaway", "gift-request"] } } } },
      { acceptance: { need: { needCategory: { in: ["free-giveaway", "gift-request"] } } } },
    ];
    const [personalAgg, businessAgg] = await Promise.all([
      prisma.review.aggregate({
        where: { receiverId, receiverContext: "personal", NOT: generosityLinked },
        _avg: { rating: true },
        _count: { rating: true },
      }),
      prisma.review.aggregate({
        where: { receiverId, receiverContext: "business", NOT: generosityLinked },
        _avg: { rating: true },
        _count: { rating: true },
      }),
    ]);

    await prisma.profile.update({
      where: { id: receiverId },
      data: {
        ratingAvg: personalAgg._avg.rating ?? 0,
        ratingCount: personalAgg._count.rating,
        businessRatingAvg: businessAgg._avg.rating ?? 0,
        businessRatingCount: businessAgg._count.rating,
      },
    });

    // Tell the receiver about the review (rating + public comment only —
    // private feedback is never emailed). Fire-and-forget.
    try {
      const receiver = await prisma.profile.findUnique({
        where: { id: receiverId },
        select: { email: true },
      });
      if (receiver?.email) {
        await sendReviewReceivedEmail(receiver.email, rating, comment ?? null, reviewNeedTitle);
      }
    } catch (emailErr) {
      logger.error(
        "Review received email failed:",
        emailErr instanceof Error ? emailErr : undefined
      );
    }

    return NextResponse.json({ review }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues }, { status: 400 });
    }
    throw error;
  }
});
