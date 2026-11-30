import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";

import { describe, expect, it, vi, beforeEach } from "vitest";

import { handleChat, handleDm } from "./chat";
import type { HandlerContext } from "./types";
import type { ActiveContext, Channel } from "../terminal-types";

function makeCtx(overrides: Partial<HandlerContext> = {}): HandlerContext {
  return {
    args: [],
    router: { push: vi.fn() } as unknown as AppRouterInstance,
    myProfile: null,
    user: { id: "user-1" },
    isAdmin: false,
    channels: [],
    setActiveContext: vi.fn(),
    activeContext: { type: "none", id: "" } as unknown as ActiveContext,
    session: {
      version: 2,
      userId: "user-1",
      cwd: "/",
      wizard: null,
      env: {},
      aliases: {},
      macros: {},
      history: [],
      bookmarks: {},
      lab: { drafts: [], notes: [], wants: [], scripts: {}, folders: [] },
      xp: 0,
      badges: [],
      streakDays: 0,
      lastActiveDate: "2026-05-25",
      settings: {
        theme: "default",
        compactMode: false,
        notifyDm: true,
        notifyMention: true,
        showAmbientStatus: true,
        showTypingIndicator: true,
        voiceEnabled: false,
        vimMode: false,
        commandProgression: false,
      },
      lastViewed: {},
    },
    setSession: vi.fn(),
    refreshGamification: vi.fn(),
    setMessages: vi.fn(),
    setSysMessages: vi.fn(),
    addSys: vi.fn(),
    onlineUsers: [],
    dmThreads: [],
    setWizard: vi.fn(),
    setPendingChoices: vi.fn(),
    cmdHistory: [],
    ...overrides,
  };
}

describe("handleChat", () => {
  it("switches to existing channel", async () => {
    const ctx = makeCtx({
      args: ["general"],
      channels: [{ id: "ch1", name: "general" }] as unknown as Channel[],
    });
    await handleChat(ctx);
    expect(ctx.setActiveContext).toHaveBeenCalledWith({
      type: "channel",
      id: "ch1",
      name: "general",
    });
    expect(ctx.addSys).toHaveBeenCalledWith("Switched to #general", "success");
  });

  it("lists channels when no arg", async () => {
    const ctx = makeCtx({
      channels: [{ id: "ch1", name: "general" }] as unknown as Channel[],
    });
    await handleChat(ctx);
    expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("general"), "info");
  });

  it("errors when channel not found", async () => {
    const ctx = makeCtx({ args: ["missing"], channels: [] });
    await handleChat(ctx);
    expect(ctx.addSys).toHaveBeenCalledWith(
      expect.stringContaining('Channel "missing" not found'),
      "error"
    );
  });

  it("is case-insensitive", async () => {
    const ctx = makeCtx({
      args: ["GENERAL"],
      channels: [{ id: "ch1", name: "general" }] as unknown as Channel[],
    });
    await handleChat(ctx);
    expect(ctx.setActiveContext).toHaveBeenCalledWith({
      type: "channel",
      id: "ch1",
      name: "general",
    });
  });
});

describe("handleDm", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    global.fetch = vi.fn();
  });

  it("shows usage when no recipient and no last dm", async () => {
    const ctx = makeCtx();
    await handleDm(ctx);
    expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Usage: /dm"), "info");
  });

  it("rejects messages over 2000 chars", async () => {
    const ctx = makeCtx({ args: ["Alice", "x".repeat(2001)] });
    await handleDm(ctx);
    expect(ctx.addSys).toHaveBeenCalledWith(
      expect.stringContaining("under 2000 characters"),
      "error"
    );
  });

  it("lists conversations for bare '/dm threads'", async () => {
    const ctx = makeCtx({
      args: ["threads"],
      dmThreads: [
        {
          id: "t1",
          otherUser: { id: "p1", fullName: "Alice" },
          unreadCount: 0,
          lastMessage: null,
        } as unknown as HandlerContext["dmThreads"][number],
      ],
    });
    await handleDm(ctx);
    expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Your conversations"), "info");
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("treats 'threads' as a username when a message follows", async () => {
    vi.mocked(global.fetch)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ users: [{ id: "p9", fullName: "Threads" }] }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ threadId: "t9", message: {} }),
      } as Response);
    const ctx = makeCtx({ args: ["threads", "hello"] });
    await handleDm(ctx);
    expect(global.fetch).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("/api/v1/terminal/users/search?q=threads")
    );
    expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Sent DM"), "success");
  });

  it("errors when no users found", async () => {
    vi.mocked(global.fetch).mockResolvedValue({
      ok: true,
      json: async () => ({ users: [] }),
    } as Response);
    const ctx = makeCtx({ args: ["Nobody"] });
    await handleDm(ctx);
    expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("No users found"), "error");
  });

  it("errors on failed search response", async () => {
    vi.mocked(global.fetch).mockResolvedValue({
      ok: false,
      json: async () => ({}),
    } as Response);
    const ctx = makeCtx({ args: ["Nobody"] });
    await handleDm(ctx);
    expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("No users found"), "error");
  });

  it("opens DM context directly and sends message for single match", async () => {
    vi.mocked(global.fetch)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ users: [{ id: "p1", fullName: "Alice" }] }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ threadId: "t1", message: {} }),
      } as Response);
    const ctx = makeCtx({ args: ["Alice", "hello"] });
    await handleDm(ctx);
    // No POST to the GET-only /dm/threads route — the message POST
    // get-or-creates the thread server-side.
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(global.fetch).toHaveBeenNthCalledWith(
      2,
      "/api/v1/terminal/dm/messages",
      expect.objectContaining({ method: "POST" })
    );
    expect(ctx.setActiveContext).toHaveBeenCalledWith({
      type: "dm",
      threadId: "t1",
      otherUserId: "p1",
      otherUserName: "Alice",
    });
    expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Sent DM"), "success");
  });

  it("opens DM context without posting when no message given", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ users: [{ id: "p1", fullName: "Alice" }] }),
    } as Response);
    const ctx = makeCtx({ args: ["Alice"] });
    await handleDm(ctx);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(ctx.setActiveContext).toHaveBeenCalledWith({
      type: "dm",
      threadId: undefined,
      otherUserId: "p1",
      otherUserName: "Alice",
    });
    expect(ctx.addSys).toHaveBeenCalledWith(
      expect.stringContaining("Started DM with Alice"),
      "success"
    );
  });

  it("reuses the existing thread id when the conversation is already open", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ users: [{ id: "p1", fullName: "Alice" }] }),
    } as Response);
    const ctx = makeCtx({
      args: ["Alice"],
      dmThreads: [
        {
          id: "t1",
          otherUser: { id: "p1", fullName: "Alice" },
          unreadCount: 0,
          lastMessage: null,
        } as unknown as HandlerContext["dmThreads"][number],
      ],
    });
    await handleDm(ctx);
    expect(ctx.setActiveContext).toHaveBeenCalledWith({
      type: "dm",
      threadId: "t1",
      otherUserId: "p1",
      otherUserName: "Alice",
    });
  });

  it("handles message send failure gracefully", async () => {
    vi.mocked(global.fetch)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ users: [{ id: "p1", fullName: "Alice" }] }),
      } as Response)
      .mockResolvedValueOnce({
        ok: false,
        json: async () => ({ error: "blocked" }),
      } as Response);
    const ctx = makeCtx({ args: ["Alice", "hello"] });
    await handleDm(ctx);
    expect(ctx.addSys).toHaveBeenCalledWith("blocked", "error");
  });

  it("shows choice prompt for multiple matches", async () => {
    vi.mocked(global.fetch).mockResolvedValue({
      ok: true,
      json: async () => ({
        users: [
          { id: "p1", fullName: "Alice", locationName: "Sydney" },
          { id: "p2", fullName: "Alicia", locationName: "Melbourne" },
        ],
      }),
    } as Response);
    const ctx = makeCtx({ args: ["Ali"] });
    await handleDm(ctx);
    expect(ctx.setPendingChoices).toHaveBeenCalled();
    expect(ctx.addSys).toHaveBeenCalledWith(
      expect.stringContaining("Multiple users found"),
      "info"
    );
  });

  it("strips @ prefix from recipient", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ users: [{ id: "p1", fullName: "Alice" }] }),
    } as Response);
    const ctx = makeCtx({ args: ["@Alice"] });
    await handleDm(ctx);
    expect(global.fetch).toHaveBeenNthCalledWith(1, expect.stringContaining("q=alice"));
  });

  it("handles search exception", async () => {
    vi.mocked(global.fetch).mockRejectedValue(new Error(""));
    const ctx = makeCtx({ args: ["Alice"] });
    await handleDm(ctx);
    expect(ctx.addSys).toHaveBeenCalledWith("Failed to search for user", "error");
  });
});
