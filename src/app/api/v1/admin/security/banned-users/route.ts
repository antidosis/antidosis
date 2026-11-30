import { type NextRequest, NextResponse } from "next/server";

import { requireAdmin } from "@/lib/admin";
import { withApiHandler } from "@/lib/api-handler";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(async (_req: NextRequest) => {
  const admin = await requireAdmin();
  if (!admin.authorized) return admin.response;

  const users = await prisma.profile.findMany({
    where: { bannedAt: { not: null } },
    select: {
      id: true,
      fullName: true,
      email: true,
      mobile: true,
      bannedAt: true,
      bannedReason: true,
    },
    orderBy: { bannedAt: "desc" },
    take: 100,
  });

  return NextResponse.json({ users });
});
