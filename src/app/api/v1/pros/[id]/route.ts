import { type NextRequest, NextResponse } from "next/server";

import { withApiHandler } from "@/lib/api-handler";
import { prisma } from "@/lib/prisma";
import { getDirectoryProfile } from "@/lib/public-content";
import { getRateLimitIdentifier, rateLimit } from "@/lib/rate-limit";
import { resolveEntityId } from "@/lib/resolve-id";
import { HANDLE_FORMAT_RE } from "@/lib/schemas";
import { isBlockedAgent } from "@/lib/security/bots";
import { withCors } from "@/lib/security/cors";

export const dynamic = "force-dynamic";

export const GET = withCors(
  withApiHandler(async (req: NextRequest, _ctx, { params }: { params: { id: string } }) => {
    if (isBlockedAgent(req.headers.get("user-agent"))) {
      return NextResponse.json({ error: "Not available" }, { status: 403 });
    }
    const budget = await rateLimit(
      getRateLimitIdentifier(req),
      { windowMs: 60_000, maxRequests: 60 },
      "directory-read"
    );
    if (!budget.allowed) {
      return NextResponse.json(
        { error: "Too many requests — slow down" },
        {
          status: 429,
          headers: { "Retry-After": String(Math.ceil((budget.resetAt - Date.now()) / 1000)) },
        }
      );
    }

    // Accept a full UUID, a unique id prefix, or the member's @handle — the
    // handle keeps shared listing links short enough to say out loud.
    let id = await resolveEntityId("profile", params.id);
    if (!id) {
      const raw = params.id.startsWith("@") ? params.id.slice(1) : params.id;
      const handle = raw.toLowerCase();
      if (HANDLE_FORMAT_RE.test(handle)) {
        const byHandle = await prisma.profile.findUnique({
          where: { handle },
          select: { id: true },
        });
        id = byHandle?.id ?? null;
      }
    }
    if (!id) return NextResponse.json({ error: "Listing not found" }, { status: 404 });

    const listing = await getDirectoryProfile(id);
    if (!listing) return NextResponse.json({ error: "Listing not found" }, { status: 404 });

    return NextResponse.json(listing, {
      headers: {
        // Fresh on every read — a stale hit here shows "listing unavailable"
        // right after a member goes live.
        "Cache-Control": "no-store",
      },
    });
  })
);
