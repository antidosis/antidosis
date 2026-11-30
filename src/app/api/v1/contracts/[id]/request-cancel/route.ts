import { type NextRequest, NextResponse } from "next/server";

import { z } from "zod";

import { withApiHandler } from "@/lib/api-handler";
import { auditLog, getClientInfo } from "@/lib/audit";
import { logContractEvent } from "@/lib/contract-events";
import { contractTitle } from "@/lib/direct-contract";
import { sendCancellationRequestedEmail } from "@/lib/email";
import { createNotification } from "@/lib/notifications";
import { requireActiveAccount } from "@/lib/participation";
import { prisma } from "@/lib/prisma";
import { rateLimit, getRateLimitIdentifier } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const requestSchema = z.object({
  reason: z.string().max(500).optional(),
});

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
        maxRequests: 5,
      },
      "contract-request-cancel"
    );
    if (!limit.allowed) {
      return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
    }

    let body = {};
    try {
      body = await req.json();
    } catch {
      // no body or invalid JSON
    }
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const { reason } = parsed.data;

    const contract = await prisma.contract.findUnique({
      where: { id: params.id },
      include: {
        need: { select: { title: true } },
        partyA: { select: { id: true, fullName: true, userId: true, email: true } },
        partyB: { select: { id: true, fullName: true, userId: true, email: true } },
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

    if (contract.status !== "pending_terms" && contract.status !== "active") {
      return NextResponse.json(
        { error: "Cancellation requests can only be made after terms are locked." },
        { status: 400 }
      );
    }

    if (contract.cancelRequestedAt && !contract.cancelResponse) {
      return NextResponse.json(
        { error: "A cancellation request is already pending." },
        { status: 400 }
      );
    }

    const updatedContract = await prisma.contract.update({
      where: { id: params.id },
      data: {
        cancelRequestedById: profile.id,
        cancelRequestedAt: new Date(),
        cancelResponse: null,
        cancelResponseAt: null,
        cancelEscalatedAt: null,
        cancelReason: reason || null,
      },
    });

    // Notify the other party
    await logContractEvent({
      contractId: contract.id,
      actorId: profile.id,
      action: "cancel_requested",
      detail: { isPartyA, reason: reason || null },
      statusBefore: contract.status,
      statusAfter: contract.status,
    });

    const otherParty = isPartyA ? contract.partyB : contract.partyA;
    await createNotification({
      userId: otherParty.id,
      type: "contract_cancel_request",
      title: "Contract cancellation requested",
      body: `${isPartyA ? contract.partyA.fullName || "The poster" : contract.partyB.fullName || "The fulfiller"} has requested to cancel the contract for "${contractTitle(contract)}".${reason ? ` Reason: ${reason}` : ""}`,
      data: { contractId: params.id },
    });

    const requester = isPartyA ? contract.partyA : contract.partyB;
    if (otherParty.email) {
      await sendCancellationRequestedEmail(
        otherParty.email,
        contractTitle(contract),
        requester.fullName || "The other party",
        reason || null,
        params.id
      );
    }

    const { ip, userAgent } = getClientInfo(req);
    await auditLog({
      event: "CONTRACT_CANCEL_REQUESTED",
      userId: user.id,
      email: user.email,
      ip,
      userAgent,
      path: `/api/v1/contracts/${params.id}/request-cancel`,
      metadata: { contractId: params.id, reason },
    });

    return NextResponse.json({ contract: updatedContract });
  }
);
