"use client";

import type { ApiUsersSearchResponse } from "@/lib/api-types";

import type { HandlerContext, HandlerResult } from "./types";

export async function handleChat(ctx: HandlerContext): Promise<HandlerResult> {
  const channelName = ctx.args.join(" ") || "";
  if (!channelName) {
    if (ctx.channels.length === 0) {
      ctx.addSys("No channels available.", "info");
      return { handled: true };
    }
    const list = ctx.channels.map((c) => `  #${c.name}`).join("\n");
    ctx.addSys(
      `Available channels:\n${list}\n\n` +
        `💡 Type /chat <channel-name> to join one, or click it in the sidebar.`,
      "info"
    );
    return { handled: true };
  }
  const channel = ctx.channels.find((c) => c.name?.toLowerCase() === channelName.toLowerCase());
  if (channel) {
    ctx.setActiveContext({ type: "channel", id: channel.id, name: channel.name });
    ctx.addSys(`Switched to #${channel.name}`, "success");
  } else {
    const closest = ctx.channels
      .map((c) => ({
        name: c.name,
        score: c.name.toLowerCase().includes(channelName.toLowerCase()) ? 1 : 0,
      }))
      .sort((a, b) => b.score - a.score)[0];
    ctx.addSys(
      `Channel "${channelName}" not found.` +
        (closest ? ` Did you mean #${closest.name}?` : "") +
        `\n💡 Use /chat with no argument to see available channels.`,
      "error"
    );
  }
  return { handled: true };
}

export async function handleDm(ctx: HandlerContext): Promise<HandlerResult> {
  const recipient = ctx.args[0]?.trim();
  const message = ctx.args.slice(1).join(" ");

  // /dm threads — list all conversations. Only the bare word counts: a user
  // actually named "threads" is still reachable via "/dm threads <message>".
  if (recipient?.toLowerCase() === "threads" && ctx.args.length === 1) {
    const threads = ctx.dmThreads;
    if (!threads.length) {
      ctx.addSys("No conversations yet. Start one with /dm <name>.", "info");
      return { handled: true };
    }
    const list = threads
      .slice(0, 20)
      .map(
        (t) =>
          `  ${t.otherUser.fullName || "User"}${t.unreadCount > 0 ? ` (${t.unreadCount} unread)` : ""} — ${(t.lastMessage?.content || "").slice(0, 40) || "no messages yet"}`
      )
      .join("\n");
    ctx.addSys(
      `💬 Your conversations (${threads.length})\n${list}\n\n💡 /dm <name> to message someone`,
      "info"
    );
    return { handled: true };
  }

  if (!recipient) {
    const lastUser = ctx.session.lastViewed?.userId;
    if (lastUser) {
      // Re-open last DM
      const thread = ctx.dmThreads.find((t) => t.otherUser.id === lastUser);
      if (thread) {
        ctx.setActiveContext({
          type: "dm",
          threadId: thread.id,
          otherUserId: thread.otherUser.id,
          otherUserName: thread.otherUser.fullName || "User",
        });
        ctx.addSys(`📎 Re-opened DM with ${thread.otherUser.fullName || "User"}.`, "success");
        return { handled: true };
      }
    }
    const online = ctx.onlineUsers.slice(0, 5);
    let hint = `Usage: /dm <name-or-id> [message]\n\n`;
    if (online.length > 0) {
      hint += `Online now:\n${online.map((u) => `  ${u.fullName || u.id}`).join("\n")}\n\n`;
    }
    hint += `💡 Type /dm <name> to start a conversation, or click a user in the sidebar.`;
    ctx.addSys(hint, "info");
    return { handled: true };
  }
  if (message.length > 2000) {
    ctx.addSys("❌ Message must be under 2000 characters.", "error");
    return { handled: true };
  }
  const q = recipient.replace(/^@/, "").toLowerCase();
  try {
    const res = await fetch(`/api/v1/terminal/users/search?q=${encodeURIComponent(q)}`);
    const data = (await res.json()) as ApiUsersSearchResponse;
    if (!res.ok || !data.users?.length) {
      ctx.addSys(`No users found matching "${recipient}".`, "error");
      return { handled: true };
    }
    if (data.users.length === 1) {
      const p = data.users[0];
      // Open the DM context directly — the first message POST to
      // /api/v1/terminal/dm/messages get-or-creates the thread server-side.
      const existing = ctx.dmThreads.find((t) => t.otherUser.id === p.id);
      ctx.setActiveContext({
        type: "dm",
        threadId: existing?.id,
        otherUserId: p.id,
        otherUserName: p.fullName || "User",
      });
      if (message) {
        const msgRes = await fetch("/api/v1/terminal/dm/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: p.id, content: message }),
        });
        if (msgRes.ok) {
          const d = (await msgRes.json().catch(() => ({}))) as { threadId?: string };
          if (d.threadId) {
            ctx.setActiveContext({
              type: "dm",
              threadId: d.threadId,
              otherUserId: p.id,
              otherUserName: p.fullName || "User",
            });
          }
          ctx.addSys(`Sent DM to ${p.fullName || p.id}: ${message}`, "success");
        } else {
          const err = await msgRes.json().catch(() => ({}));
          ctx.addSys(err.error || "Message failed to send", "error");
        }
      } else {
        ctx.addSys(`Started DM with ${p.fullName || p.id}.`, "success");
      }
    } else {
      ctx.setPendingChoices({ type: "dm", options: data.users.slice(0, 8) });
      ctx.addSys(
        `Multiple users found:\n` +
          data.users
            .slice(0, 8)
            .map(
              (p, i) => `${i + 1}. ${p.fullName || "Unknown"} (${p.locationName || "No location"})`
            )
            .join("\n") +
          `\n\nReply with a number to choose.`,
        "info"
      );
    }
  } catch {
    ctx.addSys("Failed to search for user", "error");
  }
  return { handled: true };
}
