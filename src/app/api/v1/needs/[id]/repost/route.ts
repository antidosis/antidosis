import { type NextRequest, NextResponse } from "next/server";

import { withApiHandler } from "@/lib/api-handler";
import { requireVerifiedParticipation } from "@/lib/participation";
import { prisma } from "@/lib/prisma";
import { rateLimit, getRateLimitIdentifier } from "@/lib/rate-limit";
import { resolveEntityId } from "@/lib/resolve-id";
import { createClient } from "@/lib/supabase/server";

export const POST = withApiHandler(
  async (req: NextRequest, _ctx, { params }: { params: { id: string } }) => {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const participation = await requireVerifiedParticipation(user.id);
    if (!participation.ok) return participation.response;

    const limit = await rateLimit(
      getRateLimitIdentifier(req, user.id),
      {
        windowMs: 60 * 60_000,
        maxRequests: 10,
      },
      "need-repost"
    );
    if (!limit.allowed) {
      return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
    }

    const profile = await prisma.profile.findUnique({
      where: { userId: user.id },
      select: { id: true },
    });
    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    // Accept full UUIDs or unique id prefixes (as printed in terminal tables)
    const needId = await resolveEntityId("need", params.id);
    if (!needId) {
      return NextResponse.json({ error: "Need not found" }, { status: 404 });
    }

    const need = await prisma.need.findUnique({
      where: { id: needId },
      select: { posterId: true, status: true },
    });
    if (!need) {
      return NextResponse.json({ error: "Need not found" }, { status: 404 });
    }
    if (need.posterId !== profile.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (need.status !== "archived") {
      return NextResponse.json({ error: "Can only re-post archived needs" }, { status: 400 });
    }

    const updated = await prisma.need.update({
      where: { id: needId },
      data: { status: "open", updatedAt: new Date() },
    });

    return NextResponse.json({ need: updated });
  }
);
