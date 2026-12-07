import { type NextRequest, NextResponse } from "next/server";

import { requireAdmin } from "@/lib/admin";
import { withApiHandler } from "@/lib/api-handler";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** Admin queue of content-screening quarantined needs. */
export const GET = withApiHandler(async (_req: NextRequest) => {
  const auth = await requireAdmin();
  if (!auth.authorized) return auth.response;

  const flagged = await prisma.need.findMany({
    where: { moderationFlag: { not: null } },
    orderBy: { moderationFlaggedAt: "desc" },
    take: 50,
    select: {
      id: true,
      title: true,
      description: true,
      moderationFlag: true,
      moderationFlaggedAt: true,
      status: true,
      needCategory: true,
      poster: { select: { id: true, fullName: true, email: true } },
    },
  });

  return NextResponse.json({ flagged });
});
