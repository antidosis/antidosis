import { type NextRequest, NextResponse } from "next/server";

import { withApiHandler } from "@/lib/api-handler";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(async (_req: NextRequest) => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const profile = await prisma.profile.findUnique({
    where: { userId: user.id },
    select: { id: true },
  });

  if (!profile) {
    return NextResponse.json([]);
  }

  // Caller's own acceptances plus completed acceptances on the caller's own
  // needs — posters review fulfillers, so they need the fulfiller rows too.
  const rows = await prisma.acceptance.findMany({
    where: {
      OR: [{ userId: profile.id }, { status: "completed", need: { posterId: profile.id } }],
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      userId: true,
      status: true,
      message: true,
      need: { select: { id: true, title: true, posterId: true } },
    },
  });

  const acceptances = rows.map((row) => ({
    ...row,
    asPoster: row.userId !== profile.id,
  }));

  return NextResponse.json(acceptances);
});
