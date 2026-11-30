import { type NextRequest, NextResponse } from "next/server";

import { withApiHandler } from "@/lib/api-handler";
import { auditLog, getClientInfo } from "@/lib/audit";
import { logContractEvent } from "@/lib/contract-events";
import { contractTitle } from "@/lib/direct-contract";
import { sendCancellationRespondedEmail } from "@/lib/email";
import { createNotification } from "@/lib/notifications";
import { requireActiveAccount } from "@/lib/participation";
import { prisma } from "@/lib/prisma";
import { rateLimit, getRateLimitIdentifier } from "@/lib/rate-limit";
import { respondCancelSchema } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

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
      "contract-respond-cancel"
    );
    if (!limit.allowed) {
      return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
    }

    const body = await req.json();
    const parsed = respondCancelSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const { agree } = parsed.data;

    const contract = await prisma.contract.findUnique({
      where: { id: params.id },
      include: {
        need: true,
        partyA: { select: { id: true, fullName: true, email: true } },
        partyB: { select: { id: true, fullName: true, email: true } },
      },
    });

    if (!contract) {
      return NextResponse.json({ error: "Contract not found" }, { status: 404 });
    }

    const isPartyA = contract.partyAId === profile.id;
    const isPartyB = contract.partyBId === profile.id;

    if (!isPartyA && !isPartyB) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (!contract.partyB) {
      return NextResponse.json({ error: "The invited party has not joined" }, { status: 409 });
    }

    // Must be the party who was asked (not the requester)
    if (contract.cancelRequestedById === profile.id) {
      return NextResponse.json(
        { error: "You cannot respond to your own cancellation request." },
        { status: 400 }
      );
    }

    // The contract must still be cancellable — a request raised earlier must not
    // be able to cancel a contract that has since been completed.
    if (contract.status !== "pending_terms" && contract.status !== "active") {
      return NextResponse.json(
        { error: "The contract is no longer in a cancellable stage." },
        { status: 400 }
      );
    }

    if (!contract.cancelRequestedAt || contract.cancelResponse) {
      return NextResponse.json(
        { error: "No pending cancellation request to respond to." },
        { status: 400 }
      );
    }

    if (agree) {
      // Cancel the contract
      const updatedContract = await prisma.$transaction(async (tx) => {
        const updated = await tx.contract.update({
          where: { id: params.id },
          data: {
            status: "cancelled",
            cancelledAt: new Date(),
            cancelledById: user.id,
            cancelResponse: "agreed",
            cancelResponseAt: new Date(),
          },
        });

        if (
          contract.need &&
          contract.needId &&
          ["negotiating", "contracted", "active", "open"].includes(contract.need.status)
        ) {
          await tx.need.update({
            where: { id: contract.needId },
            data: { status: "archived" },
          });
        }

        if (contract.acceptanceId) {
          await tx.acceptance.update({
            where: { id: contract.acceptanceId },
            data: { status: "accepted" },
          });
        }

        if (contract.needId) {
          await tx.acceptance.updateMany({
            where: {
              needId: contract.needId,
              status: "declined",
              updatedAt: { gte: contract.createdAt },
            },
            data: { status: "pending" },
          });
        }

        return updated;
      });

      // Notify the requester
      await createNotification({
        userId: contract.cancelRequestedById!,
        type: "contract_cancel_agreed",
        title: "Cancellation agreed",
        body: `${isPartyA ? contract.partyA.fullName || "The poster" : contract.partyB.fullName || "The fulfiller"} has agreed to cancel the contract for "${contractTitle(contract)}". The contract is now cancelled.`,
        data: { contractId: params.id },
      });

      const requesterAgreed = isPartyA ? contract.partyB : contract.partyA;
      const responderAgreed = isPartyA ? contract.partyA : contract.partyB;
      if (requesterAgreed?.email) {
        await sendCancellationRespondedEmail(
          requesterAgreed.email,
          contractTitle(contract),
          responderAgreed.fullName || "The other party",
          true,
          params.id
        );
      }

      const { ip, userAgent } = getClientInfo(req);
      await auditLog({
        event: "CONTRACT_CANCEL_AGREED",
        userId: user.id,
        email: user.email,
        ip,
        userAgent,
        path: `/api/v1/contracts/${params.id}/respond-cancel`,
        metadata: { contractId: params.id, agreed: true },
      });

      await logContractEvent({
        contractId: contract.id,
        actorId: profile.id,
        action: "cancel_request_accepted",
        detail: { isPartyA },
        statusBefore: contract.status,
        statusAfter: updatedContract?.status ?? "cancelled",
      });

      return NextResponse.json({ contract: updatedContract });
    } else {
      // Decline the cancellation request
      const updatedContract = await prisma.contract.update({
        where: { id: params.id },
        data: {
          cancelResponse: "declined",
          cancelResponseAt: new Date(),
        },
      });

      // Notify the requester
      await createNotification({
        userId: contract.cancelRequestedById!,
        type: "contract_cancel_declined",
        title: "Cancellation declined",
        body: `${isPartyA ? contract.partyA.fullName || "The poster" : contract.partyB.fullName || "The fulfiller"} has declined to cancel the contract for "${contractTitle(contract)}". The contract will continue.`,
        data: { contractId: params.id },
      });

      const requesterDeclined = isPartyA ? contract.partyB : contract.partyA;
      const responderDeclined = isPartyA ? contract.partyA : contract.partyB;
      if (requesterDeclined?.email) {
        await sendCancellationRespondedEmail(
          requesterDeclined.email,
          contractTitle(contract),
          responderDeclined.fullName || "The other party",
          false,
          params.id
        );
      }

      const { ip, userAgent } = getClientInfo(req);
      await auditLog({
        event: "CONTRACT_CANCEL_DECLINED",
        userId: user.id,
        email: user.email,
        ip,
        userAgent,
        path: `/api/v1/contracts/${params.id}/respond-cancel`,
        metadata: { contractId: params.id, agreed: false },
      });

      await logContractEvent({
        contractId: contract.id,
        actorId: profile.id,
        action: "cancel_request_declined",
        detail: { isPartyA },
        statusBefore: contract.status,
        statusAfter: contract.status,
      });

      return NextResponse.json({ contract: updatedContract });
    }
  }
);
