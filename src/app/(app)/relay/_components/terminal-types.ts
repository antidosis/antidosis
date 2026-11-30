export interface Channel {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  type: string;
  order: number;
}

export interface Thread {
  id: string;
  otherUser: {
    id: string;
    fullName: string | null;
    avatarUrl: string | null;
  };
  lastMessage: {
    id: string;
    content: string;
    createdAt: string;
    senderId: string;
    isRead: boolean;
  } | null;
  unreadCount: number;
  updatedAt: string;
}

export interface Reaction {
  id: string;
  emoji: string;
  userId: string;
}

export interface Attachment {
  url: string;
  type: string;
  name: string;
}

export interface Msg {
  id: string;
  content: string;
  attachments: Attachment[];
  createdAt: string;
  sender: {
    id: string;
    fullName: string | null;
    avatarUrl: string | null;
  };
  reactions: Reaction[];
}

export interface ActiveContext {
  type: "channel" | "dm" | "console";
  id?: string;
  name?: string;
  threadId?: string;
  otherUserId?: string;
  otherUserName?: string;
}

export interface SysMsg {
  id: string;
  text: string;
  type: "info" | "error" | "success" | "command";
  timestamp: number;
  /** Room this message belongs to (see roomKeyOf) — traffic stays on its net. */
  room: string;
}

/**
 * The room a context represents, for scoping system traffic. On a real net,
 * transmissions belong to the channel they were sent on — you tune away, they
 * stay there. System output follows the same rule: a command run in the base
 * station answers in the base station, not in every room you visit later.
 */
export function roomKeyOf(ctx: ActiveContext | null): string {
  if (!ctx) return "console:Base station";
  if (ctx.type === "channel") return `channel:${ctx.id ?? "unknown"}`;
  if (ctx.type === "dm") return `dm:${ctx.otherUserId ?? ctx.threadId ?? "unknown"}`;
  return `console:${ctx.name ?? "Base station"}`;
}

export interface OnlineUser {
  id: string;
  fullName: string | null;
  avatarUrl: string | null;
}

export interface PendingChoice {
  type: "dm";
  options: { id: string; fullName: string | null; locationName: string | null }[];
  /** Room the choice list was raised in (see roomKeyOf) — it only intercepts input there. */
  room?: string;
}

export interface ReplyTarget {
  id: string;
  content: string;
  senderName: string | null;
}
