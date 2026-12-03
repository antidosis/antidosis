import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";

import { describe, expect, it, vi, beforeEach } from "vitest";

import {
  handleNeeds,
  handleNeed,
  handleRecommended,
  handleNearby,
  handleAcceptNeed,
  handleInterests,
  handleSelectInterest,
  handleDeclineInterest,
  handleMarkComplete,
  handleRepost,
  handleNeedClose,
  handleNeedDelete,
  handleContracts,
  handleContract,
  handleSign,
  handleComplete,
  handleCancel,
  handleRequestCancel,
  handleRespondCancel,
  handleRemind,
  handleTerms,
  handleEscalate,
  handleReviews,
  handleReview,
  handleNeedEdit,
  handlePost,
} from "./marketplace";
import type { HandlerContext } from "./types";
import type { MyProfile } from "./types";
import type { ActiveContext } from "../terminal-types";

const NEED_ID = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";
const ACC_ID = "b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e";
const ACC2_ID = "d4e5f6a7-b8c9-4d0e-8f1a-2b3c4d5e6f7a";
const CON_ID = "c3d4e5f6-a7b8-4c9d-8e1f-2a3b4c5d6e7f";

function makeCtx(overrides: Partial<HandlerContext> = {}): HandlerContext {
  return {
    args: [],
    router: { push: vi.fn() } as unknown as AppRouterInstance,
    myProfile: {
      id: "profile-1",
      fullName: "Test User",
      mobileVerified: true,
    } as unknown as MyProfile,
    user: { id: "auth-user-1" },
    isAdmin: false,
    channels: [],
    setActiveContext: vi.fn(),
    activeContext: { type: "none", id: "" } as unknown as ActiveContext,
    session: {
      version: 2,
      userId: "auth-user-1",
      cwd: "/",
      wizard: null,
      env: {},
      aliases: {},
      macros: {},
      history: [],
      bookmarks: {},
      lab: { drafts: [], notes: [], wants: [], scripts: {}, folders: [] },
      xp: 100,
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

/** Parsed view of every fetch call: method, URL, and JSON body. */
function calls(): { url: string; method: string; body?: unknown }[] {
  return vi.mocked(global.fetch).mock.calls.map(([input, init]) => {
    const i = init as RequestInit | undefined;
    return {
      url: String(input),
      method: i?.method ?? "GET",
      body: i?.body ? JSON.parse(String(i.body)) : undefined,
    };
  });
}

/** Route fetch mocks by URL substring; values are response bodies or { status, body }. */
function mockRoutes(routes: Record<string, unknown>) {
  vi.mocked(global.fetch).mockImplementation(async (input: RequestInfo | URL) => {
    const url = String(input);
    for (const [key, val] of Object.entries(routes)) {
      if (url.includes(key)) {
        const wrapped = val as { status?: number; body?: unknown };
        const hasStatus = typeof wrapped === "object" && wrapped !== null && "status" in wrapped;
        const status = hasStatus ? (wrapped.status ?? 200) : 200;
        const body = hasStatus ? wrapped.body : val;
        return { ok: status >= 200 && status < 300, status, json: async () => body } as Response;
      }
    }
    return { ok: true, status: 200, json: async () => ({}) } as Response;
  });
}

function mockFailure() {
  vi.mocked(global.fetch).mockRejectedValue(new Error(""));
}

describe("marketplace handlers", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    global.fetch = vi.fn();
    vi.stubGlobal(
      "confirm",
      vi.fn(() => true)
    );
  });

  describe("handleNeeds", () => {
    it("shows empty state", async () => {
      mockRoutes({ "/api/v1/needs": { needs: [] } });
      await handleNeeds(makeCtx());
      expect(calls()[0]).toEqual({ url: "/api/v1/needs", method: "GET", body: undefined });
    });

    it("lists needs with the type column read from needCategory", async () => {
      mockRoutes({
        "/api/v1/needs": {
          needs: [
            {
              id: NEED_ID,
              title: "Fix tap",
              exchangeMode: "service",
              needCategory: "goods-swap",
              status: "open",
            },
          ],
        },
      });
      const ctx = makeCtx();
      await handleNeeds(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Fix tap"), "info");
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Goods ↔ Goods"), "info");
    });

    it("labels gift-request needs as Community Ask in the type column", async () => {
      mockRoutes({
        "/api/v1/needs": {
          needs: [
            {
              id: NEED_ID,
              title: "Can't afford a plumber",
              needCategory: "gift-request",
              offerType: "nothing",
              status: "open",
            },
          ],
        },
      });
      const ctx = makeCtx();
      await handleNeeds(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Community Ask"), "info");
    });

    it("labels an offerType-nothing need with no category as a community ask", async () => {
      mockRoutes({
        "/api/v1/needs": {
          needs: [
            {
              id: NEED_ID,
              title: "Free help moving",
              needCategory: null,
              offerType: "nothing",
              status: "open",
            },
          ],
        },
      });
      const ctx = makeCtx();
      await handleNeeds(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Community ask"), "info");
      expect(ctx.addSys).not.toHaveBeenCalledWith(expect.stringContaining("nothing"), "info");
    });

    it("lists my needs from the bare array returned by /needs/mine", async () => {
      mockRoutes({
        "/api/v1/needs/mine": [
          {
            id: NEED_ID,
            title: "Fix tap",
            status: "open",
            _count: { acceptances: 0 },
            acceptances: [],
          },
        ],
      });
      const ctx = makeCtx({ args: ["mine"] });
      await handleNeeds(ctx);
      expect(calls()[0]).toEqual({
        url: "/api/v1/needs/mine",
        method: "GET",
        body: undefined,
      });
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Fix tap"), "info");
    });

    it("handles API error", async () => {
      mockFailure();
      const ctx = makeCtx();
      await handleNeeds(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("Couldn't load needs"),
        "error"
      );
    });

    it("treats giveaway-style free text as a browse query, never a post", async () => {
      // Typed needs route to free-giveaway through call-out drafting
      // (parseCallOut); /needs stays a pure browse command.
      mockRoutes({ "/api/v1/needs": { needs: [] } });
      const ctx = makeCtx({ args: ["free", "couch", "giveaway"] });
      await handleNeeds(ctx);
      expect(calls()[0]).toEqual({ url: "/api/v1/needs", method: "GET", body: undefined });
      expect(ctx.setWizard).not.toHaveBeenCalled();
      expect(calls().some((c) => c.method === "POST")).toBe(false);
    });
  });

  describe("handleNeed", () => {
    it("shows contextual help when no id", async () => {
      const ctx = makeCtx();
      await handleNeed(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("Usage: /need <id>"),
        "error"
      );
    });

    it("reopens last viewed need when no id", async () => {
      const ctx = makeCtx({
        session: { ...makeCtx().session, lastViewed: { needId: NEED_ID } },
      });
      await handleNeed(ctx);
      expect(ctx.router.push).toHaveBeenCalledWith(`/needs/${NEED_ID}`);
    });

    it("navigates to need with valid uuid", async () => {
      const ctx = makeCtx({ args: [NEED_ID] });
      await handleNeed(ctx);
      expect(ctx.router.push).toHaveBeenCalledWith(`/needs/${NEED_ID}`);
    });
  });

  describe("handleRecommended", () => {
    it("shows empty state", async () => {
      mockRoutes({ "/api/v1/needs/recommended": { needs: [] } });
      const ctx = makeCtx();
      await handleRecommended(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("No recommended"), "info");
    });

    it("lists recommendations with type from needCategory", async () => {
      mockRoutes({
        "/api/v1/needs/recommended": {
          needs: [{ id: NEED_ID, title: "Paint fence", needCategory: "goods-swap" }],
        },
      });
      const ctx = makeCtx();
      await handleRecommended(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Paint fence"), "info");
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Goods ↔ Goods"), "info");
    });

    it("handles API error", async () => {
      mockFailure();
      const ctx = makeCtx();
      await handleRecommended(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("Couldn't load recommendations"),
        "error"
      );
    });
  });

  describe("handleNearby", () => {
    it("uses location when available", async () => {
      mockRoutes({
        "/api/v1/needs?location=": {
          needs: [{ id: NEED_ID, title: "Mow lawn", locationName: "Woy Woy" }],
        },
      });
      const ctx = makeCtx({
        myProfile: {
          id: "profile-1",
          fullName: "Test",
          locationName: "Woy Woy",
        } as unknown as MyProfile,
      });
      await handleNearby(ctx);
      expect(calls()[0]).toEqual({
        url: "/api/v1/needs?location=Woy%20Woy&limit=10",
        method: "GET",
        body: undefined,
      });
    });

    it("falls back to no location", async () => {
      mockRoutes({ "/api/v1/needs?limit=10": { needs: [] } });
      const ctx = makeCtx();
      await handleNearby(ctx);
      expect(calls()[0]).toEqual({
        url: "/api/v1/needs?limit=10",
        method: "GET",
        body: undefined,
      });
    });

    it("handles API error", async () => {
      mockFailure();
      const ctx = makeCtx();
      await handleNearby(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("Couldn't load nearby needs"),
        "error"
      );
    });
  });

  describe("handleAcceptNeed", () => {
    it("requires need id", async () => {
      const ctx = makeCtx();
      await handleAcceptNeed(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith("Usage: /accept <need-id> [message]", "error");
    });

    it("rejects malformed need ids", async () => {
      const ctx = makeCtx({ args: ["n1"] });
      await handleAcceptNeed(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Invalid ID"), "error");
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it("rejects messages over 1000 chars", async () => {
      const ctx = makeCtx({ args: [NEED_ID, "x".repeat(1001)] });
      await handleAcceptNeed(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("under 1000 characters"),
        "error"
      );
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it("posts the interest with the server-capped message", async () => {
      mockRoutes({ "/api/v1/acceptances": { acceptance: { id: ACC_ID } } });
      const ctx = makeCtx({ args: [NEED_ID, "I can help"] });
      await handleAcceptNeed(ctx);
      expect(calls()[0]).toEqual({
        url: "/api/v1/acceptances",
        method: "POST",
        body: { needId: NEED_ID, message: "I can help" },
      });
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("Interest expressed"),
        "success"
      );
    });

    it("omits an empty message", async () => {
      mockRoutes({ "/api/v1/acceptances": { acceptance: { id: ACC_ID } } });
      const ctx = makeCtx({ args: [NEED_ID] });
      await handleAcceptNeed(ctx);
      expect(calls()[0].body).toEqual({ needId: NEED_ID });
    });

    it("handles API error", async () => {
      mockFailure();
      const ctx = makeCtx({ args: [NEED_ID] });
      await handleAcceptNeed(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("Failed to accept need"),
        "error"
      );
    });
  });

  describe("handleInterests", () => {
    it("shows empty state when no need has interests", async () => {
      mockRoutes({
        "/api/v1/needs/mine": [
          {
            id: NEED_ID,
            title: "Fix roof",
            status: "open",
            _count: { acceptances: 0 },
            acceptances: [],
          },
        ],
      });
      const ctx = makeCtx();
      await handleInterests(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith("No interests on your needs yet.", "info");
    });

    it("lists pending and accepted interests with names from the poster need view", async () => {
      mockRoutes({
        "/api/v1/needs/mine": [
          {
            id: NEED_ID,
            title: "Fix roof",
            status: "open",
            _count: { acceptances: 2 },
            acceptances: [{ id: ACC_ID }, { id: ACC2_ID }],
          },
        ],
        "/api/v1/needs/": {
          need: {
            id: NEED_ID,
            title: "Fix roof",
            acceptances: [
              { id: ACC_ID, status: "pending", user: { id: "u2", fullName: "Bob" } },
              { id: ACC2_ID, status: "accepted", user: { id: "u3", fullName: "Alice" } },
            ],
          },
        },
      });
      const ctx = makeCtx();
      await handleInterests(ctx);
      const out = vi.mocked(ctx.addSys).mock.calls[0][0] as string;
      expect(out).toContain("Bob (pending)");
      expect(out).toContain("Alice (accepted)");
      expect(out).toContain(`/select ${ACC_ID.slice(0, 8)}`);
    });

    it("handles API error", async () => {
      mockFailure();
      const ctx = makeCtx();
      await handleInterests(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("Couldn't load interests"),
        "error"
      );
    });
  });

  describe("handleSelectInterest", () => {
    it("requires acceptance id", async () => {
      const ctx = makeCtx();
      await handleSelectInterest(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith("Usage: /select <acceptance-id>", "error");
    });

    it("rejects malformed acceptance ids", async () => {
      const ctx = makeCtx({ args: ["a1"] });
      await handleSelectInterest(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Invalid ID"), "error");
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it("accepts first, then selects to form the contract", async () => {
      mockRoutes({
        [`/api/v1/acceptances/${ACC_ID}`]: { acceptance: {}, contract: { id: CON_ID } },
      });
      const ctx = makeCtx({ args: [ACC_ID] });
      await handleSelectInterest(ctx);
      const patchCalls = calls().filter((c) => c.method === "PATCH");
      expect(patchCalls).toEqual([
        { url: `/api/v1/acceptances/${ACC_ID}`, method: "PATCH", body: { status: "accepted" } },
        { url: `/api/v1/acceptances/${ACC_ID}`, method: "PATCH", body: { status: "selected" } },
      ]);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("Contract formed"),
        "success"
      );
    });

    it("treats the free-form select rejection as a successful accept", async () => {
      vi.mocked(global.fetch)
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({ acceptance: {} }),
        } as Response)
        .mockResolvedValueOnce({
          ok: false,
          status: 400,
          json: async () => ({ error: "This post does not require a formal contract." }),
        } as Response);
      const ctx = makeCtx({ args: [ACC_ID] });
      await handleSelectInterest(ctx);
      expect(calls().map((c) => c.body)).toEqual([{ status: "accepted" }, { status: "selected" }]);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("Deal is now active"),
        "success"
      );
    });

    it("stops when the accept step fails", async () => {
      mockRoutes({
        [`/api/v1/acceptances/${ACC_ID}`]: { status: 403, body: { error: "Forbidden" } },
      });
      const ctx = makeCtx({ args: [ACC_ID] });
      await handleSelectInterest(ctx);
      expect(calls()).toHaveLength(1);
      expect(ctx.addSys).toHaveBeenCalledWith("Forbidden", "error");
    });

    it("handles exception", async () => {
      mockFailure();
      const ctx = makeCtx({ args: [ACC_ID] });
      await handleSelectInterest(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("Failed to select interest"),
        "error"
      );
    });
  });

  describe("handleDeclineInterest", () => {
    it("requires acceptance id", async () => {
      const ctx = makeCtx();
      await handleDeclineInterest(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith("Usage: /decline interest <acceptance-id>", "error");
    });

    it("skips the literal 'interest' token", async () => {
      mockRoutes({ [`/api/v1/acceptances/${ACC_ID}`]: { acceptance: {} } });
      const ctx = makeCtx({ args: ["interest", ACC_ID] });
      await handleDeclineInterest(ctx);
      expect(calls()[0]).toEqual({
        url: `/api/v1/acceptances/${ACC_ID}`,
        method: "PATCH",
        body: { status: "declined" },
      });
      expect(ctx.addSys).toHaveBeenCalledWith("✅ Interest declined.", "success");
    });

    it("declines with a bare id too", async () => {
      mockRoutes({ [`/api/v1/acceptances/${ACC_ID}`]: { acceptance: {} } });
      const ctx = makeCtx({ args: [ACC_ID] });
      await handleDeclineInterest(ctx);
      expect(calls()[0].body).toEqual({ status: "declined" });
    });

    it("handles API error", async () => {
      mockFailure();
      const ctx = makeCtx({ args: [ACC_ID] });
      await handleDeclineInterest(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("Failed to decline interest"),
        "error"
      );
    });
  });

  describe("handleMarkComplete", () => {
    it("requires an id", async () => {
      const ctx = makeCtx();
      await handleMarkComplete(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        "Usage: /mark-complete <contract-or-deal-id>",
        "error"
      );
    });

    it("completes a free-form deal via the acceptances endpoint", async () => {
      mockRoutes({
        "/api/v1/contracts/mine": [],
        "/api/v1/acceptances/mine": [
          { id: ACC_ID, status: "accepted", message: null, need: { id: NEED_ID, title: "Mow" } },
        ],
        [`/api/v1/acceptances/${ACC_ID}/complete`]: {
          acceptance: { status: "completed" },
          bothComplete: true,
        },
        "/api/v1/needs/mine": [],
        "/api/v1/profiles/me": { reviewsReceived: [] },
      });
      const ctx = makeCtx({ args: [ACC_ID] });
      await handleMarkComplete(ctx);
      const post = calls().find((c) => c.method === "POST");
      expect(post).toEqual({
        url: `/api/v1/acceptances/${ACC_ID}/complete`,
        method: "POST",
        body: undefined,
      });
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Deal Complete"), "success");
      expect(ctx.refreshGamification).toHaveBeenCalled();
    });

    it("says it is waiting on the other party for a one-sided completion", async () => {
      mockRoutes({
        "/api/v1/contracts/mine": [],
        "/api/v1/acceptances/mine": [
          { id: ACC_ID, status: "accepted", message: null, need: { id: NEED_ID, title: "Mow" } },
        ],
        [`/api/v1/acceptances/${ACC_ID}/complete`]: {
          acceptance: { status: "accepted" },
          bothComplete: false,
        },
      });
      const ctx = makeCtx({ args: [ACC_ID] });
      await handleMarkComplete(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        "✅ Marked complete — waiting on them. +50 XP",
        "success"
      );
      expect(ctx.refreshGamification).toHaveBeenCalled(); // first mark earns XP too
    });

    it("keeps contract ids on the contracts endpoint", async () => {
      mockRoutes({
        "/api/v1/contracts/mine": [
          { id: CON_ID, status: "active", partyAId: "profile-1", partyBId: "profile-2" },
        ],
        "/api/v1/acceptances/mine": [],
        [`/api/v1/contracts/${CON_ID}/complete`]: {
          contract: {
            id: CON_ID,
            status: "pending_completion",
            partyAId: "profile-1",
            partyASignedAt: "2026-01-01T00:00:00.000Z",
            partyBSignedAt: "2026-01-01T00:00:00.000Z",
            aMarkedComplete: true,
            bMarkedComplete: false,
          },
        },
      });
      const ctx = makeCtx({ args: [CON_ID] });
      await handleMarkComplete(ctx);
      const post = calls().find((c) => c.method === "POST");
      expect(post?.url).toBe(`/api/v1/contracts/${CON_ID}/complete`);
      expect(ctx.addSys).toHaveBeenCalledWith(
        "✅ Marked complete — waiting on them. +50 XP",
        "success"
      );
    });

    it("errors when the id matches nothing", async () => {
      mockRoutes({ "/api/v1/contracts/mine": [], "/api/v1/acceptances/mine": [] });
      const ctx = makeCtx({ args: [CON_ID] });
      await handleMarkComplete(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith("No contract or deal found with that ID.", "error");
    });

    it("handles API error", async () => {
      mockFailure();
      const ctx = makeCtx({ args: [CON_ID] });
      await handleMarkComplete(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("Failed to mark complete"),
        "error"
      );
    });
  });

  describe("handleRepost", () => {
    it("requires need id", async () => {
      const ctx = makeCtx();
      await handleRepost(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith("Usage: /repost <need-id>", "error");
    });

    it("reposts without promising feed placement", async () => {
      mockRoutes({ [`/api/v1/needs/${NEED_ID}/repost`]: {} });
      const ctx = makeCtx({ args: [NEED_ID] });
      await handleRepost(ctx);
      expect(calls()[0]).toEqual({
        url: `/api/v1/needs/${NEED_ID}/repost`,
        method: "POST",
        body: undefined,
      });
      expect(ctx.addSys).toHaveBeenCalledWith("✅ Need reposted!", "success");
      expect(ctx.addSys).not.toHaveBeenCalledWith(
        expect.stringContaining("top of the feed"),
        "success"
      );
    });

    it("handles API error", async () => {
      mockFailure();
      const ctx = makeCtx({ args: [NEED_ID] });
      await handleRepost(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Failed to repost"), "error");
    });
  });

  describe("handleNeedClose", () => {
    it("requires need id", async () => {
      const ctx = makeCtx();
      await handleNeedClose(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith("Usage: /need-close <need-id>", "error");
    });

    it("asks for typed confirmation before closing", async () => {
      const ctx = makeCtx({ args: [NEED_ID] });
      await handleNeedClose(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining(`/need-close ${NEED_ID} confirm`),
        "info"
      );
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it("archives the need once confirmed", async () => {
      mockRoutes({ [`/api/v1/needs/${NEED_ID}`]: { need: {} } });
      const ctx = makeCtx({ args: [NEED_ID, "confirm"] });
      await handleNeedClose(ctx);
      expect(calls()[0]).toEqual({
        url: `/api/v1/needs/${NEED_ID}`,
        method: "PATCH",
        body: { status: "archived" },
      });
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("archived"), "success");
    });

    it("handles API error", async () => {
      mockFailure();
      const ctx = makeCtx({ args: [NEED_ID, "confirm"] });
      await handleNeedClose(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("Failed to archive need"),
        "error"
      );
    });
  });

  describe("handleNeedDelete", () => {
    it("requires need id", async () => {
      const ctx = makeCtx();
      await handleNeedDelete(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith("Usage: /need-delete <need-id>", "error");
    });

    it("asks for typed confirmation before deleting", async () => {
      const ctx = makeCtx({ args: [NEED_ID] });
      await handleNeedDelete(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining(`/need-delete ${NEED_ID} confirm`),
        "info"
      );
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it("deletes the need once confirmed", async () => {
      mockRoutes({ [`/api/v1/needs/${NEED_ID}`]: { success: true } });
      const ctx = makeCtx({ args: [NEED_ID, "confirm"] });
      await handleNeedDelete(ctx);
      expect(calls()[0]).toEqual({
        url: `/api/v1/needs/${NEED_ID}`,
        method: "DELETE",
        body: undefined,
      });
      expect(ctx.addSys).toHaveBeenCalledWith(`✅ Need ${NEED_ID} deleted.`, "success");
    });

    it("handles API error", async () => {
      mockFailure();
      const ctx = makeCtx({ args: [NEED_ID, "confirm"] });
      await handleNeedDelete(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("Failed to delete need"),
        "error"
      );
    });
  });

  describe("handleContracts", () => {
    it("shows empty state", async () => {
      mockRoutes({ "/api/v1/contracts/mine": [] });
      const ctx = makeCtx();
      await handleContracts(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("No contracts yet"), "info");
    });

    it("lists contracts", async () => {
      mockRoutes({
        "/api/v1/contracts/mine": [
          {
            id: CON_ID,
            status: "active",
            need: { title: "Fix roof" },
            partyA: { fullName: "Alice" },
            partyB: { fullName: "Bob" },
          },
        ],
      });
      const ctx = makeCtx();
      await handleContracts(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Fix roof"), "info");
    });

    it("filters client-side because the route ignores query params", async () => {
      mockRoutes({
        "/api/v1/contracts/mine": [
          { id: CON_ID, status: "active", need: { title: "Active job" } },
          { id: ACC2_ID, status: "completed", need: { title: "Done job" } },
        ],
      });
      const ctx = makeCtx({ args: ["completed"] });
      await handleContracts(ctx);
      expect(calls()[0]).toEqual({
        url: "/api/v1/contracts/mine",
        method: "GET",
        body: undefined,
      });
      const out = vi.mocked(ctx.addSys).mock.calls[0][0] as string;
      expect(out).toContain("Done job");
      expect(out).not.toContain("Active job");
    });

    it("rejects unknown filters including pending", async () => {
      const ctx = makeCtx({ args: ["pending"] });
      await handleContracts(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        "Usage: /contracts [active|completed|cancelled]",
        "error"
      );
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it("handles API error", async () => {
      mockFailure();
      const ctx = makeCtx();
      await handleContracts(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("Couldn't load contracts"),
        "error"
      );
    });
  });

  describe("handleContract", () => {
    it("shows contextual help when no id", async () => {
      const ctx = makeCtx();
      await handleContract(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("Usage: /contract <id>"),
        "error"
      );
    });

    it("reopens last viewed contract when no id", async () => {
      const ctx = makeCtx({
        session: { ...makeCtx().session, lastViewed: { contractId: CON_ID } },
      });
      await handleContract(ctx);
      expect(ctx.router.push).toHaveBeenCalledWith(`/contracts/${CON_ID}`);
    });

    it("navigates to contract with valid uuid", async () => {
      const ctx = makeCtx({ args: [CON_ID] });
      await handleContract(ctx);
      expect(ctx.router.push).toHaveBeenCalledWith(`/contracts/${CON_ID}`);
    });
  });

  describe("handleSign", () => {
    it("requires contract id", async () => {
      const ctx = makeCtx();
      await handleSign(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith("Usage: /sign <contract-id> [signature]", "error");
    });

    it("rejects signature over 200 chars", async () => {
      const ctx = makeCtx({ args: [CON_ID, "x".repeat(201)] });
      await handleSign(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("2–200 characters"), "error");
    });

    it("signs and strips surrounding quotes from the signature", async () => {
      mockRoutes({
        [`/api/v1/contracts/${CON_ID}/sign`]: { contract: {} },
        [`/api/v1/contracts/${CON_ID}`]: {
          contract: {
            id: CON_ID,
            status: "active",
            partyAId: "profile-1",
            partyBId: "profile-2",
            partyASignedAt: "2026-01-01T00:00:00.000Z",
            partyBSignedAt: "2026-01-02T00:00:00.000Z",
            aMarkedComplete: false,
            bMarkedComplete: false,
          },
        },
      });
      const ctx = makeCtx({ args: [CON_ID, '"Test', 'User"'] });
      await handleSign(ctx);
      const post = calls().find((c) => c.method === "POST");
      expect(post).toEqual({
        url: `/api/v1/contracts/${CON_ID}/sign`,
        method: "POST",
        body: { signature: "Test User" },
      });
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Signed"), "success");
    });

    it("signs without a signature body when none is given", async () => {
      mockRoutes({
        [`/api/v1/contracts/${CON_ID}/sign`]: { contract: {} },
        [`/api/v1/contracts/${CON_ID}`]: {
          contract: {
            id: CON_ID,
            status: "pending_terms",
            partyAId: "profile-1",
            partyASignedAt: "2026-01-01T00:00:00.000Z",
            partyBSignedAt: null,
            aMarkedComplete: false,
            bMarkedComplete: false,
          },
        },
      });
      const ctx = makeCtx({ args: [CON_ID] });
      await handleSign(ctx);
      const post = calls().find((c) => c.method === "POST");
      expect(post?.body).toBeUndefined();
    });

    it("handles API error", async () => {
      mockFailure();
      const ctx = makeCtx({ args: [CON_ID] });
      await handleSign(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("Failed to sign contract"),
        "error"
      );
    });
  });

  describe("handleComplete", () => {
    it("requires an id", async () => {
      const ctx = makeCtx();
      await handleComplete(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith("Usage: /complete <contract-or-deal-id>", "error");
    });

    it("completes a contract and asks the client to resync gamification", async () => {
      mockRoutes({
        "/api/v1/contracts/mine": [
          { id: CON_ID, status: "active", partyAId: "profile-1", partyBId: "profile-2" },
        ],
        "/api/v1/acceptances/mine": [],
        [`/api/v1/contracts/${CON_ID}/complete`]: {
          contract: {
            id: CON_ID,
            status: "completed",
            partyAId: "profile-1",
            partyBId: "profile-2",
            partyASignedAt: "2026-01-01T00:00:00.000Z",
            partyBSignedAt: "2026-01-01T00:00:00.000Z",
            aMarkedComplete: true,
            bMarkedComplete: true,
          },
        },
      });
      const ctx = makeCtx({ args: [CON_ID] });
      await handleComplete(ctx);
      const post = calls().find((c) => c.method === "POST");
      expect(post?.url).toBe(`/api/v1/contracts/${CON_ID}/complete`);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Deal Complete"), "success");
      // XP math is server-side — the handler only triggers the mirror resync.
      expect(ctx.refreshGamification).toHaveBeenCalled();
      expect(ctx.setSession).not.toHaveBeenCalled();
    });

    it("resyncs gamification for a one-sided completion too", async () => {
      mockRoutes({
        "/api/v1/contracts/mine": [
          { id: CON_ID, status: "active", partyAId: "profile-1", partyBId: "profile-2" },
        ],
        "/api/v1/acceptances/mine": [],
        [`/api/v1/contracts/${CON_ID}/complete`]: {
          contract: {
            id: CON_ID,
            status: "pending_completion",
            partyAId: "profile-1",
            partyASignedAt: "2026-01-01T00:00:00.000Z",
            partyBSignedAt: "2026-01-01T00:00:00.000Z",
            aMarkedComplete: true,
            bMarkedComplete: false,
          },
        },
      });
      const ctx = makeCtx({ args: [CON_ID] });
      await handleComplete(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        "✅ Marked complete — waiting on them. +50 XP",
        "success"
      );
      expect(ctx.refreshGamification).toHaveBeenCalled(); // first mark earns XP too
    });

    it("completes a free-form deal via the acceptances endpoint", async () => {
      mockRoutes({
        "/api/v1/contracts/mine": [],
        "/api/v1/acceptances/mine": [
          { id: ACC_ID, status: "accepted", message: null, need: { id: NEED_ID, title: "Mow" } },
        ],
        [`/api/v1/acceptances/${ACC_ID}/complete`]: {
          acceptance: { status: "completed" },
          bothComplete: true,
        },
      });
      const ctx = makeCtx({ args: [ACC_ID] });
      await handleComplete(ctx);
      const post = calls().find((c) => c.method === "POST");
      expect(post?.url).toBe(`/api/v1/acceptances/${ACC_ID}/complete`);
      expect(ctx.refreshGamification).toHaveBeenCalled();
    });

    it("does not resync gamification when the completion is refused", async () => {
      mockRoutes({
        "/api/v1/contracts/mine": [
          { id: CON_ID, status: "completed", partyAId: "profile-1", partyBId: "profile-2" },
        ],
        "/api/v1/acceptances/mine": [],
        [`/api/v1/contracts/${CON_ID}/complete`]: {
          status: 400,
          body: { error: "Contract is not active" },
        },
      });
      const ctx = makeCtx({ args: [CON_ID] });
      await handleComplete(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith("Contract is not active", "error");
      expect(ctx.refreshGamification).not.toHaveBeenCalled();
    });

    it("handles API error", async () => {
      mockFailure();
      const ctx = makeCtx({ args: [CON_ID] });
      await handleComplete(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("Failed to complete contract"),
        "error"
      );
    });
  });

  describe("handleCancel", () => {
    it("requires contract id", async () => {
      const ctx = makeCtx();
      await handleCancel(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith("Usage: /cancel <contract-id> [reason]", "error");
    });

    it("rejects reason over 500 chars", async () => {
      const ctx = makeCtx({ args: [CON_ID, "x".repeat(501)] });
      await handleCancel(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("under 500 characters"),
        "error"
      );
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it("cancels with the cancelReason payload", async () => {
      mockRoutes({ [`/api/v1/contracts/${CON_ID}/cancel`]: { contract: {} } });
      const ctx = makeCtx({ args: [CON_ID, "changed my mind"] });
      await handleCancel(ctx);
      expect(calls()[0]).toEqual({
        url: `/api/v1/contracts/${CON_ID}/cancel`,
        method: "POST",
        body: { cancelReason: "changed my mind" },
      });
      expect(ctx.addSys).toHaveBeenCalledWith("✅ Contract cancelled.", "success");
    });

    it("handles API error", async () => {
      mockFailure();
      const ctx = makeCtx({ args: [CON_ID] });
      await handleCancel(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("Failed to cancel contract"),
        "error"
      );
    });
  });

  describe("handleRequestCancel", () => {
    it("requires contract id", async () => {
      const ctx = makeCtx();
      await handleRequestCancel(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        "Usage: /request-cancel <contract-id> [reason]",
        "error"
      );
    });

    it("rejects reason over 500 chars", async () => {
      const ctx = makeCtx({ args: [CON_ID, "x".repeat(501)] });
      await handleRequestCancel(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("under 500 characters"),
        "error"
      );
    });

    it("requests cancel with the reason payload", async () => {
      mockRoutes({ [`/api/v1/contracts/${CON_ID}/request-cancel`]: { contract: {} } });
      const ctx = makeCtx({ args: [CON_ID] });
      await handleRequestCancel(ctx);
      expect(calls()[0]).toEqual({
        url: `/api/v1/contracts/${CON_ID}/request-cancel`,
        method: "POST",
        body: { reason: "Cancel request via Relay" },
      });
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("Cancellation requested"),
        "success"
      );
    });

    it("handles API error", async () => {
      mockFailure();
      const ctx = makeCtx({ args: [CON_ID] });
      await handleRequestCancel(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("Failed to request cancel"),
        "error"
      );
    });
  });

  describe("handleRespondCancel", () => {
    it("requires contract id and action", async () => {
      const ctx = makeCtx();
      await handleRespondCancel(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        "Usage: /respond-cancel <contract-id> agree|decline",
        "error"
      );
    });

    it("rejects invalid action", async () => {
      const ctx = makeCtx({ args: [CON_ID, "maybe"] });
      await handleRespondCancel(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        "Usage: /respond-cancel <contract-id> agree|decline",
        "error"
      );
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it("approves with { agree: true }", async () => {
      mockRoutes({ [`/api/v1/contracts/${CON_ID}/respond-cancel`]: { contract: {} } });
      const ctx = makeCtx({ args: [CON_ID, "approve"] });
      await handleRespondCancel(ctx);
      expect(calls()[0]).toEqual({
        url: `/api/v1/contracts/${CON_ID}/respond-cancel`,
        method: "POST",
        body: { agree: true },
      });
      expect(ctx.addSys).toHaveBeenCalledWith("✅ Cancellation approved.", "success");
    });

    it("rejects with { agree: false }", async () => {
      mockRoutes({ [`/api/v1/contracts/${CON_ID}/respond-cancel`]: { contract: {} } });
      const ctx = makeCtx({ args: [CON_ID, "reject"] });
      await handleRespondCancel(ctx);
      expect(calls()[0].body).toEqual({ agree: false });
      expect(ctx.addSys).toHaveBeenCalledWith("✅ Cancellation rejected.", "success");
    });

    it("maps the agree|decline synonyms", async () => {
      mockRoutes({ [`/api/v1/contracts/${CON_ID}/respond-cancel`]: { contract: {} } });
      const approveCtx = makeCtx({ args: [CON_ID, "agree"] });
      await handleRespondCancel(approveCtx);
      expect(calls()[0].body).toEqual({ agree: true });

      vi.mocked(global.fetch).mockClear();
      const declineCtx = makeCtx({ args: [CON_ID, "decline"] });
      await handleRespondCancel(declineCtx);
      expect(calls()[0].body).toEqual({ agree: false });
    });

    it("handles API error", async () => {
      mockFailure();
      const ctx = makeCtx({ args: [CON_ID, "approve"] });
      await handleRespondCancel(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("Failed to respond"),
        "error"
      );
    });
  });

  describe("handleRemind", () => {
    it("requires contract id", async () => {
      const ctx = makeCtx();
      await handleRemind(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith("Usage: /remind <contract-id>", "error");
    });

    it("sends reminder successfully", async () => {
      mockRoutes({ [`/api/v1/contracts/${CON_ID}/remind-sign`]: {} });
      const ctx = makeCtx({ args: [CON_ID] });
      await handleRemind(ctx);
      expect(calls()[0]).toEqual({
        url: `/api/v1/contracts/${CON_ID}/remind-sign`,
        method: "POST",
        body: undefined,
      });
      expect(ctx.addSys).toHaveBeenCalledWith("✅ Reminder sent.", "success");
    });

    it("handles API error", async () => {
      mockFailure();
      const ctx = makeCtx({ args: [CON_ID] });
      await handleRemind(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("Failed to send reminder"),
        "error"
      );
    });
  });

  describe("handleTerms", () => {
    it("shows usage when no args", async () => {
      const ctx = makeCtx();
      await handleTerms(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Usage: /terms"), "error");
    });

    it("submits terms", async () => {
      mockRoutes({ [`/api/v1/contracts/${CON_ID}`]: { contract: {} } });
      const ctx = makeCtx({ args: ["submit", CON_ID] });
      await handleTerms(ctx);
      expect(calls()[0]).toEqual({
        url: `/api/v1/contracts/${CON_ID}`,
        method: "PATCH",
        body: { submitTerms: true },
      });
      expect(ctx.addSys).toHaveBeenCalledWith("✅ Terms submitted.", "success");
    });

    it("shows submit usage when id missing", async () => {
      const ctx = makeCtx({ args: ["submit"] });
      await handleTerms(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith("Usage: /terms submit <contract-id>", "error");
    });

    it("agrees to terms with the updatedAt race-check field", async () => {
      mockRoutes({
        [`/api/v1/contracts/${CON_ID}`]: {
          contract: { id: CON_ID, updatedAt: "2026-01-01T00:00:00.000Z" },
        },
      });
      const ctx = makeCtx({ args: ["agree", CON_ID] });
      await handleTerms(ctx);
      const patch = calls().find((c) => c.method === "PATCH");
      expect(patch).toEqual({
        url: `/api/v1/contracts/${CON_ID}`,
        method: "PATCH",
        body: { agree: true, updatedAt: "2026-01-01T00:00:00.000Z" },
      });
      expect(ctx.addSys).toHaveBeenCalledWith("✅ Terms agreed.", "success");
    });

    it("shows agree usage when id missing", async () => {
      const ctx = makeCtx({ args: ["agree"] });
      await handleTerms(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith("Usage: /terms agree <contract-id>", "error");
    });

    it("proposes terms into the caller's own party field (party A)", async () => {
      mockRoutes({
        [`/api/v1/contracts/${CON_ID}`]: {
          contract: { id: CON_ID, partyAId: "profile-1", updatedAt: "2026-01-01T00:00:00.000Z" },
        },
      });
      const ctx = makeCtx({ args: [CON_ID, "Payment", "on", "delivery"] });
      await handleTerms(ctx);
      const patch = calls().find((c) => c.method === "PATCH");
      expect(patch).toEqual({
        url: `/api/v1/contracts/${CON_ID}`,
        method: "PATCH",
        body: { partyATerms: "Payment on delivery" },
      });
      expect(ctx.addSys).toHaveBeenCalledWith("✅ Terms proposed.", "success");
    });

    it("proposes terms into the caller's own party field (party B)", async () => {
      mockRoutes({
        [`/api/v1/contracts/${CON_ID}`]: {
          contract: { id: CON_ID, partyAId: "profile-2", updatedAt: "2026-01-01T00:00:00.000Z" },
        },
      });
      const ctx = makeCtx({ args: [CON_ID, "My terms"] });
      await handleTerms(ctx);
      const patch = calls().find((c) => c.method === "PATCH");
      expect(patch?.body).toEqual({ partyBTerms: "My terms" });
    });

    it("shows propose usage when text missing", async () => {
      const ctx = makeCtx({ args: [CON_ID] });
      await handleTerms(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Usage: /terms"), "error");
    });

    it("rejects terms over 5000 chars", async () => {
      const ctx = makeCtx({ args: [CON_ID, "x".repeat(5001)] });
      await handleTerms(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("under 5000 characters"),
        "error"
      );
    });

    it("handles API error", async () => {
      mockFailure();
      const ctx = makeCtx({ args: [CON_ID, "some terms"] });
      await handleTerms(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("Failed to propose terms"),
        "error"
      );
    });
  });

  describe("handleEscalate", () => {
    it("requires contract id", async () => {
      const ctx = makeCtx();
      await handleEscalate(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith("Usage: /escalate <contract-id>", "error");
    });

    it("escalates successfully", async () => {
      mockRoutes({ [`/api/v1/contracts/${CON_ID}/escalate-cancel`]: {} });
      const ctx = makeCtx({ args: [CON_ID] });
      await handleEscalate(ctx);
      expect(calls()[0]).toEqual({
        url: `/api/v1/contracts/${CON_ID}/escalate-cancel`,
        method: "POST",
        body: undefined,
      });
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("escalated to dispute resolution"),
        "success"
      );
    });

    it("handles API error", async () => {
      mockFailure();
      const ctx = makeCtx({ args: [CON_ID] });
      await handleEscalate(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("Failed to escalate"),
        "error"
      );
    });
  });

  describe("handleReviews", () => {
    it("shows reputation", async () => {
      const ctx = makeCtx({
        myProfile: {
          id: "profile-1",
          ratingAvg: 4.5,
          ratingCount: 10,
          jobsCompleted: 5,
        } as unknown as MyProfile,
      });
      await handleReviews(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Reputation"), "info");
    });
  });

  describe("handleReview", () => {
    it("starts wizard when no completed deals exist", async () => {
      mockRoutes({ "/api/v1/contracts/mine": [], "/api/v1/acceptances/mine": [] });
      const ctx = makeCtx();
      await handleReview(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("No completed deals"),
        "info"
      );
    });

    it("offers only completed deals in the wizard", async () => {
      mockRoutes({
        "/api/v1/contracts/mine": [
          { id: CON_ID, status: "completed", need: { title: "Fix roof" } },
          { id: ACC2_ID, status: "active", need: { title: "Active job" } },
        ],
        "/api/v1/acceptances/mine": [
          { id: ACC_ID, status: "accepted", message: null, need: { id: NEED_ID, title: "Mow" } },
          {
            id: ACC2_ID,
            status: "completed",
            message: null,
            need: { id: NEED_ID, title: "Paint" },
          },
        ],
      });
      const ctx = makeCtx();
      await handleReview(ctx);
      const wizard = vi.mocked(ctx.setWizard).mock.calls[0][0];
      const choices = (wizard?.data as { _dealChoices: { value: string; label: string }[] })
        ._dealChoices;
      const labels = choices.map((c) => c.label).join("\n");
      expect(labels).toContain("Fix roof");
      expect(labels).toContain("Paint");
      expect(labels).not.toContain("Mow");
      expect(labels).not.toContain("Active job");
    });

    it("submits a contract review with the receiver derived from the caller's party", async () => {
      mockRoutes({
        "/api/v1/contracts/mine": [
          {
            id: CON_ID,
            status: "completed",
            partyAId: "profile-1",
            partyBId: "profile-2",
            need: { title: "Fix roof" },
          },
        ],
        "/api/v1/acceptances/mine": [],
        "/api/v1/reviews": { review: {} },
      });
      const ctx = makeCtx({ args: [CON_ID, "9", "Great work"] });
      await handleReview(ctx);
      const post = calls().find((c) => c.method === "POST");
      expect(post).toEqual({
        url: "/api/v1/reviews",
        method: "POST",
        body: { contractId: CON_ID, receiverId: "profile-2", rating: 9, comment: "Great work" },
      });
      expect(ctx.addSys).toHaveBeenCalledWith("✅ Review submitted! +10 XP", "success");
      expect(ctx.refreshGamification).toHaveBeenCalled();
      expect(ctx.setSession).not.toHaveBeenCalled();
    });

    it("reviews a free-form deal as the fulfiller, receiver is the poster", async () => {
      mockRoutes({
        "/api/v1/contracts/mine": [],
        "/api/v1/acceptances/mine": [
          {
            id: ACC_ID,
            status: "completed",
            message: null,
            userId: "profile-1",
            need: { id: NEED_ID, title: "Mow lawn", posterId: "profile-2" },
          },
        ],
        "/api/v1/reviews": { review: {} },
      });
      const ctx = makeCtx({ args: [ACC_ID, "8", "Good"] });
      await handleReview(ctx);
      const post = calls().find((c) => c.method === "POST");
      expect(post?.body).toEqual({
        acceptanceId: ACC_ID,
        receiverId: "profile-2",
        rating: 8,
        comment: "Good",
      });
      expect(ctx.addSys).toHaveBeenCalledWith("✅ Review submitted! +10 XP", "success");
      expect(ctx.refreshGamification).toHaveBeenCalled();
    });

    it("reviews a poster-side deal, receiver is the fulfiller", async () => {
      mockRoutes({
        "/api/v1/contracts/mine": [],
        "/api/v1/acceptances/mine": [
          {
            id: ACC_ID,
            status: "completed",
            message: null,
            userId: "profile-9",
            asPoster: true,
            need: { id: NEED_ID, title: "Mow lawn", posterId: "profile-1" },
          },
        ],
        "/api/v1/reviews": { review: {} },
      });
      const ctx = makeCtx({ args: [ACC_ID, "7"] });
      await handleReview(ctx);
      const post = calls().find((c) => c.method === "POST");
      expect(post?.body).toEqual({
        acceptanceId: ACC_ID,
        receiverId: "profile-9",
        rating: 7,
        comment: "",
      });
    });

    it("falls back to fetching the need when the row has no posterId", async () => {
      mockRoutes({
        "/api/v1/contracts/mine": [],
        "/api/v1/acceptances/mine": [
          { id: ACC_ID, status: "completed", message: null, need: { id: NEED_ID, title: "Mow" } },
        ],
        [`/api/v1/needs/${NEED_ID}`]: { need: { id: NEED_ID, posterId: "profile-2" } },
        "/api/v1/reviews": { review: {} },
      });
      const ctx = makeCtx({ args: [ACC_ID, "8", "Good"] });
      await handleReview(ctx);
      const post = calls().find((c) => c.method === "POST");
      expect(post?.body).toEqual({
        acceptanceId: ACC_ID,
        receiverId: "profile-2",
        rating: 8,
        comment: "Good",
      });
    });

    it("errors for invalid rating", async () => {
      const ctx = makeCtx({ args: [CON_ID, "15"] });
      await handleReview(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("rating 1-10"), "error");
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it("errors when no matching contract or acceptance", async () => {
      mockRoutes({ "/api/v1/contracts/mine": [], "/api/v1/acceptances/mine": [] });
      const ctx = makeCtx({ args: [CON_ID, "5"] });
      await handleReview(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("No completed contract"),
        "error"
      );
    });

    it("handles API error", async () => {
      mockFailure();
      const ctx = makeCtx({ args: [CON_ID, "5"] });
      await handleReview(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("Failed to submit review"),
        "error"
      );
    });
  });

  describe("handleNeedEdit", () => {
    it("requires need id", async () => {
      const ctx = makeCtx();
      await handleNeedEdit(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith("Usage: /need-edit <need-id>", "error");
    });

    it("loads need and starts wizard", async () => {
      mockRoutes({
        [`/api/v1/needs/${NEED_ID}`]: {
          need: {
            id: NEED_ID,
            title: "Fix roof",
            description: "Leaky roof",
            offerType: "service",
            offerDescription: "$100",
            offerValue: 100,
            locationName: "Woy Woy",
          },
        },
      });
      const ctx = makeCtx({ args: [NEED_ID] });
      await handleNeedEdit(ctx);
      expect(ctx.setWizard).toHaveBeenCalled();
    });

    it("handles API error", async () => {
      mockFailure();
      const ctx = makeCtx({ args: [NEED_ID] });
      await handleNeedEdit(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(
        expect.stringContaining("Failed to load need"),
        "error"
      );
    });
  });

  describe("handlePost", () => {
    it("starts post wizard when the mobile is verified", async () => {
      const ctx = makeCtx();
      await handlePost(ctx);
      expect(ctx.setWizard).toHaveBeenCalled();
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Need Creator"), "info");
    });

    it("stops with guidance when the mobile is not verified", async () => {
      const ctx = makeCtx({
        myProfile: {
          id: "profile-1",
          fullName: "Test User",
          mobileVerified: false,
        } as unknown as MyProfile,
      });
      await handlePost(ctx);
      expect(ctx.setWizard).not.toHaveBeenCalled();
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("verified mobile"), "error");
    });
  });
});
