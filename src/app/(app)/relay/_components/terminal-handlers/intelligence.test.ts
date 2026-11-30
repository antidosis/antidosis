import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";

import { describe, expect, it, vi, beforeEach } from "vitest";

import {
  handleAsk,
  handleStatus,
  handleTutorial,
  handleTheme,
  handleVoice,
  handleSettings,
} from "./intelligence";
import type { HandlerContext } from "./types";
import type { MyProfile } from "./types";
import type { ActiveContext } from "../terminal-types";

function makeCtx(overrides: Partial<HandlerContext> = {}): HandlerContext {
  return {
    args: [],
    router: { push: vi.fn() } as unknown as AppRouterInstance,
    myProfile: { id: "user-1", fullName: "Test" } as unknown as MyProfile,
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
      xp: 150,
      badges: ["🌱 Seedling"],
      streakDays: 3,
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

describe("intelligence handlers", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    global.fetch = vi.fn();
  });

  describe("handleAsk", () => {
    beforeEach(() => {
      vi.restoreAllMocks();
      global.fetch = vi.fn();
    });

    it("requires question", async () => {
      const ctx = makeCtx();
      await handleAsk(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith("Usage: /ask <question>", "error");
    });

    it("fetches context and responds", async () => {
      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: async () => ({
          contracts: [],
          needs: [],
          acceptances: [],
          notifications: [],
          reviews: [],
        }),
      } as Response);
      const ctx = makeCtx({ args: ["how do I post a need?"] });
      await handleAsk(ctx);
      expect(global.fetch).toHaveBeenCalledTimes(4);
      const urls = vi.mocked(global.fetch).mock.calls.map((c) => String(c[0]));
      expect(urls.some((u) => u.includes("/api/v1/reviews"))).toBe(false);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Agent"), "info");
    });

    it("handles API errors gracefully", async () => {
      vi.mocked(global.fetch).mockRejectedValue(new Error(""));
      const ctx = makeCtx({ args: ["how?"] });
      await handleAsk(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Agent failed"), "error");
    });

    it("routes explicit commands through intent parser", async () => {
      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: async () => ({
          contracts: [],
          needs: [],
          acceptances: [],
          notifications: [],
          reviews: [],
        }),
      } as Response);
      const ctx = makeCtx({ args: ["/help"] });
      await handleAsk(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Agent"), "info");
      const call = vi.mocked(ctx.addSys).mock.calls[0][0] as string;
      expect(call).toContain("here to help");
    });

    it("routes 'what should I do?' to pending actions", async () => {
      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: async () => ({
          contracts: [
            {
              id: "c1",
              status: "pending_terms",
              partyAId: "user-1",
              partyASignedAt: null,
              partyBSignedAt: "2026-05-01T00:00:00.000Z",
              need: { title: "Garden" },
            },
          ],
          needs: [],
          acceptances: [],
          notifications: [{ read: false }],
          reviews: [],
        }),
      } as Response);
      const ctx = makeCtx({ args: ["what should i do?"] });
      await handleAsk(ctx);
      const call = vi.mocked(ctx.addSys).mock.calls[0][0] as string;
      expect(call).toContain("Here's what needs your attention");
      expect(call).toContain("Garden");
      expect(call).toContain("unread notification");
    });

    it("does not flag contracts I already signed as awaiting my signature", async () => {
      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: async () => ({
          contracts: [
            {
              id: "c1",
              status: "pending_terms",
              partyAId: "user-1",
              partyASignedAt: "2026-05-01T00:00:00.000Z",
              partyBSignedAt: null,
              need: { title: "Garden" },
            },
          ],
          needs: [],
          acceptances: [],
          notifications: [],
          reviews: [],
        }),
      } as Response);
      const ctx = makeCtx({ args: ["what should i do?"] });
      await handleAsk(ctx);
      const call = vi.mocked(ctx.addSys).mock.calls[0][0] as string;
      expect(call).not.toContain("waiting for your signature");
    });

    it("treats me as party B via my profile id, not my auth id", async () => {
      // Contracts key on Profile ids — ctx.user.id must never be compared
      // against partyAId/partyBId.
      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: async () => ({
          contracts: [
            {
              id: "c1",
              status: "pending_terms",
              partyAId: "someone-else",
              partyBId: "profile-1",
              partyASignedAt: "2026-05-01T00:00:00.000Z",
              partyBSignedAt: null,
              need: { title: "Fence" },
            },
          ],
          needs: [],
          acceptances: [],
          notifications: [],
          reviews: [],
        }),
      } as Response);
      const ctx = makeCtx({
        args: ["what should i do?"],
        myProfile: { id: "profile-1", fullName: "Test" } as unknown as MyProfile,
      });
      await handleAsk(ctx);
      const call = vi.mocked(ctx.addSys).mock.calls[0][0] as string;
      expect(call).toContain("waiting for your signature");
      expect(call).toContain("Fence");
    });

    it("shows pending reviews when contracts are completed", async () => {
      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: async () => ({
          contracts: [
            { id: "c1", status: "completed", partyAId: "user-1", need: { title: "Garden" } },
          ],
          needs: [],
          acceptances: [],
          notifications: [],
          reviews: [],
        }),
      } as Response);
      const ctx = makeCtx({ args: ["what should i do?"] });
      await handleAsk(ctx);
      const call = vi.mocked(ctx.addSys).mock.calls[0][0] as string;
      expect(call).toContain("review pending");
      expect(call).toContain("Garden");
    });

    it("shows 'all caught up' when no pending actions", async () => {
      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: async () => ({
          contracts: [],
          needs: [],
          acceptances: [],
          notifications: [],
          reviews: [],
        }),
      } as Response);
      const ctx = makeCtx({ args: ["what should i do?"] });
      await handleAsk(ctx);
      const call = vi.mocked(ctx.addSys).mock.calls[0][0] as string;
      expect(call).toContain("all caught up");
    });

    it("routes 'sign contract' intent with contextual data", async () => {
      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: async () => ({
          contracts: [
            {
              id: "c1",
              status: "pending_terms",
              partyAId: "user-1",
              partyASignedAt: null,
              partyBSignedAt: "2026-05-01T00:00:00.000Z",
              need: { title: "Garden" },
            },
          ],
          needs: [],
          acceptances: [],
          notifications: [],
          reviews: [],
        }),
      } as Response);
      const ctx = makeCtx({ args: ["/sign my contract"] });
      await handleAsk(ctx);
      const call = vi.mocked(ctx.addSys).mock.calls[0][0] as string;
      expect(call).toContain("Signing a Contract");
      expect(call).toContain("Garden");
    });
  });

  describe("handleStatus", () => {
    it("shows status for level 1", async () => {
      const ctx = makeCtx({ session: { ...makeCtx().session, xp: 50 } });
      await handleStatus(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Level 1"), "info");
    });

    it("shows status for higher level", async () => {
      const ctx = makeCtx({ session: { ...makeCtx().session, xp: 350 } });
      await handleStatus(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Level 3"), "info");
    });

    it("shows badges when present", async () => {
      const ctx = makeCtx({
        session: {
          ...makeCtx().session,
          xp: 150,
          badges: ["🌱 Seedling", "🤝 Dealmaker"],
        },
      });
      await handleStatus(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("🌱 Seedling"), "info");
    });

    it("shows encouragement when no badges", async () => {
      const ctx = makeCtx({
        session: { ...makeCtx().session, xp: 50, badges: [] },
      });
      await handleStatus(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("None yet"), "info");
    });
  });

  describe("handleTutorial", () => {
    it("starts tutorial wizard", async () => {
      const ctx = makeCtx();
      await handleTutorial(ctx);
      expect(ctx.setWizard).toHaveBeenCalled();
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Welcome"), "info");
    });
  });

  describe("handleTheme", () => {
    it("shows usage for invalid theme", async () => {
      const ctx = makeCtx({ args: ["invalid"] });
      await handleTheme(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Usage: /theme"), "error");
    });

    it("shows usage when no theme", async () => {
      const ctx = makeCtx();
      await handleTheme(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Usage: /theme"), "error");
    });

    it("changes theme successfully", async () => {
      const ctx = makeCtx({ args: ["cyberpunk"] });
      await handleTheme(ctx);
      expect(ctx.setSession).toHaveBeenCalledWith(
        expect.objectContaining({
          settings: expect.objectContaining({ theme: "cyberpunk" }),
        })
      );
      expect(ctx.addSys).toHaveBeenCalledWith('✅ Theme changed to "cyberpunk".', "success");
    });

    it("accepts matrix theme", async () => {
      const ctx = makeCtx({ args: ["matrix"] });
      await handleTheme(ctx);
      expect(ctx.setSession).toHaveBeenCalledWith(
        expect.objectContaining({
          settings: expect.objectContaining({ theme: "matrix" }),
        })
      );
    });

    it("accepts ocean theme", async () => {
      const ctx = makeCtx({ args: ["ocean"] });
      await handleTheme(ctx);
      expect(ctx.setSession).toHaveBeenCalledWith(
        expect.objectContaining({
          settings: expect.objectContaining({ theme: "ocean" }),
        })
      );
    });

    it("accepts minimal theme", async () => {
      const ctx = makeCtx({ args: ["minimal"] });
      await handleTheme(ctx);
      expect(ctx.setSession).toHaveBeenCalledWith(
        expect.objectContaining({
          settings: expect.objectContaining({ theme: "minimal" }),
        })
      );
    });
  });

  describe("handleSettings", () => {
    it("shows current settings", async () => {
      const ctx = makeCtx();
      await handleSettings(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Settings"), "info");
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("default"), "info");
    });

    it("shows compact mode on", async () => {
      const ctx = makeCtx({
        session: {
          ...makeCtx().session,
          settings: { ...makeCtx().session.settings, compactMode: true },
        },
      });
      await handleSettings(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("On"), "info");
    });

    it("shows voice enabled", async () => {
      const ctx = makeCtx({
        session: {
          ...makeCtx().session,
          settings: { ...makeCtx().session.settings, voiceEnabled: true },
        },
      });
      await handleSettings(ctx);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("On"), "info");
    });
  });

  describe("handleVoice", () => {
    it("toggles voice on", async () => {
      const ctx = makeCtx({
        session: {
          ...makeCtx().session,
          settings: { ...makeCtx().session.settings, voiceEnabled: false },
        },
      });
      await handleVoice(ctx);
      expect(ctx.setSession).toHaveBeenCalledWith(
        expect.objectContaining({
          settings: expect.objectContaining({ voiceEnabled: true }),
        })
      );
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("enabled"), "success");
    });

    it("toggles voice off", async () => {
      const ctx = makeCtx({
        session: {
          ...makeCtx().session,
          settings: { ...makeCtx().session.settings, voiceEnabled: true },
        },
      });
      await handleVoice(ctx);
      expect(ctx.setSession).toHaveBeenCalledWith(
        expect.objectContaining({
          settings: expect.objectContaining({ voiceEnabled: false }),
        })
      );
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("disabled"), "success");
    });
  });
});
