import { type NextRequest, NextResponse } from "next/server";

import { requireAdmin } from "@/lib/admin";
import { withApiHandler } from "@/lib/api-handler";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const DAY_MS = 24 * 60 * 60 * 1000;

export const GET = withApiHandler(async (_req: NextRequest) => {
  const auth = await requireAdmin();
  if (!auth.authorized) return auth.response;

  const since7d = new Date(Date.now() - 7 * DAY_MS);
  const since30d = new Date(Date.now() - 30 * DAY_MS);

  const [
    totalUsers,
    totalNeeds,
    totalContracts,
    totalCredentials,
    pendingVerifications,
    totalVerified,
    recentNeeds,
    recentContracts,
    pendingContractCancellations,
    reports7d,
    reports30d,
    topReasonRows,
    resolvedReports,
    watchlistCount,
    watchlist,
  ] = await Promise.all([
    prisma.profile.count(),
    prisma.need.count(),
    prisma.contract.count(),
    prisma.credential.count(),
    prisma.credential.count({ where: { isVerified: false } }),
    prisma.profile.count({ where: { isVerified: true } }),
    prisma.need.count({
      where: { createdAt: { gte: since7d } },
    }),
    prisma.contract.count({
      where: { createdAt: { gte: since7d } },
    }),
    prisma.contract.count({
      where: {
        OR: [
          { cancelEscalatedAt: { not: null } },
          {
            cancelRequestedAt: { not: null },
            cancelResponse: null,
          },
        ],
      },
    }),
    // Trust & safety pulse
    prisma.report.count({ where: { createdAt: { gte: since7d } } }),
    prisma.report.count({ where: { createdAt: { gte: since30d } } }),
    prisma.report.groupBy({
      by: ["reason"],
      where: { createdAt: { gte: since30d } },
      _count: { reason: true },
      orderBy: { _count: { reason: "desc" } },
      take: 5,
    }),
    prisma.report.findMany({
      where: { resolvedAt: { gte: since30d } },
      select: { createdAt: true, resolvedAt: true },
      take: 500,
    }),
    prisma.profile.count({ where: { reportScore: { lt: 0 } } }),
    prisma.profile.findMany({
      where: { reportScore: { lt: 0 } },
      orderBy: { reportScore: "asc" },
      take: 10,
      select: { id: true, fullName: true, email: true, reportScore: true },
    }),
  ]);

  const resolutionDurations = resolvedReports.flatMap((report) =>
    report.resolvedAt ? [report.resolvedAt.getTime() - report.createdAt.getTime()] : []
  );
  const avgResolutionHours =
    resolutionDurations.length > 0
      ? Math.round(
          (resolutionDurations.reduce((sum, ms) => sum + ms, 0) /
            resolutionDurations.length /
            3_600_000) *
            10
        ) / 10
      : null;

  return NextResponse.json({
    totalUsers,
    totalNeeds,
    totalContracts,
    totalCredentials,
    pendingVerifications,
    totalVerified,
    recentNeeds,
    recentContracts,
    pendingContractCancellations,
    trust: {
      reports7d,
      reports30d,
      avgResolutionHours,
      topReasons: topReasonRows.map((row) => ({ reason: row.reason, count: row._count.reason })),
      watchlistCount,
      watchlist,
    },
  });
});
