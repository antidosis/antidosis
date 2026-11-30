import { type NextRequest, NextResponse } from "next/server";

import { z } from "zod";

import { withApiHandler } from "@/lib/api-handler";
import { createContractFromAcceptance } from "@/lib/contract-formation";
import { sendInterestAcceptedEmail, sendInterestDeclinedEmail } from "@/lib/email";
import { logger } from "@/lib/logger";
import { createNotification } from "@/lib/notifications";
import { requireVerifiedParticipation } from "@/lib/participation";
import { prisma } from "@/lib/prisma";
import { resolveEntityId } from "@/lib/resolve-id";
import { createClient } from "@/lib/supabase/server";

const updateSchema = z.object({
  status: z.enum(["accepted", "declined", "withdrawn", "selected", "removed"]),
});

export const PATCH = withApiHandler(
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

    const participation = await requireVerifiedParticipation(user.id);
    if (!participation.ok) return participation.response;

    const body = await req.json();
    const parseResult = updateSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json({ error: parseResult.error.issues }, { status: 400 });
    }
    const { status } = parseResult.data;

    // Accept full UUIDs or unique id prefixes (as printed in terminal tables)
    const acceptanceId = await resolveEntityId("acceptance", params.id);
    if (!acceptanceId) {
      return NextResponse.json({ error: "Acceptance not found" }, { status: 404 });
    }

    const acceptance = await prisma.acceptance.findUnique({
      where: { id: acceptanceId },
      include: { need: true },
    });

    if (!acceptance) {
      return NextResponse.json({ error: "Acceptance not found" }, { status: 404 });
    }

    const profile = await prisma.profile.findUnique({
      where: { userId: user.id },
      select: { id: true, fullName: true },
    });

    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    const isPoster = acceptance.need.posterId === profile.id;
    const isCreator = acceptance.userId === profile.id;

    if (status === "withdrawn" && !isCreator) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Cannot withdraw an acceptance that has already been selected (contract formed)
    if (status === "withdrawn" && acceptance.status === "selected") {
      return NextResponse.json(
        { error: "Cannot withdraw after contract formation. Cancel the contract instead." },
        { status: 400 }
      );
    }

    if (
      (status === "accepted" ||
        status === "declined" ||
        status === "selected" ||
        status === "removed") &&
      !isPoster
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Cannot remove an acceptance that has already been selected (contract formed)
    if (status === "removed" && acceptance.status === "selected") {
      return NextResponse.json(
        { error: "Cannot remove after contract formation. Cancel the contract instead." },
        { status: 400 }
      );
    }

    // If selected, form contract (this is the big one)
    if (status === "selected") {
      if (!acceptance.need.requiresContract) {
        return NextResponse.json(
          { error: "This post does not require a formal contract." },
          { status: 400 }
        );
      }

      // Prevent forming a contract if one already exists for this acceptance
      const existingContract = await prisma.contract.findUnique({
        where: { acceptanceId: acceptance.id },
      });
      if (existingContract && existingContract.status !== "cancelled") {
        return NextResponse.json(
          {
            error:
              "A contract already exists for this acceptance. Cancel it first to form a new one.",
          },
          { status: 409 }
        );
      }

      const contract = await createContractFromAcceptance(acceptanceId, profile.id);
      const updated = await prisma.acceptance.findUnique({
        where: { id: acceptanceId },
      });
      return NextResponse.json({ acceptance: updated, contract });
    }

    // If accepted, just update status and notify
    if (status === "accepted") {
      if (!acceptance.need.requiresContract) {
        // Free-form deals have exactly one active fulfiller. Accepting a second
        // interest would silently displace the first — require explicit removal.
        const existingAccepted = await prisma.acceptance.findFirst({
          where: {
            needId: acceptance.needId,
            status: "accepted",
            id: { not: acceptance.id },
          },
          select: { id: true },
        });
        if (existingAccepted) {
          return NextResponse.json(
            {
              error:
                "This need already has an accepted offer. Remove or complete it before accepting another.",
            },
            { status: 409 }
          );
        }
      }

      const updated = await prisma.acceptance.update({
        where: { id: acceptanceId },
        data: { status },
      });

      if (acceptance.need.requiresContract) {
        // Contract-required: move to negotiating
        await prisma.need.update({
          where: { id: acceptance.needId },
          data: { status: "negotiating" },
        });
      } else {
        // Free-form: activate need and decline all other interests
        await prisma.$transaction(async (tx) => {
          await tx.need.update({
            where: { id: acceptance.needId },
            data: { status: "active" },
          });
          await tx.acceptance.updateMany({
            where: {
              needId: acceptance.needId,
              status: { in: ["pending", "accepted"] },
              id: { not: acceptance.id },
            },
            data: { status: "declined" },
          });
        });
      }

      // Notify fulfiller that their offer was accepted (fire-and-forget)
      (async () => {
        try {
          const fulfillerProfile = await prisma.profile.findUnique({
            where: { id: acceptance.userId },
            select: { email: true, fullName: true },
          });
          if (fulfillerProfile?.email) {
            await sendInterestAcceptedEmail(
              fulfillerProfile.email,
              acceptance.need.title,
              profile.fullName || "the poster",
              acceptance.needId
            );
          }
          await createNotification({
            userId: acceptance.userId,
            type: "offer_accepted",
            title: "Interest accepted",
            body: acceptance.need.requiresContract
              ? `Your interest in "${acceptance.need.title}" was accepted. Waiting for contract formation.`
              : `Your interest in "${acceptance.need.title}" was accepted. You can now message each other to arrange the exchange.`,
            data: { needId: acceptance.needId, acceptanceId: acceptance.id },
          });
        } catch (notifyErr) {
          logger.error(
            "Offer accepted notification failed:",
            notifyErr instanceof Error ? notifyErr : undefined
          );
        }
      })();

      return NextResponse.json({ acceptance: updated });
    }

    // Declined or withdrawn
    const updated = await prisma.acceptance.update({
      where: { id: acceptanceId },
      data: { status },
    });

    // Notify the fulfiller when the poster declines their interest (fire-and-forget)
    if (status === "declined") {
      (async () => {
        try {
          const fulfillerProfile = await prisma.profile.findUnique({
            where: { id: acceptance.userId },
            select: { email: true },
          });
          if (fulfillerProfile?.email) {
            await sendInterestDeclinedEmail(fulfillerProfile.email, acceptance.need.title);
          }
        } catch (notifyErr) {
          logger.error(
            "Interest declined notification failed:",
            notifyErr instanceof Error ? notifyErr : undefined
          );
        }
      })();
    }

    return NextResponse.json({ acceptance: updated });
  }
);
