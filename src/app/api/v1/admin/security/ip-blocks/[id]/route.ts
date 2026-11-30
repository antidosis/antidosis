import { type NextRequest, NextResponse } from "next/server";

import { requireAdmin } from "@/lib/admin";
import { withApiHandler } from "@/lib/api-handler";
import { unblockIp } from "@/lib/ip-blocks";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export const DELETE = withApiHandler(
  async (_req: NextRequest, _ctx, { params }: { params: { id: string } }) => {
    const admin = await requireAdmin();
    if (!admin.authorized) return admin.response;

    const existing = await prisma.ipBlock.findUnique({ where: { id: params.id } });
    if (!existing) {
      return NextResponse.json({ error: "Block not found" }, { status: 404 });
    }

    await unblockIp(existing.ip, admin.user.id);
    return NextResponse.json({ ok: true });
  }
);
