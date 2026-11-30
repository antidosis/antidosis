import { describe, expect, it, vi, beforeEach } from "vitest";

import {
  loadSession,
  saveSession,
  getLevel,
  syncGamification,
  resolveAlias,
  resolveMacro,
  type TerminalSession,
} from "./terminal-session";

const SESSION_KEY = "antidosis_terminal_session_v2";

function makeSession(overrides: Partial<TerminalSession> = {}): TerminalSession {
  const today = new Date().toISOString().split("T")[0];
  return {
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
    lastActiveDate: today,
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
    ...overrides,
  };
}

describe("terminal-session", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", {
      getItem: vi.fn(),
      setItem: vi.fn(),
      removeItem: vi.fn(),
      clear: vi.fn(),
    });
  });

  describe("loadSession", () => {
    it("returns default session when no stored data", () => {
      vi.mocked(localStorage.getItem).mockReturnValue(null);
      const session = loadSession("user-1");
      expect(session.version).toBe(2);
      expect(session.userId).toBe("user-1");
      expect(session.cwd).toBe("/");
    });

    it("parses stored session", () => {
      const stored = makeSession({ xp: 100, cwd: "/home" });
      vi.mocked(localStorage.getItem).mockReturnValue(JSON.stringify(stored));
      const session = loadSession("user-1");
      expect(session.xp).toBe(100);
      expect(session.cwd).toBe("/home");
    });

    it("returns default when version mismatch", () => {
      const stored = { version: 1, userId: "user-1", cwd: "/old" };
      vi.mocked(localStorage.getItem).mockReturnValue(JSON.stringify(stored));
      const session = loadSession("user-1");
      expect(session.cwd).toBe("/");
    });

    it("returns default when JSON parse fails", () => {
      vi.mocked(localStorage.getItem).mockReturnValue("not json");
      const session = loadSession("user-1");
      expect(session.cwd).toBe("/");
    });

    it("merges missing fields with defaults", () => {
      const stored = { version: 2, userId: "user-1", xp: 50 };
      vi.mocked(localStorage.getItem).mockReturnValue(JSON.stringify(stored));
      const session = loadSession("user-1");
      expect(session.xp).toBe(50);
      expect(session.cwd).toBe("/");
      expect(session.settings.theme).toBe("default");
    });

    it("uses correct storage key", () => {
      vi.mocked(localStorage.getItem).mockReturnValue(null);
      loadSession("user-1");
      expect(localStorage.getItem).toHaveBeenCalledWith(`${SESSION_KEY}_user-1`);
    });

    it("never moves the streak mirror on load — the streak is server-owned", () => {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const stored = makeSession({
        xp: 100,
        streakDays: 2,
        lastActiveDate: yesterday.toISOString().split("T")[0],
      });
      vi.mocked(localStorage.getItem).mockReturnValue(JSON.stringify(stored));
      const session = loadSession("user-1");
      // XP and streak are server-owned — loading a new day changes neither;
      // syncGamification overwrites the mirror from profiles/me.
      expect(session.xp).toBe(100);
      expect(session.streakDays).toBe(2);
    });
  });

  describe("saveSession", () => {
    it("saves session to localStorage", () => {
      const session = makeSession({ xp: 200 });
      saveSession(session);
      expect(localStorage.setItem).toHaveBeenCalledWith(
        `${SESSION_KEY}_user-1`,
        expect.stringContaining("200")
      );
    });

    it("handles storage errors gracefully", () => {
      vi.mocked(localStorage.setItem).mockImplementation(() => {
        throw new Error("quota exceeded");
      });
      const session = makeSession();
      expect(() => saveSession(session)).not.toThrow();
    });
  });

  describe("syncGamification", () => {
    it("overwrites the mirror with the server's xp and badges", () => {
      const session = makeSession({ xp: 10, badges: ["🌱 Seedling"] });
      const { session: synced } = syncGamification(session, {
        xp: 150,
        badges: ["🌱 Seedling", "🛡️ Verified"],
        streakDays: 3,
      });
      expect(synced.xp).toBe(150);
      expect(synced.badges).toEqual(["🌱 Seedling", "🛡️ Verified"]);
    });

    it("mirrors the server's account-wide streak", () => {
      const session = makeSession({ streakDays: 1 });
      const { session: synced } = syncGamification(session, {
        xp: 0,
        badges: [],
        streakDays: 12,
      });
      expect(synced.streakDays).toBe(12);
    });

    it("keeps the mirrored streak when the server omits streakDays", () => {
      const session = makeSession({ streakDays: 6 });
      const { session: synced } = syncGamification(session, { xp: 0, badges: [] });
      expect(synced.streakDays).toBe(6);
    });

    it("reports only badges that are new to the session", () => {
      const session = makeSession({ badges: ["🌱 Seedling"] });
      const { newBadges } = syncGamification(session, {
        xp: 100,
        badges: ["🌱 Seedling", "🤝 Dealmaker", "🏅 Trusted"],
      });
      expect(newBadges).toEqual(["🤝 Dealmaker", "🏅 Trusted"]);
    });

    it("reports no new badges when the server agrees with the mirror", () => {
      const session = makeSession({ xp: 100, badges: ["🌱 Seedling"] });
      const { newBadges, session: synced } = syncGamification(session, {
        xp: 100,
        badges: ["🌱 Seedling"],
      });
      expect(newBadges).toEqual([]);
      expect(synced.xp).toBe(100);
    });

    it("drops badges the server no longer returns (server is the truth)", () => {
      const session = makeSession({ badges: ["🌱 Seedling", "🔥 Streak Starter"] });
      const { session: synced, newBadges } = syncGamification(session, {
        xp: 50,
        badges: ["🌱 Seedling"],
      });
      expect(synced.badges).toEqual(["🌱 Seedling"]);
      expect(newBadges).toEqual([]);
    });

    it("celebrates a streak badge the server newly emits", () => {
      const session = makeSession({ streakDays: 6, badges: ["🌱 Seedling"] });
      const { session: synced, newBadges } = syncGamification(session, {
        xp: 50,
        badges: ["🌱 Seedling", "🔥 Streak Starter"],
        streakDays: 7,
      });
      expect(synced.streakDays).toBe(7);
      expect(newBadges).toEqual(["🔥 Streak Starter"]);
    });

    it("does not mutate the input session", () => {
      const session = makeSession({ xp: 10, badges: [] });
      syncGamification(session, { xp: 99, badges: ["🛡️ Verified"], streakDays: 4 });
      expect(session.xp).toBe(10);
      expect(session.badges).toEqual([]);
    });
  });

  describe("getLevel", () => {
    it("returns level 1 for 0 XP", () => {
      const result = getLevel(0);
      expect(result.level).toBe(1);
      expect(result.title).toBe("Newcomer");
    });

    it("returns level 1 for 50 XP", () => {
      const result = getLevel(50);
      expect(result.level).toBe(1);
    });

    it("returns level 2 for 100 XP", () => {
      const result = getLevel(100);
      expect(result.level).toBe(2);
      expect(result.title).toBe("Seedling");
    });

    it("returns level 3 for 300 XP", () => {
      const result = getLevel(300);
      expect(result.level).toBe(3);
      expect(result.title).toBe("Trader");
    });

    it("returns level 20 for max XP", () => {
      const result = getLevel(20000);
      expect(result.level).toBe(20);
      expect(result.title).toBe("Omnipotent");
    });

    it("returns max level for XP above max threshold", () => {
      const result = getLevel(999999);
      expect(result.level).toBe(20);
      expect(result.title).toBe("Omnipotent");
    });

    it("has increasing thresholds", () => {
      const thresholds = [0, 100, 300, 600, 1000];
      thresholds.forEach((xp, i) => {
        expect(getLevel(xp).level).toBe(i + 1);
      });
    });
  });

  describe("resolveAlias", () => {
    it("returns input if not a command", () => {
      const session = makeSession({ aliases: { h: "help" } });
      expect(resolveAlias(session, "hello")).toBe("hello");
    });

    it("resolves simple alias", () => {
      const session = makeSession({ aliases: { h: "help" } });
      expect(resolveAlias(session, "/h")).toBe("/help");
    });

    it("resolves alias case-insensitively", () => {
      const session = makeSession({ aliases: { h: "help" } });
      expect(resolveAlias(session, "/H")).toBe("/help");
    });

    it("resolves alias with args", () => {
      const session = makeSession({ aliases: { w: "whoami" } });
      expect(resolveAlias(session, "/w advanced")).toBe("/whoami advanced");
    });

    it("resolves chained aliases", () => {
      const session = makeSession({ aliases: { a: "b", b: "c", c: "help" } });
      expect(resolveAlias(session, "/a")).toBe("/help");
    });

    it("stops at max depth to prevent infinite loops", () => {
      const session = makeSession({ aliases: { a: "a" } });
      expect(resolveAlias(session, "/a")).toBe("/a");
    });

    it("returns input if no alias matches", () => {
      const session = makeSession();
      expect(resolveAlias(session, "/help")).toBe("/help");
    });

    it("preserves whitespace around args", () => {
      const session = makeSession({ aliases: { s: "search" } });
      expect(resolveAlias(session, "/s   plumber")).toBe("/search plumber");
    });
  });

  describe("resolveMacro", () => {
    it("returns null if not a command", () => {
      const session = makeSession();
      expect(resolveMacro(session, "hello")).toBeNull();
    });

    it("returns null if no macro matches", () => {
      const session = makeSession();
      expect(resolveMacro(session, "/daily")).toBeNull();
    });

    it("returns macro commands", () => {
      const session = makeSession({ macros: { daily: ["whoami", "stats"] } });
      expect(resolveMacro(session, "/daily")).toEqual(["whoami", "stats"]);
    });

    it("resolves macro case-insensitively", () => {
      const session = makeSession({ macros: { daily: ["whoami", "stats"] } });
      expect(resolveMacro(session, "/Daily")).toEqual(["whoami", "stats"]);
    });

    it("ignores extra args on macro", () => {
      const session = makeSession({ macros: { daily: ["whoami"] } });
      expect(resolveMacro(session, "/daily extra")).toEqual(["whoami"]);
    });
  });
});
