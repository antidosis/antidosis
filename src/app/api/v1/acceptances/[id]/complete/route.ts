import { type NextRequest, NextResponse } from "next/server";

import { withApiHandler } from "@/lib/api-handler";
import { sendContractCompletedEmail, sendContractCompletionMarkedEmail } from "@/lib/email";
import { awardXp } from "@/lib/gamification";
import { logger } from "@/lib/logger";
import { createNotification } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { rateLimit, getRateLimitIdentifier } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

export const POST = withApiHandler(
  async (req: NextRequest, _ctx, { params }: { params: { id: string } }) => {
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

    const profile = await prisma.profile.findUnique({
      where: { userId: user.id },
      select: { id: true },
    });

    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    const limit = await rateLimit(
      getRateLimitIdentifier(req, user.id),
      {
        windowMs: 60 * 60_000,
        maxRequests: 10,
      },
      "acceptance-complete"
    );
    if (!limit.allowed) {
      return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
    }

    const acceptance = await prisma.acceptance.findUnique({
      where: { id: params.id },
      include: { need: true },
    });

    if (!acceptance) {
      return NextResponse.json({ error: "Acceptance not found" }, { status: 404 });
    }

    const isPoster = acceptance.need.posterId === profile.id;
    const isFulfiller = acceptance.userId === profile.id;

    if (!isPoster && !isFulfiller) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (acceptance.need.requiresContract) {
      return NextResponse.json(
        { error: "This need requires a contract. Use the contract completion flow instead." },
        { status: 400 }
      );
    }

    if (acceptance.status !== "accepted") {
      return NextResponse.json(
        { error: "Acceptance must be in 'accepted' status to mark complete" },
        { status: 400 }
      );
    }

    if (isPoster && acceptance.posterMarkedComplete) {
      return NextResponse.json({ error: "Already marked complete" }, { status: 400 });
    }
    if (isFulfiller && acceptance.fulfillerMarkedComplete) {
      return NextResponse.json({ error: "Already marked complete" }, { status: 400 });
    }

    const updatedAcceptance = await prisma.$transaction(async (tx) => {
      const field = isPoster ? "posterMarkedComplete" : "fulfillerMarkedComplete";
      await tx.acceptance.update({
        where: { id: params.id },
        data: { [field]: true },
      });

      const fresh = await tx.acceptance.findUnique({
        where: { id: params.id },
        select: {
          posterMarkedComplete: true,
          fulfillerMarkedComplete: true,
          needId: true,
          userId: true,
        },
      });

      if (!fresh) throw new Error("Acceptance not found during transaction");

      if (fresh.posterMarkedComplete && fresh.fulfillerMarkedComplete) {
        await tx.need.update({
          where: { id: fresh.needId },
          data: { status: "completed" },
        });
        const needCategory = acceptance.need.needCategory;
        if (needCategory === "free-giveaway" || needCategory === "gift-request") {
          // Generosity lanes aren't jobs — the giver builds their Giving
          // back record, and neither side's trade count moves. A giveaway
          // credits the poster; a community ask credits the fulfiller.
          await tx.profile.update({
            where: {
              id: needCategory === "free-giveaway" ? acceptance.need.posterId : fresh.userId,
            },
            data: { giveawaysCompleted: { increment: 1 } },
          });
        } else {
          await tx.profile.update({
            where: { id: acceptance.need.posterId },
            data: { jobsCompleted: { increment: 1 } },
          });
          await tx.profile.update({
            where: { id: fresh.userId },
            data: { jobsCompleted: { increment: 1 } },
          });
        }
        return await tx.acceptance.update({
          where: { id: params.id },
          data: { status: "completed" },
        });
      }

      return await tx.acceptance.findUnique({ where: { id: params.id } });
    });

    const bothComplete = updatedAcceptance?.status === "completed";

    // Server-side XP: the caller earns complete_deal for their mark — once
    // per party per deal, idempotent via the XpEvent unique key.
    await awardXp(profile.id, "complete_deal", acceptance.id);

    if (bothComplete) {
      try {
        const need = await prisma.need.findUnique({
          where: { id: acceptance.needId },
          select: { title: true },
        });
        const title = need?.title || "your exchange";
        const [posterProfile, fulfillerProfile] = await Promise.all([
          prisma.profile.findUnique({
            where: { id: acceptance.need.posterId },
            select: { email: true },
          }),
          prisma.profile.findUnique({
            where: { id: acceptance.userId },
            select: { email: true },
          }),
        ]);
        if (posterProfile?.email) {
          await sendContractCompletedEmail(posterProfile.email, title, "exchange");
        }
        if (fulfillerProfile?.email) {
          await sendContractCompletedEmail(fulfillerProfile.email, title, "exchange");
        }
        await createNotification({
          userId: acceptance.need.posterId,
          type: "need_completed",
          title: "Need completed",
          body: `Your need "${need?.title}" has been completed. Leave a review!`,
          data: { needId: acceptance.needId, acceptanceId: acceptance.id },
        });
        await createNotification({
          userId: acceptance.userId,
          type: "need_completed",
          title: "Need completed",
          body: `Your deal for "${need?.title}" has been completed. Leave a review!`,
          data: { needId: acceptance.needId, acceptanceId: acceptance.id },
        });
      } catch (notifyErr) {
        logger.error(
          "Completion notification failed:",
          notifyErr instanceof Error ? notifyErr : undefined
        );
      }
    } else {
      // One party has confirmed — ask the other to confirm too (fire-and-forget)
      try {
        const otherProfileId = isPoster ? acceptance.userId : acceptance.need.posterId;
        const [otherProfile, markerProfile, need] = await Promise.all([
          prisma.profile.findUnique({
            where: { id: otherProfileId },
            select: { email: true },
          }),
          prisma.profile.findUnique({
            where: { id: profile.id },
            select: { fullName: true },
          }),
          prisma.need.findUnique({
            where: { id: acceptance.needId },
            select: { title: true },
          }),
        ]);
        if (otherProfile?.email) {
          await sendContractCompletionMarkedEmail(
            otherProfile.email,
            need?.title || "your exchange",
            markerProfile?.fullName || "The other party"
          );
        }
      } catch (notifyErr) {
        logger.error(
          "Completion-marked notification failed:",
          notifyErr instanceof Error ? notifyErr : undefined
        );
      }
    }

    return NextResponse.json({ acceptance: updatedAcceptance, bothComplete });
  }
);
