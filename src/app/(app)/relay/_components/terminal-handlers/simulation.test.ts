/**
 * Registry-driven simulation: every command in the registry is dispatched with
 * a mocked context and a universal API stub, and must produce a known,
 * non-crashing outcome. This is the safety net that keeps the registry,
 * dispatch switch and handlers in lock-step — add a command to the registry
 * without wiring dispatch (or vice versa) and this suite fails.
 */
import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";

import { readFileSync } from "node:fs";

import { describe, expect, it, vi, beforeEach } from "vitest";

import { dispatchCommand } from "./dispatch";
import type { HandlerContext, MyProfile } from "./types";
import { COMMANDS, resolveCommand } from "../terminal-commands";
import type { ActiveContext } from "../terminal-types";

function makeCtx(overrides: Partial<HandlerContext> = {}): HandlerContext {
  return {
    args: [],
    router: { push: vi.fn() } as unknown as AppRouterInstance,
    myProfile: {
      id: "user-1",
      fullName: "Sim User",
      avatarUrl: null,
      bio: null,
      isVerified: true,
      mobileVerified: true,
      ratingAvg: 4.5,
      ratingCount: 2,
      jobsCompleted: 1,
      locationName: "Gosford",
      skills: [],
      showInDirectory: true,
    } as MyProfile,
    user: { id: "user-1" },
    isAdmin: false,
    channels: [{ id: "ch1", name: "general" }] as unknown as HandlerContext["channels"],
    setActiveContext: vi.fn(),
    activeContext: { type: "channel", id: "ch1" } as unknown as ActiveContext,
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

/** Universal API stub: every list endpoint returns an empty collection. */
function stubFetch() {
  const empty = {
    needs: [],
    users: [],
    pros: [],
    profiles: [],
    contracts: [],
    acceptances: [],
    notifications: [],
    credentials: [],
    reviews: [],
    threads: [],
    channels: [],
    messages: [],
    interests: [],
    blocks: [],
    friends: [],
    skills: [],
    drafts: [],
    notes: [],
    wants: [],
    scripts: {},
    recommendations: [],
    totalUsers: 0,
    totalNeeds: 0,
    totalContracts: 0,
  };
  global.fetch = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => empty,
  } as Response);
}

/** Representative args per command — generic enough to exercise real paths. */
function sampleArgs(name: string): string[] {
  const byCommand: Record<string, string[]> = {
    dm: ["Sim", "hello"],
    msg: ["Sim", "hello"],
    users: ["Sim"],
    profile: ["Sim"],
    need: ["abc123"],
    post: [],
    accept: ["abc123"],
    select: ["p1"],
    decline: ["p1"],
    review: [],
    goto: ["needs"],
    cd: ["home"],
    cat: ["needs"],
    set: ["KEY=value"],
    unset: ["KEY"],
    alias: ["ll=ls"],
    unalias: ["ll"],
    macro: ["m1=help"],
    theme: ["cyberpunk"],
    ask: ["how do I post a need?"],
    search: ["plumber"],
    skill: ["plumbing"],
    friend: ["Sim"],
    unfriend: ["Sim"],
    block: ["Sim"],
    unblock: ["Sim"],
    setbio: ["hello world"],
    setname: ["Sim User"],
    location: ["Gosford"],
    addskill: ["Plumbing"],
    removeskill: ["Plumbing"],
    phone: ["0400000000"],
    link: ["instagram https://instagram.com/sim"],
    unlink: ["instagram"],
    terms: ["abc123 100"],
    sign: ["abc123"],
    complete: ["abc123"],
    cancel: ["abc123"],
    remind: ["abc123"],
    escalate: ["abc123"],
    repost: ["abc123"],
    "need-edit": ["abc123"],
    "need-close": ["abc123"],
    "need-delete": ["abc123"],
    contract: ["abc123"],
    "request-cancel": ["abc123"],
    "respond-cancel": ["abc123 accept"],
    "credential-add": [],
    "credential-share": ["c1"],
    "credential-delete": ["c1"],
    "admin-verify": ["p1"],
    "admin-reject": ["p1"],
    "admin-force-cancel": ["c1"],
    "admin-msg": ["p1 hello"],
    "admin-announce": ["hello everyone"],
    ban: ["user-2"],
    "lab-draft": ["my draft"],
    "lab-post": ["d1"],
    "lab-note": ["my note"],
    "lab-want": ["a kayak"],
    "lab-script": ["s1=help"],
    "lab-run": ["s1"],
    voice: ["on"],
    me: ["waves"],
  };
  return byCommand[name] ?? ["test"];
}

const IMPLEMENTED = COMMANDS.filter((c) => c.implemented);

describe("relay command simulation — every registered command", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    stubFetch();
  });

  it.each(IMPLEMENTED.map((c) => [c.name] as const))(
    "/%s routes to a handler and never throws",
    async (name) => {
      const command = COMMANDS.find((c) => c.name === name)!;
      const ctx = makeCtx({ isAdmin: true, args: sampleArgs(name) });
      const result = await dispatchCommand(name, sampleArgs(name), ctx);
      expect(result.handled, `/${name} returned handled:false — not wired in dispatch`).toBe(true);
      // Every handled command must produce SOME observable outcome: a system
      // message, a state change, a navigation, a wizard, or an API call.
      const producedOutcome =
        vi.mocked(ctx.addSys).mock.calls.length > 0 ||
        vi.mocked(ctx.setSession).mock.calls.length > 0 ||
        vi.mocked(ctx.setWizard).mock.calls.length > 0 ||
        vi.mocked(ctx.setActiveContext).mock.calls.length > 0 ||
        vi.mocked(ctx.setMessages).mock.calls.length > 0 ||
        vi.mocked(ctx.setSysMessages).mock.calls.length > 0 ||
        vi.mocked(ctx.setPendingChoices).mock.calls.length > 0 ||
        vi.mocked(ctx.router.push).mock.calls.length > 0 ||
        vi.mocked(global.fetch).mock.calls.length > 0 ||
        command.name === "voice" || // voice toggles browser speech APIs only
        command.name === "benchmark"; // benchmark measures and prints async
      expect(producedOutcome, `/${name} was handled but produced no observable outcome`).toBe(true);
    }
  );

  it.each(IMPLEMENTED.flatMap((c) => c.aliases.map((a) => [c.name, a] as const)))(
    "/%s alias '%s' resolves and routes",
    async (name, alias) => {
      // Layer 1: the registry resolves the alias to the canonical command.
      expect(resolveCommand(alias)?.name, `alias '${alias}' does not resolve to /${name}`).toBe(
        name
      );
      // Layer 2: dispatch routes it (client resolves first, but dispatch also
      // accepts aliases directly as defence in depth).
      const ctx = makeCtx({ isAdmin: true, args: sampleArgs(name) });
      const result = await dispatchCommand(alias, sampleArgs(name), ctx);
      expect(result.handled, `alias '${alias}' returned handled:false`).toBe(true);
    }
  );

  it.each(IMPLEMENTED.filter((c) => c.adminOnly).map((c) => [c.name] as const))(
    "/%s (admin-only) refuses non-admins with a clear message",
    async (name) => {
      const ctx = makeCtx({ isAdmin: false, args: sampleArgs(name) });
      const result = await dispatchCommand(name, sampleArgs(name), ctx);
      expect(result.handled).toBe(true);
      expect(ctx.addSys).toHaveBeenCalledWith("Admin only.", "error");
    }
  );

  it.each(
    IMPLEMENTED.filter((c) => c.adminOnly).flatMap((c) =>
      c.aliases.map((a) => [c.name, a] as const)
    )
  )("/%s (admin-only) cannot be reached via its alias '%s' either", async (name, alias) => {
    // Regression: dispatch used to look the registry up by the raw input, so
    // an alias of an admin command skipped the adminOnly gate entirely.
    const ctx = makeCtx({ isAdmin: false, args: sampleArgs(name) });
    const result = await dispatchCommand(alias, sampleArgs(name), ctx);
    expect(result.handled).toBe(true);
    expect(ctx.addSys).toHaveBeenCalledWith("Admin only.", "error");
  });

  it("every outer dispatch case is reachable via a registry name or alias", () => {
    // Parity, dispatch → registry: parse the outer switch's case labels (4-space
    // indent; deeper labels are subcommand verbs) and require each to resolve
    // through the registry. "admin" and "credential" are documented subcommand
    // parents ("/admin stats", "/credential add"), not registry tokens.
    const source = readFileSync(
      "src/app/(app)/relay/_components/terminal-handlers/dispatch.ts",
      "utf8"
    );
    const outerCases = [...source.matchAll(/^ {4}case "([^"]+)"/gm)].map((m) => m[1]);
    const subcommandParents = new Set(["admin", "credential"]);
    expect(outerCases.length).toBeGreaterThan(50);
    for (const label of outerCases) {
      if (subcommandParents.has(label)) continue;
      expect(
        resolveCommand(label),
        `dispatch case '${label}' is not a registry name or alias`
      ).toBeDefined();
    }
  });

  it.each(["adminstats", "ADMIN-STATS", "AdminStats", "admin-stats"] as const)(
    "admin gate holds when /%s reaches dispatch (alias, casing, canonical rewrite)",
    async (input) => {
      const ctx = makeCtx({ isAdmin: false, args: [] });
      const result = await dispatchCommand(input, [], ctx);
      expect(result.handled).toBe(true);
      expect(ctx.addSys).toHaveBeenCalledWith("Admin only.", "error");
    }
  );

  describe("documented subcommand forms", () => {
    it("/lab draft <title> saves a draft", async () => {
      const ctx = makeCtx({ args: ["draft", "garden", "help"] });
      const result = await dispatchCommand("lab", ["draft", "garden", "help"], ctx);
      expect(result.handled).toBe(true);
      expect(ctx.setSession).toHaveBeenCalledWith(
        expect.objectContaining({
          lab: expect.objectContaining({
            drafts: [expect.objectContaining({ title: "garden help" })],
          }),
        })
      );
    });

    it("/admin stats reaches the admin stats handler", async () => {
      const ctx = makeCtx({ isAdmin: true, args: ["stats"] });
      const result = await dispatchCommand("admin", ["stats"], ctx);
      expect(result.handled).toBe(true);
      expect(ctx.addSys).toHaveBeenCalledWith(expect.stringContaining("Admin Dashboard"), "info");
    });

    it("/admin stats refuses non-admins", async () => {
      const ctx = makeCtx({ isAdmin: false, args: ["stats"] });
      await dispatchCommand("admin", ["stats"], ctx);
      expect(ctx.addSys).toHaveBeenCalledWith("Admin only.", "error");
    });

    it("/credential add starts the credential wizard", async () => {
      const ctx = makeCtx({ args: ["add"] });
      const result = await dispatchCommand("credential", ["add"], ctx);
      expect(result.handled).toBe(true);
      expect(ctx.setWizard).toHaveBeenCalled();
    });

    it("/need edit <id> behaves as /need-edit", async () => {
      const ctx = makeCtx({ args: ["edit", "abc123"] });
      const result = await dispatchCommand("need", ["edit", "abc123"], ctx);
      expect(result.handled).toBe(true);
      expect(ctx.setWizard).toHaveBeenCalled();
    });
  });

  it("alias tokens are unique across the registry", () => {
    const seen = new Map<string, string>();
    for (const command of COMMANDS) {
      for (const token of [command.name, ...command.aliases]) {
        const owner = seen.get(token);
        expect(
          owner,
          `token '${token}' is claimed by both /${owner} and /${command.name}`
        ).toBeUndefined();
        seen.set(token, command.name);
      }
    }
  });

  it("every registry entry has help metadata (description, usage, example)", () => {
    for (const command of COMMANDS) {
      expect(command.description.length, `/${command.name} missing description`).toBeGreaterThan(3);
      expect(command.usage.length, `/${command.name} missing usage`).toBeGreaterThan(0);
      expect(command.example.length, `/${command.name} missing example`).toBeGreaterThan(0);
    }
  });
});
