import { type NextRequest, NextResponse } from "next/server";

import { z } from "zod";

import { requireAdmin } from "@/lib/admin";
import { withApiHandler } from "@/lib/api-handler";
import { auditLog, getClientInfo } from "@/lib/audit";
import { prisma } from "@/lib/prisma";

const moderationSchema = z.object({
  action: z.enum(["clear", "remove"]),
});

/** Admin decision on a quarantined need: publish it or take it down. */
export const POST = withApiHandler(
  async (req: NextRequest, _ctx, { params }: { params: { id: string } }) => {
    const auth = await requireAdmin();
    if (!auth.authorized) return auth.response;

    const parsed = moderationSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }

    const need = await prisma.need.findUnique({
      where: { id: params.id },
      select: { id: true, title: true, moderationFlag: true },
    });
    if (!need) {
      return NextResponse.json({ error: "Need not found" }, { status: 404 });
    }

    const { ip, userAgent } = getClientInfo(req);
    const adminEmail = auth.user.email ?? null;
    if (parsed.data.action === "remove") {
      await prisma.need.delete({ where: { id: need.id } });
      await auditLog({
        event: "MODERATION_REMOVED",
        userId: auth.user.id,
        email: adminEmail,
        ip,
        userAgent,
        path: `/api/v1/admin/needs/${need.id}/moderation`,
        metadata: { needId: need.id, title: need.title, flag: need.moderationFlag },
      });
      return NextResponse.json({ removed: true });
    }

    await prisma.need.update({
      where: { id: need.id },
      data: { moderationFlag: null, moderationFlaggedAt: null },
    });
    await auditLog({
      event: "MODERATION_CLEARED",
      userId: auth.user.id,
      email: adminEmail,
      ip,
      userAgent,
      path: `/api/v1/admin/needs/${need.id}/moderation`,
      metadata: { needId: need.id, title: need.title, flag: need.moderationFlag },
    });
    return NextResponse.json({ cleared: true });
  }
);
