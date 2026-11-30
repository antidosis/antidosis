import { type NextRequest, NextResponse } from "next/server";

import { requireAdmin } from "@/lib/admin";
import { withApiHandler } from "@/lib/api-handler";
import { sendReportResolvedEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import { applyReportOutcome } from "@/lib/report-points";
import { updateReportSchema } from "@/lib/schemas/report";

export const dynamic = "force-dynamic";

export const PATCH = withApiHandler(
  async (req: NextRequest, _ctx, { params }: { params: { id: string } }) => {
    const admin = await requireAdmin();
    if (!admin.authorized) {
      return admin.response;
    }

    const body = await req.json();
    const parsed = updateReportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid resolution", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const outcome =
      parsed.data.outcome ?? (parsed.data.status === "resolved" ? "upheld" : "dismissed");
    const note = parsed.data.note?.trim() || null;

    const existing = await prisma.report.findUnique({ where: { id: params.id } });
    if (!existing) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 });
    }

    // A closed report is final — rejecting re-resolution is what guarantees
    // the reporter's trust score is adjusted exactly once per report.
    if (existing.status !== "open") {
      return NextResponse.json({ error: "This report has already been resolved" }, { status: 409 });
    }

    const report = await prisma.report.update({
      where: { id: params.id },
      data: {
        status: outcome === "upheld" ? "resolved" : "dismissed",
        resolvedBy: admin.user.id,
        resolvedAt: new Date(),
        resolutionNote: note,
      },
    });

    // Reporter trust points: upheld reports earn +2, frivolous/abusive ones
    // cost -2 (clamped to the floor/cap inside the points engine).
    await applyReportOutcome(existing.reporterId, outcome);

    // Legacy good/bad counters still feed the admin queue summary.
    await prisma.profile.update({
      where: { id: existing.reporterId },
      data:
        outcome === "upheld" ? { goodReports: { increment: 1 } } : { badReports: { increment: 1 } },
    });

    // Tell the reporter what happened. Email failures never fail the
    // resolution itself.
    try {
      const reporter = await prisma.profile.findUnique({
        where: { id: existing.reporterId },
        select: { email: true },
      });
      if (reporter?.email) {
        await sendReportResolvedEmail(reporter.email, outcome === "upheld", note ?? undefined);
      }
    } catch (error) {
      console.error("[admin/reports] Failed to send resolution email", error);
    }

    return NextResponse.json({
      report: {
        id: report.id,
        status: report.status,
        outcome,
        resolvedBy: report.resolvedBy,
        resolvedAt: report.resolvedAt,
        resolutionNote: report.resolutionNote,
      },
    });
  }
);
