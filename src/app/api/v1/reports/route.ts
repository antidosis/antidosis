import { type NextRequest, NextResponse } from "next/server";

import { withApiHandler } from "@/lib/api-handler";
import { sendAdminAlert, sendReportReceivedEmail } from "@/lib/email";
import { requireVerifiedParticipation } from "@/lib/participation";
import { prisma } from "@/lib/prisma";
import { getRateLimitIdentifier, rateLimit } from "@/lib/rate-limit";
import { createReportSchema } from "@/lib/schemas/report";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const POST = withApiHandler(async (req: NextRequest) => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const participation = await requireVerifiedParticipation(user.id);
  if (!participation.ok) {
    return participation.response;
  }

  const identifier = getRateLimitIdentifier(req, user.id);
  const limit = await rateLimit(
    identifier,
    { windowMs: 60 * 60 * 1000, maxRequests: 10 },
    "reports-post"
  );

  if (!limit.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded. Try again later." }, { status: 429 });
  }

  const body = await req.json();
  const parsed = createReportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid report", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { targetType, targetId, reason, details } = parsed.data;
  const reporterId = participation.profileId;

  // Resolve the target (label for emails) and block self-reporting across
  // every target type — reporting your own need, profile or message wastes
  // the trust & safety queue.
  let targetLabel = "a message";
  if (targetType === "profile") {
    if (targetId === reporterId) {
      return NextResponse.json({ error: "You cannot report yourself" }, { status: 400 });
    }
    const target = await prisma.profile.findUnique({
      where: { id: targetId },
      select: { fullName: true, handle: true },
    });
    targetLabel = target?.fullName || target?.handle || "a member profile";
  } else if (targetType === "need") {
    const target = await prisma.need.findUnique({
      where: { id: targetId },
      select: { title: true, posterId: true },
    });
    if (target?.posterId === reporterId) {
      return NextResponse.json({ error: "You cannot report your own need" }, { status: 400 });
    }
    targetLabel = target?.title ? `the need "${target.title}"` : "a need";
  } else if (targetType === "message") {
    const target = await prisma.needMessage.findUnique({
      where: { id: targetId },
      select: { senderId: true },
    });
    if (target?.senderId === reporterId) {
      return NextResponse.json({ error: "You cannot report your own message" }, { status: 400 });
    }
  }

  // Duplicate reports: the (reporter, target) pair is unique. An open report
  // gets its reason/details refreshed; an already-reviewed one is left alone
  // so a reporter cannot re-open a case the team has closed.
  const existing = await prisma.report.findUnique({
    where: {
      reporterId_targetType_targetId: { reporterId, targetType, targetId },
    },
  });

  if (existing) {
    if (existing.status === "open") {
      const report = await prisma.report.update({
        where: { id: existing.id },
        data: { reason, details: details ? sanitizePlainText(details) : null },
      });
      return NextResponse.json({
        report: { id: report.id, status: report.status },
        duplicate: true,
        message: "You've already reported this — we've updated your existing report.",
      });
    }
    return NextResponse.json({
      report: { id: existing.id, status: existing.status },
      duplicate: true,
      message: "You've already reported this. Our trust & safety team has reviewed it.",
    });
  }

  const report = await prisma.report.create({
    data: {
      reporterId,
      targetType,
      targetId,
      reason,
      details: details ? sanitizePlainText(details) : null,
    },
  });

  // Confirmation to the reporter + alert to the trust & safety inbox. Email
  // failures must never fail the report itself.
  try {
    const reporter = await prisma.profile.findUnique({
      where: { id: reporterId },
      select: { email: true, memberCode: true },
    });
    if (reporter?.email) {
      await Promise.all([
        sendReportReceivedEmail(reporter.email, targetLabel),
        sendAdminAlert(`New report: ${reason} (${targetType})`, [
          `Reporter: ${reporter.memberCode ?? reporterId}`,
          `Target: ${targetType} ${targetId}`,
          `Reason: ${reason}`,
        ]),
      ]);
    }
  } catch (error) {
    console.error("[reports] Failed to send report notification emails", error);
  }

  return NextResponse.json({ report: { id: report.id, status: report.status } }, { status: 201 });
});
