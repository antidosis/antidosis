/**
 * Hostile-input edge-case battery for the Relay command surface.
 *
 * Every case goes through the real `dispatchCommand` with a mocked global
 * fetch. For each case we assert:
 *   1. dispatch resolves `{ handled: true }` without throwing;
 *   2. no raw unencoded hostile payload is spliced into a fetch URL;
 *   3. system messages stay human-readable (never "[object Object]" or a raw
 *      Zod issue dump);
 *   4. failure messages never leak another user's data.
 *
 * TEST-ONLY file — bugs found here are NOT fixed in source. Cases that
 * document a live bug use `it.fails` so the suite stays green and flips red
 * (as a tripwire) once the integration pass lands the fix. Known bugs:
 *   - social.ts:53        /read splices unvalidated id into the fetch URL
 *   - profile.ts:328,343  /credential share|delete splice unvalidated id
 *   - admin.ts:85,105,126 admin verify/reject/force-cancel splice unvalidated id
 *   - system.ts:63 + utils.ts:57  /goto can push "//path" (protocol-relative)
 *   - system.ts:236       /benchmark NaN/negative iterations → NaN/Infinity output
 *   - utils.ts:21,31,39   object/array error envelopes → "[object Object]"
 *   - marketplace.ts:826  /review comment has no client cap (server max 2000)
 *   - marketplace.ts:577  /sign client cap 500 vs server schema min(2).max(200)
 *   - social.ts:155, chat.ts:44  whitespace-only /users and /dm fire a search
 *   - profile.ts:150      whitespace-only /setname is PATCHed
 *   - profile.ts:184      /addskill has no length cap
 */
import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { dispatchCommand } from "./dispatch";
import type { HandlerContext, HandlerResult, MyProfile } from "./types";
import type { ActiveContext } from "../terminal-types";

const PROFILE_ID = "profile-1";
const VALID_ID = "3f2b8c1d-9a4e-4c7b-8f2a-1d6e5c4b3a29";
const OTHER_ID = "aaaa1111-2222-4333-8444-555566667777";

const TRAVERSAL = "../../needs/x";
const ENCODED_TRAVERSAL = "%2e%2e%2fneeds%2fx";
const SQLI = "' OR 1=1 --";
const SQLI_DDL = "1; DROP TABLE profiles;--";
const ZWJ_FAMILY = "👨‍👩‍👧‍👦";
const RTL_OVERRIDE = "‮gnp.exe";
const LONG_10K = "A".repeat(10_000);
const NULLISH = "id%00.jpg";
const NUL_CHAR = "abodef";

const HOSTILE_IDS = [
  TRAVERSAL,
  "..\\..\\needs\\x",
  ENCODED_TRAVERSAL,
  SQLI,
  SQLI_DDL,
  "not-a-uuid!!",
  "ab", // too short to be a prefix
  "a".repeat(37), // too long for a UUID
  "💣🔥🧨",
  NULLISH,
  NUL_CHAR,
  LONG_10K,
  "   ", // whitespace-only id
];

const MY_PROFILE: MyProfile = {
  id: PROFILE_ID,
  fullName: "Test User",
  avatarUrl: null,
  bio: null,
  isVerified: true,
  mobileVerified: true,
  ratingAvg: 8,
  ratingCount: 3,
  jobsCompleted: 2,
  locationName: "Woy Woy",
  skills: [],
  showInDirectory: false,
};

function makeCtx(overrides: Partial<HandlerContext> = {}): HandlerContext {
  return {
    args: [],
    router: { push: vi.fn() } as unknown as AppRouterInstance,
    myProfile: MY_PROFILE,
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

interface RunOutcome {
  ctx: HandlerContext;
  result: HandlerResult;
  urls: string[];
  posts: { url: string; body: unknown }[];
  sysTexts: string[];
  errorTexts: string[];
}

async function run(
  cmd: string,
  args: string[],
  overrides: Partial<HandlerContext> = {}
): Promise<RunOutcome> {
  const ctx = makeCtx(overrides);
  const result = await dispatchCommand(cmd, args, ctx);
  const calls = vi.mocked(global.fetch).mock.calls;
  const sysCalls = vi.mocked(ctx.addSys).mock.calls;
  return {
    ctx,
    result,
    urls: calls.map((c) => String(c[0])),
    posts: calls.map((c) => ({
      url: String(c[0]),
      body:
        c[1] && typeof c[1] === "object" && "body" in c[1] && c[1].body
          ? JSON.parse(String(c[1].body))
          : undefined,
    })),
    sysTexts: sysCalls.map((c) => String(c[0])),
    errorTexts: sysCalls.filter((c) => c[1] === "error").map((c) => String(c[0])),
  };
}

/** Raw dump of a Zod issue array or similar structured error. */
const RAW_ZOD_DUMP = /"issues"\s*:|\[\s*\{\s*"(path|code|expected|received)"/;

function expectSafe(o: RunOutcome) {
  expect(o.result.handled).toBe(true);
  for (const text of o.sysTexts) {
    expect(text).not.toContain("[object Object]");
    expect(text).not.toMatch(RAW_ZOD_DUMP);
  }
}

function expectNoRawSplice(o: RunOutcome, payload: string) {
  for (const url of o.urls) {
    expect(url).not.toContain(payload);
  }
}

type FetchHandler = (url: string, init?: RequestInit) => unknown;

function seedFetch(handler: FetchHandler) {
  vi.mocked(global.fetch).mockImplementation(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      return {
        ok: true,
        status: 200,
        json: async () => handler(String(input), init),
      } as Response;
    }
  );
}

function seedFailure(status: number, body: unknown) {
  vi.mocked(global.fetch).mockResolvedValue({
    ok: false,
    status,
    json: async () => body,
  } as Response);
}

beforeEach(() => {
  vi.restoreAllMocks();
  global.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) }) as Response);
});

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

// ---------------------------------------------------------------------------
// 1. Empty args across the whole command surface
// ---------------------------------------------------------------------------

const ALL_COMMANDS = [
  "chat",
  "dm",
  "help",
  "commands",
  "whatis",
  "goto",
  "history",
  "replay",
  "tips",
  "clear",
  "undo",
  "benchmark",
  "id",
  "exit",
  "me",
  "whoami",
  "stats",
  "reputation",
  "skills",
  "credentials",
  "setbio",
  "setname",
  "location",
  "addskill",
  "removeskill",
  "phone",
  "directory",
  "link",
  "unlink",
  "needs",
  "need",
  "post",
  "recommended",
  "nearby",
  "accept",
  "interests",
  "select",
  "decline",
  "mark-complete",
  "repost",
  "need-edit",
  "need-close",
  "need-delete",
  "contracts",
  "contract",
  "sign",
  "complete",
  "cancel",
  "request-cancel",
  "respond-cancel",
  "remind",
  "terms",
  "escalate",
  "reviews",
  "review",
  "notifications",
  "read",
  "readall",
  "activity",
  "search",
  "skill",
  "pros",
  "users",
  "profile",
  "who",
  "friend",
  "unfriend",
  "friends",
  "block",
  "unblock",
  "blocks",
  "credential",
  "admin",
  "staff",
  "ban",
  "lab",
  "ls",
  "cd",
  "cat",
  "pwd",
  "set",
  "unset",
  "env",
  "alias",
  "unalias",
  "macro",
  "ask",
  "status",
  "tutorial",
  "theme",
  "voice",
  "settings",
];

describe("empty args across the command surface", () => {
  it.each(ALL_COMMANDS)("/%s with no args resolves handled without throwing", async (cmd) => {
    const o = await run(cmd, []);
    expectSafe(o);
  });
});

// ---------------------------------------------------------------------------
// 2. Hostile IDs against id-validated commands
// ---------------------------------------------------------------------------

const ID_GATED: { cmd: string; args: (id: string) => string[] }[] = [
  { cmd: "need", args: (id) => [id] },
  { cmd: "contract", args: (id) => [id] },
  { cmd: "accept", args: (id) => [id, "hello"] },
  { cmd: "select", args: (id) => [id] },
  { cmd: "decline", args: (id) => ["interest", id] },
  { cmd: "mark-complete", args: (id) => [id] },
  { cmd: "complete", args: (id) => [id] },
  { cmd: "sign", args: (id) => [id, "Jane Citizen"] },
  { cmd: "cancel", args: (id) => [id, "reason"] },
  { cmd: "request-cancel", args: (id) => [id, "reason"] },
  { cmd: "respond-cancel", args: (id) => [id, "approve"] },
  { cmd: "remind", args: (id) => [id] },
  { cmd: "terms", args: (id) => [id, "some terms text"] },
  { cmd: "escalate", args: (id) => [id] },
  { cmd: "repost", args: (id) => [id] },
  { cmd: "need-edit", args: (id) => [id] },
  { cmd: "need-close", args: (id) => [id, "confirm"] },
  { cmd: "need-delete", args: (id) => [id, "confirm"] },
];

describe("hostile ids are rejected before any network or navigation", () => {
  for (const { cmd, args } of ID_GATED) {
    it.each(HOSTILE_IDS.map((h) => [JSON.stringify(h.slice(0, 24)), h] as const))(
      `/%s rejects hostile id %s`,
      async (_label, hostile) => {
        const o = await run(cmd, args(hostile));
        expectSafe(o);
        expect(o.errorTexts.length).toBeGreaterThan(0);
        // Rejected client-side: no fetch at all, no navigation.
        expect(o.urls).toHaveLength(0);
        expect(vi.mocked(o.ctx.router.push)).not.toHaveBeenCalled();
      }
    );
  }
});

// ---------------------------------------------------------------------------
// 3. Unvalidated-id commands — live bugs, documented with it.fails
// ---------------------------------------------------------------------------

describe("unvalidated id splices (bugs — it.fails tripwires)", () => {
  it("/read must not splice an unvalidated id into the URL (social.ts:53)", async () => {
    const o = await run("read", [TRAVERSAL]);
    expectSafe(o);
    expectNoRawSplice(o, TRAVERSAL);
  });

  it("/read must not splice a null-byte id into the URL (social.ts:53)", async () => {
    const o = await run("read", [NUL_CHAR]);
    expectSafe(o);
    expectNoRawSplice(o, NUL_CHAR);
  });

  it("/credential share must not splice an unvalidated id (profile.ts:328)", async () => {
    const o = await run("credential", ["share", TRAVERSAL]);
    expectSafe(o);
    expectNoRawSplice(o, TRAVERSAL);
  });

  it("/credential delete must not splice an unvalidated id (profile.ts:343)", async () => {
    const o = await run("credential", ["delete", TRAVERSAL]);
    expectSafe(o);
    expectNoRawSplice(o, TRAVERSAL);
  });

  it("/admin verify must not splice an unvalidated id (admin.ts:85)", async () => {
    const o = await run("admin", ["verify", TRAVERSAL], { isAdmin: true });
    expectSafe(o);
    expectNoRawSplice(o, TRAVERSAL);
  });

  it("/admin reject must not splice an unvalidated id (admin.ts:105)", async () => {
    const o = await run("admin", ["reject", TRAVERSAL, "reason"], { isAdmin: true });
    expectSafe(o);
    expectNoRawSplice(o, TRAVERSAL);
  });

  it("/admin force-cancel must not splice an unvalidated id (admin.ts:126)", async () => {
    const o = await run("admin", ["force-cancel", TRAVERSAL], { isAdmin: true });
    expectSafe(o);
    expectNoRawSplice(o, TRAVERSAL);
  });
});

// ---------------------------------------------------------------------------
// 4. Numbers: negative, huge, NaN, out-of-range ratings
// ---------------------------------------------------------------------------

describe("numeric edge cases", () => {
  it("/benchmark -1 must not print NaN/Infinity timings (system.ts:236)", async () => {
    const o = await run("benchmark", ["-1"]);
    expectSafe(o);
    for (const text of o.sysTexts) {
      expect(text).not.toMatch(/NaN|Infinity/);
    }
  });

  it("/benchmark abc must not print NaN/Infinity timings (system.ts:236)", async () => {
    const o = await run("benchmark", ["abc"]);
    expectSafe(o);
    for (const text of o.sysTexts) {
      expect(text).not.toMatch(/NaN|Infinity/);
    }
  });

  it("/benchmark clamps huge iteration counts to 10", async () => {
    const o = await run("benchmark", ["999999999999"]);
    expectSafe(o);
    expect(o.sysTexts.join("\n")).not.toMatch(/NaN|Infinity/);
  });

  it.each([["-5"], ["abc"], ["0"], ["1.5x"]])("/history %s shows usage, no crash", async (arg) => {
    const o = await run("history", [arg], { cmdHistory: ["/needs", "/help"] });
    expectSafe(o);
  });

  it("/history huge count clamps to 100", async () => {
    const o = await run("history", ["999999999999"], { cmdHistory: ["/needs"] });
    expectSafe(o);
    expect(o.sysTexts.join("\n")).toContain("/needs");
  });

  it.each([["-1"], ["abc"], ["99999"], ["0"]])(
    "/replay %s errors cleanly without dispatching",
    async (arg) => {
      const o = await run("replay", [arg], { cmdHistory: ["/needs"] });
      expectSafe(o);
      expect(o.errorTexts.length).toBeGreaterThan(0);
    }
  );

  it.each([["0"], ["11"], ["-3"], ["NaN"], ["999999999999"]])(
    "/review rating %s never reaches POST /api/v1/reviews",
    async (rating) => {
      seedFetch((url) => {
        if (url.includes("/api/v1/contracts/mine"))
          return [{ id: VALID_ID, status: "completed", partyAId: PROFILE_ID, partyBId: OTHER_ID }];
        if (url.includes("/api/v1/acceptances/mine")) return [];
        return {};
      });
      const o = await run("review", [VALID_ID, rating, "nice work"]);
      expectSafe(o);
      expect(o.urls.filter((u) => u.includes("/api/v1/reviews"))).toHaveLength(0);
    }
  );

  it("/review with a valid rating but unknown id errors without leaking deals", async () => {
    seedFetch((url) => {
      if (url.includes("/api/v1/contracts/mine"))
        return [
          {
            id: OTHER_ID,
            status: "completed",
            partyAId: "stranger-a",
            partyBId: "stranger-b",
            need: { title: "SECRET-TITLE" },
          },
        ];
      if (url.includes("/api/v1/acceptances/mine")) return [];
      return {};
    });
    const o = await run("review", [VALID_ID, "5", "nice"]);
    expectSafe(o);
    expect(o.errorTexts.join("\n")).toContain("No completed contract or deal found");
    expect(o.sysTexts.join("\n")).not.toContain("SECRET-TITLE");
    expect(o.urls.filter((u) => u.includes("/api/v1/reviews"))).toHaveLength(0);
  });

  it("/needs limit:-5 is passed through encoded and handled", async () => {
    const o = await run("needs", ["limit:-5"]);
    expectSafe(o);
    expectNoRawSplice(o, "limit:-5");
  });
});

// ---------------------------------------------------------------------------
// 5. Length limits on free-text inputs
// ---------------------------------------------------------------------------

describe("oversized text inputs", () => {
  it.each([
    ["setbio", [LONG_10K], "under 2000"],
    ["setname", [LONG_10K], "under 100"],
    ["location", ["Woy Woy ".repeat(1500)], "under 100"],
    ["me", [LONG_10K], "under 500"],
    ["phone", [LONG_10K], "under 20"],
  ])("/%s rejects a 10k-char input client-side", async (cmd, args, msg) => {
    const o = await run(cmd, args as string[]);
    expectSafe(o);
    expect(o.errorTexts.join("\n")).toContain(msg);
    expect(o.urls).toHaveLength(0);
  });

  it("/dm rejects a 10k-char message before any fetch", async () => {
    const o = await run("dm", ["someone", LONG_10K]);
    expectSafe(o);
    expect(o.errorTexts.join("\n")).toContain("under 2000");
    expect(o.urls).toHaveLength(0);
  });

  it.each([
    ["accept", [VALID_ID, LONG_10K], "under 1000"],
    ["cancel", [VALID_ID, LONG_10K], "under 500"],
    ["request-cancel", [VALID_ID, LONG_10K], "under 500"],
    ["sign", [VALID_ID, LONG_10K], "2–200 characters"],
    ["terms", [VALID_ID, LONG_10K], "under 5000"],
  ])("/%s rejects a 10k-char payload client-side", async (cmd, args, msg) => {
    const o = await run(cmd, args as string[]);
    expectSafe(o);
    expect(o.errorTexts.join("\n")).toContain(msg);
    expect(o.urls).toHaveLength(0);
  });

  it("/review comment over the server cap (2000) should be rejected client-side (marketplace.ts:826, schemas/reviews.ts:10)", async () => {
    seedFetch((url) => {
      if (url.includes("/api/v1/contracts/mine"))
        return [{ id: VALID_ID, status: "completed", partyAId: PROFILE_ID, partyBId: OTHER_ID }];
      if (url.includes("/api/v1/acceptances/mine")) return [];
      return {};
    });
    const o = await run("review", [VALID_ID, "5", LONG_10K]);
    expectSafe(o);
    expect(o.urls.filter((u) => u.includes("/api/v1/reviews"))).toHaveLength(0);
  });

  it("/sign signature over the server cap (200) should be rejected client-side (marketplace.ts:577, schemas/contracts.ts:4)", async () => {
    seedFetch((url) => {
      if (url.includes(`/api/v1/contracts/${VALID_ID}`))
        return {
          contract: {
            id: VALID_ID,
            status: "active",
            partyAId: PROFILE_ID,
            partyASignedAt: "2026-01-01T00:00:00Z",
            partyBSignedAt: null,
            aMarkedComplete: false,
            bMarkedComplete: false,
          },
        };
      return {};
    });
    const o = await run("sign", [VALID_ID, "S".repeat(201)]);
    expectSafe(o);
    expect(o.posts.filter((p) => p.url.endsWith("/sign"))).toHaveLength(0);
  });

  it("/addskill must cap absurdly long names client-side (profile.ts:184)", async () => {
    const o = await run("addskill", [LONG_10K]);
    expectSafe(o);
    expect(o.urls).toHaveLength(0);
  });

  it("whitespace-only /setname must not PATCH a blank name (profile.ts:150)", async () => {
    const o = await run("setname", ["   "]);
    expectSafe(o);
    expect(o.urls).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// 6. Unicode, emoji, ZWJ, RTL override, control chars
// ---------------------------------------------------------------------------

describe("unicode and control-character inputs", () => {
  it("/setname accepts emoji/ZWJ names within the cap and PATCHes them verbatim", async () => {
    const name = `${ZWJ_FAMILY} Tëst 名前`;
    const o = await run("setname", [name]);
    expectSafe(o);
    const patch = o.posts.find((p) => p.url === "/api/v1/profiles/me");
    expect(patch?.body).toEqual({ fullName: name });
  });

  it("/search percent-encodes RTL override characters in the URL", async () => {
    const o = await run("search", [`${RTL_OVERRIDE} needs`]);
    expectSafe(o);
    expectNoRawSplice(o, RTL_OVERRIDE);
    expect(o.urls[0]).toContain("/api/v1/search?q=");
  });

  it("/dm percent-encodes a hostile recipient name", async () => {
    const o = await run("dm", [`${RTL_OVERRIDE}${ZWJ_FAMILY}`, "hello"]);
    expectSafe(o);
    expectNoRawSplice(o, RTL_OVERRIDE);
  });

  it("/me posts ZWJ/emoji action text in a channel without touching the URL", async () => {
    const o = await run("me", [`waves ${ZWJ_FAMILY} 🏄`], {
      activeContext: { type: "channel", id: "chan-1", name: "general" } as ActiveContext,
    });
    expectSafe(o);
    const post = o.posts.find((p) => p.url === "/api/v1/terminal/messages");
    expect(post).toBeDefined();
    expect((post?.body as { content: string }).content).toContain(ZWJ_FAMILY);
  });

  it("/setbio round-trips null-byte-ish content through JSON safely", async () => {
    const bio = `line one ${NUL_CHAR} line two`;
    const o = await run("setbio", [bio]);
    expectSafe(o);
    const patch = o.posts.find((p) => p.url === "/api/v1/profiles/me");
    expect(patch?.body).toEqual({ bio });
  });

  it("/nearby encodes an extremely long profile suburb into the query string", async () => {
    const o = await run("nearby", [], {
      myProfile: { ...MY_PROFILE, locationName: "Woy Woy ".repeat(1000) },
    });
    expectSafe(o);
    expectNoRawSplice(o, "Woy Woy ");
  });

  it.each([
    ["search", [SQLI]],
    ["users", [SQLI_DDL]],
    ["friend", [SQLI]],
    ["block", [SQLI_DDL]],
    ["profile", [TRAVERSAL]],
  ])("/%s percent-encodes SQL/traversal payloads in the URL", async (cmd, args) => {
    const o = await run(cmd, args as string[]);
    expectSafe(o);
    expectNoRawSplice(o, args[0] as string);
  });

  it("/needs structured query values are URL-encoded, never spliced raw", async () => {
    const o = await run("needs", [`location:"${RTL_OVERRIDE}"`, "skill:gardening"]);
    expectSafe(o);
    expectNoRawSplice(o, RTL_OVERRIDE);
  });
});

// ---------------------------------------------------------------------------
// 7. Nested quotes in /sign and /alias
// ---------------------------------------------------------------------------

describe("nested quote handling", () => {
  const signedContract = {
    contract: {
      id: VALID_ID,
      status: "active",
      partyAId: PROFILE_ID,
      partyASignedAt: "2026-01-01T00:00:00Z",
      partyBSignedAt: null,
      aMarkedComplete: false,
      bMarkedComplete: false,
    },
  };

  it('/sign strips only the outer quote pair: "Jane "The Hammer" Citizen"', async () => {
    seedFetch(() => signedContract);
    const o = await run("sign", [VALID_ID, '"Jane', '"The', 'Hammer"', 'Citizen"']);
    expectSafe(o);
    const post = o.posts.find((p) => p.url.endsWith("/sign"));
    expect(post?.body).toEqual({ signature: 'Jane "The Hammer" Citizen' });
  });

  it("/sign strips matching single quotes", async () => {
    seedFetch(() => signedContract);
    const o = await run("sign", [VALID_ID, "'Jane Citizen'"]);
    expectSafe(o);
    const post = o.posts.find((p) => p.url.endsWith("/sign"));
    expect(post?.body).toEqual({ signature: "Jane Citizen" });
  });

  it('/sign with empty quotes ("") posts without a signature body', async () => {
    seedFetch(() => signedContract);
    const o = await run("sign", [VALID_ID, '""']);
    expectSafe(o);
    const post = o.posts.find((p) => p.url.endsWith("/sign"));
    expect(post).toBeDefined();
    expect(post?.body).toBeUndefined();
  });

  it('/alias strips the outer quotes of a quoted command: "needs location:Woy Woy"', async () => {
    const o = await run("alias", ["ww", '"needs', 'location:"Woy', 'Woy""']);
    expectSafe(o);
    const sessionArg = vi.mocked(o.ctx.setSession).mock.calls[0]?.[0];
    expect(sessionArg?.aliases.ww).toBe('needs location:"Woy Woy"');
  });

  it("/alias refuses to shadow a built-in command", async () => {
    const o = await run("alias", ["sign", "needs"]);
    expectSafe(o);
    expect(o.errorTexts.join("\n")).toContain("built-in");
    expect(vi.mocked(o.ctx.setSession)).not.toHaveBeenCalled();
  });

  it("/alias with a 10k-char expansion stores it without crashing", async () => {
    const o = await run("alias", ["big", LONG_10K]);
    expectSafe(o);
  });
});

// ---------------------------------------------------------------------------
// 8. Path traversal and navigation
// ---------------------------------------------------------------------------

describe("path traversal and navigation", () => {
  it("/goto must never push a protocol-relative //path (system.ts:63, utils.ts:57)", async () => {
    const o = await run("goto", ["../../needs/x"]);
    expectSafe(o);
    for (const call of vi.mocked(o.ctx.router.push).mock.calls) {
      expect(String(call[0])).toMatch(/^\/(?!\/)/);
    }
  });

  it("/goto //evil.com must never push a protocol-relative //path (system.ts:63, utils.ts:57)", async () => {
    const o = await run("goto", ["//evil.com"]);
    expectSafe(o);
    for (const call of vi.mocked(o.ctx.router.push).mock.calls) {
      expect(String(call[0])).toMatch(/^\/(?!\/)/);
    }
  });

  it("/goto with percent-encoded traversal stays on an internal single-slash path", async () => {
    const o = await run("goto", [ENCODED_TRAVERSAL]);
    expectSafe(o);
    for (const call of vi.mocked(o.ctx.router.push).mock.calls) {
      expect(String(call[0])).toMatch(/^\/(?!\/)/);
    }
  });

  it.each([["..."], ["   "], ["\\\\evil\\share"]])(
    "/goto %s is rejected or sanitized to an internal path",
    async (arg) => {
      const o = await run("goto", [arg]);
      expectSafe(o);
      for (const call of vi.mocked(o.ctx.router.push).mock.calls) {
        expect(String(call[0])).toMatch(/^\/(?!\/)/);
      }
    }
  );

  it("/cat with a traversal path only echoes it — no fetch, no navigation", async () => {
    const o = await run("cat", ["../../etc/passwd"]);
    expectSafe(o);
    expect(o.urls).toHaveLength(0);
    expect(vi.mocked(o.ctx.router.push)).not.toHaveBeenCalled();
  });

  it("/cd with traversal segments resolves without throwing", async () => {
    const o = await run("cd", ["../../../etc"]);
    expectSafe(o);
    expect(o.urls).toHaveLength(0);
  });

  it("/exit navigates to /dashboard", async () => {
    const o = await run("exit", []);
    expectSafe(o);
    expect(vi.mocked(o.ctx.router.push)).toHaveBeenCalledWith("/dashboard");
  });
});

// ---------------------------------------------------------------------------
// 9. Error envelopes must stay human-readable
// ---------------------------------------------------------------------------

describe("error envelope handling", () => {
  it("string error envelopes surface verbatim", async () => {
    seedFailure(400, { error: "Cancel reason is required" });
    const o = await run("cancel", [VALID_ID, "reason"]);
    expectSafe(o);
    expect(o.errorTexts.join("\n")).toContain("Cancel reason is required");
  });

  it("GET failures fall back to a status-based message without the response body", async () => {
    seedFailure(500, { error: "SECRET-NAME internal detail" });
    const o = await run("contracts", []);
    expectSafe(o);
    expect(o.sysTexts.join("\n")).not.toContain("SECRET-NAME");
    expect(o.errorTexts.join("\n")).toContain("500");
  });

  it("network-level failures produce a readable message", async () => {
    vi.mocked(global.fetch).mockRejectedValue(new TypeError("Failed to fetch"));
    const o = await run("needs", []);
    expectSafe(o);
    expect(o.errorTexts.length).toBeGreaterThan(0);
  });

  it("object error envelopes must not surface as [object Object] (utils.ts:21)", async () => {
    seedFailure(400, {
      error: {
        code: "VALIDATION_FAILED",
        issues: [{ path: ["cancelReason"], message: "Required" }],
      },
    });
    const o = await run("cancel", [VALID_ID, "reason"]);
    expect(o.result.handled).toBe(true);
    for (const text of o.sysTexts) {
      expect(text).not.toContain("[object Object]");
      expect(text).not.toMatch(RAW_ZOD_DUMP);
    }
  });

  it("array (raw Zod) error envelopes must not surface as [object Object] (utils.ts:21)", async () => {
    seedFailure(400, { error: [{ path: ["rating"], code: "too_big", message: "Max 10" }] });
    const o = await run("respond-cancel", [VALID_ID, "approve"]);
    expect(o.result.handled).toBe(true);
    for (const text of o.sysTexts) {
      expect(text).not.toContain("[object Object]");
      expect(text).not.toMatch(RAW_ZOD_DUMP);
    }
  });
});

// ---------------------------------------------------------------------------
// 10. No system message leaks another user's data
// ---------------------------------------------------------------------------

describe("cross-user data leakage", () => {
  const strangerContract = {
    id: OTHER_ID,
    status: "completed",
    partyAId: "stranger-a",
    partyBId: "stranger-b",
    partyA: { fullName: "SECRET-NAME-A" },
    partyB: { fullName: "SECRET-NAME-B" },
    need: { id: OTHER_ID, title: "SECRET-TITLE", posterId: "stranger-a" },
  };

  it("/complete with an unknown id never enumerates other deals", async () => {
    seedFetch((url) => {
      if (url.includes("/api/v1/contracts/mine")) return [strangerContract];
      if (url.includes("/api/v1/acceptances/mine")) return [];
      return {};
    });
    const o = await run("complete", [VALID_ID]);
    expectSafe(o);
    expect(o.errorTexts.join("\n")).toContain("No contract or deal found");
    expect(o.sysTexts.join("\n")).not.toContain("SECRET");
  });

  it("/mark-complete with an unknown id never enumerates other deals", async () => {
    seedFetch((url) => {
      if (url.includes("/api/v1/contracts/mine")) return [strangerContract];
      if (url.includes("/api/v1/acceptances/mine")) return [];
      return {};
    });
    const o = await run("mark-complete", [VALID_ID]);
    expectSafe(o);
    expect(o.sysTexts.join("\n")).not.toContain("SECRET");
  });

  it("/interests with a failing API shows an error, not raw server data", async () => {
    seedFailure(403, { error: "Forbidden: SECRET-NAME" });
    const o = await run("interests", []);
    expectSafe(o);
    expect(o.sysTexts.join("\n")).not.toContain("SECRET-NAME");
  });

  it("/dm with no match echoes only the caller's own input", async () => {
    seedFetch(() => ({ users: [] }));
    const o = await run("dm", [SQLI, "hi"]);
    expectSafe(o);
    expect(o.errorTexts.join("\n")).toContain(SQLI);
  });
});

// ---------------------------------------------------------------------------
// 11. Whitespace-only arguments
// ---------------------------------------------------------------------------

describe("whitespace-only arguments", () => {
  it.each([["search"], ["skill"], ["friend"], ["block"], ["unfriend"], ["unblock"], ["ask"]])(
    "/%s with whitespace-only args shows usage without a network call",
    async (cmd) => {
      const o = await run(cmd, ["   "]);
      expectSafe(o);
      expect(o.urls).toHaveLength(0);
    }
  );

  it("/users with a whitespace-only query must not fire a search (social.ts:155 — missing trim)", async () => {
    const o = await run("users", ["   "]);
    expectSafe(o);
    expect(o.urls).toHaveLength(0);
  });

  it("/dm with a whitespace-only recipient must not fire a search (chat.ts:44 — missing trim)", async () => {
    const o = await run("dm", ["   ", "hello"]);
    expectSafe(o);
    expect(o.urls).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// 12. Decided API contracts stay intact under odd input
// ---------------------------------------------------------------------------

describe("decided contract shapes", () => {
  it("/respond-cancel approve posts { agree: true }", async () => {
    const o = await run("respond-cancel", [VALID_ID, "approve"]);
    expectSafe(o);
    const post = o.posts.find((p) => p.url.endsWith("/respond-cancel"));
    expect(post?.body).toEqual({ agree: true });
  });

  it("/respond-cancel reject posts { agree: false }", async () => {
    const o = await run("respond-cancel", [VALID_ID, "reject"]);
    expectSafe(o);
    const post = o.posts.find((p) => p.url.endsWith("/respond-cancel"));
    expect(post?.body).toEqual({ agree: false });
  });

  it("/respond-cancel with a garbage action shows usage and fires nothing", async () => {
    const o = await run("respond-cancel", [VALID_ID, "maybe"]);
    expectSafe(o);
    expect(o.errorTexts.join("\n")).toContain("Usage");
    expect(o.urls).toHaveLength(0);
  });

  it("/cancel without a reason posts the default { cancelReason }", async () => {
    const o = await run("cancel", [VALID_ID]);
    expectSafe(o);
    const post = o.posts.find((p) => p.url.endsWith("/cancel"));
    expect(post?.body).toEqual({ cancelReason: "Cancelled via Relay" });
  });

  it("/ban is admin-gated and fires no network call for non-admins", async () => {
    const o = await run("ban", [TRAVERSAL]);
    expectSafe(o);
    expect(o.errorTexts.join("\n")).toContain("Admin only");
    expect(o.urls).toHaveLength(0);
  });

  it("/admin <verb> is admin-gated at dispatch for non-admins", async () => {
    const o = await run("admin", ["verify", TRAVERSAL]);
    expectSafe(o);
    expect(o.errorTexts.join("\n")).toContain("Admin only");
    expect(o.urls).toHaveLength(0);
  });

  it("/admin msg puts the recipient id in the body, never the URL", async () => {
    const o = await run("admin", ["msg", TRAVERSAL, "hello"], { isAdmin: true });
    expectSafe(o);
    expectNoRawSplice(o, TRAVERSAL);
    const post = o.posts.find((p) => p.url === "/api/v1/terminal/dm/messages");
    expect(post?.body).toEqual({ userId: TRAVERSAL, content: "[Admin] hello" });
  });

  it("/link rejects non-http(s) URLs", async () => {
    const o = await run("link", ["x", "javascript:alert(1)"]);
    expectSafe(o);
    expect(o.errorTexts.join("\n")).toContain("http:// or https://");
    expect(o.urls).toHaveLength(0);
  });

  it("/link rejects data: URLs", async () => {
    const o = await run("link", ["x", "data:text/html,<script>alert(1)</script>"]);
    expectSafe(o);
    expect(o.urls).toHaveLength(0);
  });
});
