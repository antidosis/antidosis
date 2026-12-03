import { type NextRequest, NextResponse } from "next/server";

import { withApiHandler } from "@/lib/api-handler";
import { auditLog, getClientInfo } from "@/lib/audit";
import { logContractEvent } from "@/lib/contract-events";
import { contractTitle } from "@/lib/direct-contract";
import { sendContractCompletedEmail, sendContractCompletionMarkedEmail } from "@/lib/email";
import { awardXp } from "@/lib/gamification";
import { logger } from "@/lib/logger";
import { createNotification } from "@/lib/notifications";
import { requireActiveAccount } from "@/lib/participation";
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

    const active = await requireActiveAccount(user.id);
    if (!active.ok) return active.response;

    const limit = await rateLimit(
      getRateLimitIdentifier(req, user.id),
      {
        windowMs: 60 * 60_000,
        maxRequests: 10,
      },
      "contract-complete"
    );
    if (!limit.allowed) {
      return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
    }

    const contract = await prisma.contract.findUnique({
      where: { id: params.id },
      include: { need: true },
    });

    if (!contract) {
      return NextResponse.json({ error: "Contract not found" }, { status: 404 });
    }

    const isPartyA = contract.partyAId === profile.id;
    const isPartyB = contract.partyBId === profile.id;

    if (!isPartyA && !isPartyB) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (contract.status !== "active" && contract.status !== "pending_completion") {
      return NextResponse.json({ error: "Contract is not active" }, { status: 400 });
    }

    if (isPartyA && contract.aMarkedComplete) {
      return NextResponse.json({ error: "Already marked complete" }, { status: 400 });
    }
    if (isPartyB && contract.bMarkedComplete) {
      return NextResponse.json({ error: "Already marked complete" }, { status: 400 });
    }

    const updatedContract = await prisma.$transaction(async (tx) => {
      const completionField = isPartyA ? "aMarkedComplete" : "bMarkedComplete";
      await tx.contract.update({
        where: { id: params.id },
        data: { [completionField]: true, status: "pending_completion" },
      });

      const fresh = await tx.contract.findUnique({
        where: { id: params.id },
        select: {
          aMarkedComplete: true,
          bMarkedComplete: true,
          status: true,
          needId: true,
          partyAId: true,
          partyBId: true,
        },
      });

      if (!fresh) throw new Error("Contract not found during transaction");

      if (fresh.aMarkedComplete && fresh.bMarkedComplete && fresh.status !== "completed") {
        if (!fresh.partyBId) throw new Error("Cannot complete an unclaimed direct agreement");
        let generosityCreditId: string | null = null;
        if (fresh.needId) {
          const need = await tx.need.update({
            where: { id: fresh.needId },
            data: { status: "completed" },
            select: { posterId: true, needCategory: true },
          });
          if (need.needCategory === "free-giveaway") generosityCreditId = need.posterId;
          if (need.needCategory === "gift-request") {
            generosityCreditId = need.posterId === fresh.partyAId ? fresh.partyBId : fresh.partyAId;
          }
        }
        if (generosityCreditId) {
          // Generosity lanes aren't jobs — the giver builds their Giving
          // back record, and neither side's trade count moves. A giveaway
          // credits the poster; a community ask credits the fulfiller.
          await tx.profile.update({
            where: { id: generosityCreditId },
            data: { giveawaysCompleted: { increment: 1 } },
          });
        } else {
          await tx.profile.update({
            where: { id: fresh.partyAId },
            data: { jobsCompleted: { increment: 1 } },
          });
          await tx.profile.update({
            where: { id: fresh.partyBId },
            data: { jobsCompleted: { increment: 1 } },
          });
        }
        return await tx.contract.update({
          where: { id: params.id },
          data: { status: "completed", completedAt: new Date() },
        });
      }

      return await tx.contract.findUnique({ where: { id: params.id } });
    });

    const bothComplete = updatedContract?.status === "completed";

    // Server-side XP: the caller earns complete_deal for their mark. The
    // XpEvent unique key (profileId, action, refId) makes this per-party —
    // each side earns exactly once even across retries.
    await awardXp(profile.id, "complete_deal", contract.id);

    // Notify both parties when fully complete
    if (bothComplete) {
      try {
        const contractWithParties = await prisma.contract.findUnique({
          where: { id: params.id },
          include: {
            partyA: { select: { id: true, email: true } },
            partyB: { select: { id: true, email: true } },
            need: { select: { title: true } },
          },
        });
        if (contractWithParties?.partyB) {
          await sendContractCompletedEmail(
            contractWithParties.partyA.email,
            contractTitle(contractWithParties)
          );
          await sendContractCompletedEmail(
            contractWithParties.partyB.email,
            contractTitle(contractWithParties)
          );
          // In-app notifications
          await createNotification({
            userId: contractWithParties.partyA.id,
            type: "contract_complete",
            title: "Contract completed",
            body: `Your contract for "${contractTitle(contractWithParties)}" has been completed. Leave a review!`,
            data: { contractId: params.id },
          });
          await createNotification({
            userId: contractWithParties.partyB.id,
            type: "contract_complete",
            title: "Contract completed",
            body: `Your contract for "${contractTitle(contractWithParties)}" has been completed. Leave a review!`,
            data: { contractId: params.id },
          });
        }
      } catch (emailErr) {
        logger.error(
          "Failed to send completion email:",
          emailErr instanceof Error ? emailErr : undefined
        );
      }
    } else {
      // One party has confirmed — ask the other to confirm too (fire-and-forget)
      try {
        const contractWithParties = await prisma.contract.findUnique({
          where: { id: params.id },
          include: {
            partyA: { select: { id: true, email: true, fullName: true } },
            partyB: { select: { id: true, email: true, fullName: true } },
            need: { select: { title: true } },
          },
        });
        const otherParty = isPartyA ? contractWithParties?.partyB : contractWithParties?.partyA;
        const marker = isPartyA ? contractWithParties?.partyA : contractWithParties?.partyB;
        if (contractWithParties && otherParty?.email) {
          await sendContractCompletionMarkedEmail(
            otherParty.email,
            contractTitle(contractWithParties),
            marker?.fullName || "The other party",
            params.id
          );
        }
      } catch (emailErr) {
        logger.error(
          "Failed to send completion-marked email:",
          emailErr instanceof Error ? emailErr : undefined
        );
      }
    }

    const { ip, userAgent } = getClientInfo(req);
    await auditLog({
      event: "CONTRACT_COMPLETED",
      userId: user.id,
      email: user.email,
      ip,
      userAgent,
      path: `/api/v1/contracts/${params.id}/complete`,
      metadata: { contractId: params.id, bothComplete },
    });

    await logContractEvent({
      contractId: contract.id,
      actorId: profile.id,
      action: bothComplete ? "completed" : "completion_marked",
      detail: { isPartyA, bothComplete },
      statusBefore: contract.status,
      statusAfter: updatedContract?.status ?? contract.status,
    });

    return NextResponse.json({ contract: updatedContract });
  }
);
