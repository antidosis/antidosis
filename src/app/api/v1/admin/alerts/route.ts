import { type NextRequest, NextResponse } from "next/server";

import { requireAdmin } from "@/lib/admin";
import { withApiHandler } from "@/lib/api-handler";
import { prisma } from "@/lib/prisma";
import {
  REGULATED_PROFESSIONS,
  credentialTypeLabel,
  regulatedRequirement,
} from "@/lib/regulated-work";

export const dynamic = "force-dynamic";

const DAY_MS = 24 * 60 * 60 * 1000;
const LATEST_TAKE = 5;

/**
 * Admin alert center: counts plus the latest items needing action across the
 * trust & safety queues. The overview tab polls this lightly (~30s) so admins
 * see new work without refreshing.
 */
export const GET = withApiHandler(async (_req: NextRequest) => {
  const auth = await requireAdmin();
  if (!auth.authorized) return auth.response;

  const since7d = new Date(Date.now() - 7 * DAY_MS);

  const [
    openReportsCount,
    pendingVerificationsCount,
    openSupportCount,
    escalatedDisputesCount,
    recentBansCount,
    reports,
    verifications,
    supportTickets,
    disputes,
    bans,
    regulatedCandidates,
  ] = await Promise.all([
    prisma.report.count({ where: { status: "open" } }),
    prisma.credential.count({ where: { isVerified: false } }),
    prisma.supportRequest.count({ where: { status: { in: ["open", "in_progress"] } } }),
    prisma.contract.count({ where: { cancelEscalatedAt: { not: null } } }),
    prisma.profile.count({ where: { bannedAt: { gte: since7d } } }),
    prisma.report.findMany({
      where: { status: "open" },
      orderBy: { createdAt: "desc" },
      take: LATEST_TAKE,
      select: {
        id: true,
        reason: true,
        targetType: true,
        targetId: true,
        createdAt: true,
        reporter: { select: { fullName: true, email: true } },
      },
    }),
    prisma.credential.findMany({
      where: { isVerified: false },
      orderBy: { createdAt: "desc" },
      take: LATEST_TAKE,
      select: {
        id: true,
        type: true,
        title: true,
        createdAt: true,
        profile: { select: { fullName: true, email: true } },
      },
    }),
    prisma.supportRequest.findMany({
      where: { status: { in: ["open", "in_progress"] } },
      orderBy: { createdAt: "desc" },
      take: LATEST_TAKE,
      select: {
        id: true,
        reference: true,
        subject: true,
        status: true,
        createdAt: true,
        profile: { select: { fullName: true, handle: true } },
      },
    }),
    prisma.contract.findMany({
      where: { cancelEscalatedAt: { not: null } },
      orderBy: { cancelEscalatedAt: "desc" },
      take: LATEST_TAKE,
      select: {
        id: true,
        cancelEscalatedAt: true,
        cancelRequestedAt: true,
        cancelReason: true,
        need: { select: { title: true } },
      },
    }),
    prisma.profile.findMany({
      where: { bannedAt: { gte: since7d } },
      orderBy: { bannedAt: "desc" },
      take: LATEST_TAKE,
      select: { id: true, fullName: true, email: true, bannedAt: true, bannedReason: true },
    }),
    // Regulated work: live needs in a regulated category whose poster lacks a
    // verified matching credential. Candidates are filtered in JS below.
    prisma.need.findMany({
      where: {
        status: { in: ["open", "active"] },
        needCategory: { in: Object.keys(REGULATED_PROFESSIONS) },
      },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: {
        id: true,
        title: true,
        needCategory: true,
        poster: {
          select: {
            id: true,
            fullName: true,
            email: true,
            credentials: { where: { isVerified: true }, select: { type: true } },
          },
        },
      },
    }),
  ]);

  const regulatedAlerts = regulatedCandidates
    .map((need) => {
      const requirement = need.needCategory ? regulatedRequirement(need.needCategory) : null;
      if (!requirement) return null;
      const verifiedTypes = new Set(need.poster.credentials.map((c) => c.type));
      const satisfied = requirement.credentialTypes.some((type) => verifiedTypes.has(type));
      if (satisfied) return null;
      return {
        needId: need.id,
        needTitle: need.title,
        category: need.needCategory,
        posterName: need.poster.fullName || need.poster.email,
        missing: requirement.credentialTypes.map(credentialTypeLabel),
      };
    })
    .filter(Boolean)
    .slice(0, LATEST_TAKE);

  return NextResponse.json({
    counts: {
      openReports: openReportsCount,
      pendingVerifications: pendingVerificationsCount,
      openSupportTickets: openSupportCount,
      escalatedDisputes: escalatedDisputesCount,
      recentBans: recentBansCount,
      regulatedAlerts: regulatedAlerts.length,
    },
    reports,
    verifications,
    supportTickets,
    disputes,
    bans,
    regulated: regulatedAlerts,
  });
});
