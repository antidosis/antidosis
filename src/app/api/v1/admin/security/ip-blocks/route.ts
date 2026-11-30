import { type NextRequest, NextResponse } from "next/server";

import { requireAdmin } from "@/lib/admin";
import { withApiHandler } from "@/lib/api-handler";
import { blockIp } from "@/lib/ip-blocks";
import { prisma } from "@/lib/prisma";
import { createIpBlockSchema } from "@/lib/schemas/security";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(async (_req: NextRequest) => {
  const admin = await requireAdmin();
  if (!admin.authorized) return admin.response;

  const blocks = await prisma.ipBlock.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return NextResponse.json({ blocks });
});

export const POST = withApiHandler(async (req: NextRequest) => {
  const admin = await requireAdmin();
  if (!admin.authorized) return admin.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = createIpBlockSchema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return NextResponse.json(
      { error: first?.message ?? "Check the highlighted fields and try again" },
      { status: 400 }
    );
  }
  const input = parsed.data;

  const expiresAt = input.expiresInDays
    ? new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000)
    : null;

  const block = await blockIp({
    ip: input.ip,
    reason: input.reason || null,
    accountId: input.accountId || null,
    blockedBy: admin.user.id,
    expiresAt,
  });

  return NextResponse.json({ block }, { status: 201 });
});
