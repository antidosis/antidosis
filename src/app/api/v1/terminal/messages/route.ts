import { type NextRequest, NextResponse } from "next/server";

import { type Prisma } from "@prisma/client";

import { isAdminEmail } from "@/lib/admin";
import { withApiHandler } from "@/lib/api-handler";
import { createNotification } from "@/lib/notifications";
import { requireVerifiedParticipation } from "@/lib/participation";
import { prisma } from "@/lib/prisma";
import { rateLimit, getRateLimitIdentifier } from "@/lib/rate-limit";
import { sendTerminalMessageSchema } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";

const MENTION_REGEX = /@([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})/gi;

// Only admins may speak with an admin-broadcast prefix — strip it from
// everyone else so members cannot impersonate admin broadcasts.
const ADMIN_PREFIX_RE = /^\s*\[(?:📢\s*)?admin\]\s*/i;

export const GET = withApiHandler(async (req: NextRequest) => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const limit = await rateLimit(
    getRateLimitIdentifier(req, user.id),
    {
      windowMs: 60_000,
      maxRequests: 60,
    },
    "terminal-messages-list"
  );
  if (!limit.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const channelId = req.nextUrl.searchParams.get("channelId");
  if (!channelId) {
    return NextResponse.json({ error: "channelId required" }, { status: 400 });
  }

  const channel = await prisma.terminalChannel.findUnique({
    where: { id: channelId },
    select: { id: true, type: true },
  });
  if (!channel) {
    return NextResponse.json({ error: "Channel not found" }, { status: 404 });
  }
  if (channel.type === "staff" && !isAdminEmail(user.email || "")) {
    return NextResponse.json({ error: "Forbidden: staff channel is admin-only" }, { status: 403 });
  }

  const take = Math.max(
    1,
    Math.min(parseInt(req.nextUrl.searchParams.get("limit") || "100", 10) || 100, 200)
  );
  const skip = Math.max(0, parseInt(req.nextUrl.searchParams.get("skip") || "0", 10) || 0);

  const messages = await prisma.terminalMessage.findMany({
    where: { channelId, deletedAt: null },
    orderBy: { createdAt: "desc" },
    take,
    skip,
    select: {
      id: true,
      content: true,
      attachments: true,
      createdAt: true,
      sender: {
        select: {
          id: true,
          fullName: true,
          avatarUrl: true,
        },
      },
      reactions: {
        select: {
          id: true,
          emoji: true,
          userId: true,
        },
      },
    },
  });

  return NextResponse.json({ messages: messages.reverse() });
});

export const POST = withApiHandler(async (req: NextRequest) => {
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
      windowMs: 5 * 60_000,
      maxRequests: 30,
    },
    "terminal-messages-post"
  );
  if (!limit.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const profile = await prisma.profile.findUnique({
    where: { userId: user.id },
    select: { id: true, fullName: true },
  });
  if (!profile) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = sendTerminalMessageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { channelId, content, attachments } = parsed.data;

  const channel = await prisma.terminalChannel.findUnique({
    where: { id: channelId },
    select: { id: true, name: true, type: true },
  });
  if (!channel) {
    return NextResponse.json({ error: "Channel not found" }, { status: 404 });
  }

  const senderIsAdmin = isAdminEmail(user.email || "");
  if (channel.type === "staff" && !senderIsAdmin) {
    return NextResponse.json({ error: "Forbidden: staff channel is admin-only" }, { status: 403 });
  }

  const safeContent = senderIsAdmin ? content : content.replace(ADMIN_PREFIX_RE, "");
  if (!safeContent.trim() && !attachments?.length) {
    return NextResponse.json(
      { error: "content is required unless attachments are provided" },
      { status: 400 }
    );
  }

  const message = await prisma.terminalMessage.create({
    data: {
      channelId,
      senderId: profile.id,
      content: safeContent,
      attachments: attachments as Prisma.InputJsonValue,
    },
    select: {
      id: true,
      content: true,
      attachments: true,
      createdAt: true,
      sender: {
        select: {
          id: true,
          fullName: true,
          avatarUrl: true,
        },
      },
      reactions: {
        select: {
          id: true,
          emoji: true,
          userId: true,
        },
      },
    },
  });

  // Handle mentions
  const mentionedIds = Array.from(safeContent.matchAll(MENTION_REGEX)).map((m) => m[1]);
  for (const mentionedId of mentionedIds) {
    if (mentionedId !== profile.id) {
      createNotification({
        userId: mentionedId,
        type: "mention",
        title: "You were mentioned in the Relay",
        body: `${profile.fullName || "Someone"} mentioned you in #${channel.name}`,
        data: { channelId, messageId: message.id },
      }).catch(() => {});
    }
  }

  return NextResponse.json({ message }, { status: 201 });
});
