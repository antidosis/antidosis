/**
 * Documented-Forms Execution Guard
 * ================================
 * Every command's *documented* forms — each ` or ` variant of its usage
 * string plus its example — are parsed, placeholders substituted with
 * valid-looking values, and executed through the real dispatchCommand with a
 * mocked HandlerContext and a URL-aware fetch stub. Each form must:
 *
 *   1. return handled === true,
 *   2. never emit "Unknown command",
 *   3. produce evidence that the command's OWN handler ran — not the parent's
 *      generic fallback (the "/lab draft", "/credential add" and
 *      "/decline interest <id>" regressions all shipped as handled:true via a
 *      fallback path while the documented form was broken).
 *
 * Also guarded here:
 *   - /help (advanced + every category) mentions every non-admin command
 *     exactly once across categories, and no category is empty.
 *   - Source guard: every TUTORIAL_STEPS[].check command appears in the
 *     wizard safe-commands block in terminal-client.tsx, so the tutorial can
 *     never ask for a command the wizard swallows.
 *   - Every alias resolves to its own command and /whatis works for each.
 *
 * No persistence: all mocks are in-memory, fetch is stubbed, storage is
 * cleared after every test.
 */
import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";

import { readFileSync } from "node:fs";

import { describe, expect, it, vi, beforeEach, afterEach, type Mock } from "vitest";

import { COMMANDS, resolveCommand, type TerminalCommand } from "./terminal-commands";
import { dispatchCommand } from "./terminal-handlers/dispatch";
import type { HandlerContext, HandlerResult, MyProfile } from "./terminal-handlers/types";
import type { ActiveContext, Channel, OnlineUser } from "./terminal-types";

// ─── Mock context ────────────────────────────────────────────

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
      ratingAvg: 8,
      ratingCount: 2,
      jobsCompleted: 1,
      locationName: "Gosford",
      skills: [{ id: "s1", name: "Plumbing" }],
      showInDirectory: true,
    } as MyProfile,
    user: { id: "user-1" },
    isAdmin: true,
    channels: [
      { id: "ch1", name: "general" },
      { id: "ch2", name: "staff" },
    ] as unknown as Channel[],
    setActiveContext: vi.fn(),
    activeContext: { type: "channel", id: "ch1", name: "general" } as unknown as ActiveContext,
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
      lab: {
        drafts: [{ title: "seed draft", createdAt: "2026-01-01T00:00:00Z" }],
        notes: [{ text: "seed note", createdAt: "2026-01-01T00:00:00Z" }],
        wants: ["kayak"],
        scripts: { morning: ["notifications"] },
        folders: [],
      },
      xp: 120,
      badges: [],
      streakDays: 2,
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
    onlineUsers: [{ id: "p2", fullName: "Sarah" }] as unknown as OnlineUser[],
    dmThreads: [],
    setWizard: vi.fn(),
    setPendingChoices: vi.fn(),
    cmdHistory: ["/help", "/whoami", "/needs"],
    ...overrides,
  };
}

// ─── URL-aware fetch stub ────────────────────────────────────
// Mirrors the real API shapes (read from src/app/api/v1): keyed collections,
// contract detail with *SignedAt timestamps, user search, channels.

const ACTIVE_CONTRACT = {
  id: "a1b2c3d4-0000-4000-8000-000000000001",
  status: "active",
  partyAId: "user-1",
  partyBId: "p2",
  need: { id: "e5f6a7b8-0000-4000-8000-000000000003", title: "Fix fence" },
  partyASignedAt: null,
  partyBSignedAt: null,
  aMarkedComplete: false,
  bMarkedComplete: false,
  updatedAt: "2026-01-01T00:00:00Z",
};
const COMPLETED_CONTRACT = {
  ...ACTIVE_CONTRACT,
  id: "c0ffee00-0000-4000-8000-000000000002",
  status: "completed",
};
const NEED = {
  id: "e5f6a7b8-0000-4000-8000-000000000003",
  title: "Garden help needed",
  status: "open",
  needCategory: "service",
  locationName: "Gosford",
  posterId: "p2",
};
const SARAH = { id: "p2", fullName: "Sarah", locationName: "Gosford" };

function routeBody(url: string): unknown {
  if (url.includes("/api/v1/contracts/mine")) {
    return { contracts: [ACTIVE_CONTRACT, COMPLETED_CONTRACT] };
  }
  if (/\/api\/v1\/contracts\/[^/?]+$/.test(url)) return { ...ACTIVE_CONTRACT };
  if (url.includes("/api/v1/acceptances/mine")) return { acceptances: [] };
  if (url.includes("/api/v1/needs/mine")) return { needs: [] };
  if (url.includes("/api/v1/needs/recommended")) return { needs: [NEED] };
  if (/\/api\/v1\/needs\/[^/?]+$/.test(url)) return { ...NEED, acceptances: [] };
  if (url.startsWith("/api/v1/needs")) return { needs: [NEED] };
  if (url.includes("/api/v1/terminal/users/search")) return { users: [SARAH] };
  if (url.includes("/api/v1/terminal/friends")) {
    return { friends: [{ id: "f1", user: SARAH }] };
  }
  if (url.includes("/api/v1/terminal/blocks")) {
    return { blocks: [{ id: "b1", user: SARAH }] };
  }
  if (url.includes("/api/v1/terminal/channels")) {
    return {
      channels: [
        { id: "ch1", name: "general", slug: "general" },
        { id: "ch2", name: "staff", slug: "staff", type: "staff" },
      ],
    };
  }
  if (url.includes("/api/v1/terminal/activity")) return { items: [] };
  if (url.includes("/api/v1/terminal/dm/messages")) return { threadId: "t1" };
  if (url.includes("/api/v1/notifications")) return { notifications: [] };
  if (url.includes("/api/v1/profiles/me/credentials")) return { credentials: [] };
  if (url.includes("/api/v1/profiles/me")) {
    return { id: "user-1", socialLinks: [], ratingCount: 2, reviewsReceived: [] };
  }
  if (url.includes("/api/v1/pros")) return { pros: [] };
  if (url.includes("/api/v1/search")) return { needs: [NEED], users: [], pros: [] };
  if (url.includes("/api/v1/admin/stats")) {
    return {
      totalUsers: 5,
      totalPros: 1,
      totalNeeds: 3,
      totalContracts: 2,
      pendingVerifications: 0,
      pendingContractCancellations: 0,
    };
  }
  if (url.includes("/api/v1/admin/pending-credentials")) return { credentials: [] };
  if (url.includes("/api/v1/admin/users")) return { users: [] };
  if (url.includes("/api/v1/admin/pending-cancellations")) return { contracts: [] };
  if (/\/api\/v1\/credentials\/[^/]+\/share/.test(url)) {
    return { shareText: "Verified credential: WWCC" };
  }
  if (url.includes("/api/v1/health")) return { status: "ok" };
  return {};
}

function stubFetch() {
  global.fetch = vi.fn(async (input: unknown) => {
    return {
      ok: true,
      status: 200,
      json: async () => routeBody(String(input)),
    } as Response;
  }) as unknown as typeof fetch;
}

// ─── Documented-form parsing ─────────────────────────────────

/** Placeholder → valid-looking value, keyed by the lowercased placeholder name. */
const PLACEHOLDER_VALUES: Record<string, string> = {
  id: "a1b2c3d4",
  needid: "a1b2c3d4",
  acceptanceid: "a1b2c3d4",
  contractid: "a1b2c3d4",
  notificationid: "a1b2c3d4",
  credentialid: "a1b2c3d4",
  userid: "a1b2c3d4",
  "contractid-or-acceptanceid": "a1b2c3d4",
  "name-or-id": "Sarah",
  name: "Sarah",
  message: "hello there",
  text: "hello there",
  action: "waves",
  question: "how do I post a need",
  suburb: "Woy Woy",
  number: "0412 345 678",
  query: "gardening",
  page: "dashboard",
  key: "location",
  value: "Woy Woy",
  reason: "changed my mind",
  signature: "John Smith",
  rating: "9",
  comment: "Great work",
  n: "5",
  iterations: "5",
  category: "needs",
  channel: "general",
  title: "Garden help",
  platform: "instagram",
  url: "https://instagram.com/you",
  skill: "gardening",
  path: "home/needs",
  cmds: "notifications; activity",
  command: "dm",
};

/** Per-command overrides where a placeholder's meaning is command-specific. */
const ARG_OVERRIDES: Record<string, Record<string, string>> = {
  channel: { name: "general" },
  skill: { name: "gardening" },
  theme: { name: "cyberpunk" },
  setname: { name: "John Smith" },
  "lab-run": { name: "morning" },
  "lab-script": { name: "morning" },
  alias: { name: "d" },
  unalias: { name: "d" },
  macro: { name: "morning" },
  "lab-post": { number: "1" },
  replay: { number: "3" },
  phone: { number: "0412 345 678" },
};

/** "agree|decline", "on|off", "submit|agree" — documented either/or tokens. */
const ALTERNATION = /^[a-z][a-z-]*(\|[a-z][a-z-]*)+$/;

/** Quote-aware tokenizer: "John Smith" stays one argument. */
function tokenize(input: string): string[] {
  const tokens: string[] = [];
  const re = /"([^"]*)"|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(input))) tokens.push(m[1] ?? m[2]);
  return tokens;
}

/** All documented forms of a command: every ` or ` usage variant + the example. */
function documentedForms(command: TerminalCommand): string[] {
  const forms = command.usage
    .split(/\s+or\s+/i)
    .map((f) => f.trim())
    .filter(Boolean);
  const example = command.example.trim();
  if (example && !forms.includes(example)) forms.push(example);
  return forms;
}

function parseForm(form: string, commandName: string): { cmd: string; args: string[] } {
  const substituted = form
    .replace(
      /<([^>]+)>|\[([^\]]+)\]/g,
      (_whole, angle: string | undefined, square: string | undefined) => {
        // [optional] arguments are dropped — the primary form must work without them.
        if (square !== undefined) return "";
        const key = (angle ?? "").toLowerCase();
        const perCommand = ARG_OVERRIDES[commandName]?.[key];
        if (perCommand !== undefined) return perCommand;
        return PLACEHOLDER_VALUES[key] ?? "a1b2c3d4";
      }
    )
    .replace(/\s+/g, " ")
    .trim();
  const tokens = tokenize(substituted.replace(/^\//, ""));
  const cmd = (tokens.shift() ?? "").toLowerCase();
  const args = tokens.map((t) => (ALTERNATION.test(t) ? t.split("|")[0] : t));
  return { cmd, args };
}

interface FormCase {
  name: string;
  form: string;
  cmd: string;
  args: string[];
}

const CASES: FormCase[] = COMMANDS.flatMap((command) =>
  documentedForms(command).map((form) => {
    const { cmd, args } = parseForm(form, command.name);
    return { name: command.name, form, cmd, args };
  })
);

// ─── Own-handler evidence ────────────────────────────────────
// What proves the command's own handler ran (and not a parent fallback).
// RegExp values are matched against addSys texts / fetch URLs / router pushes.

interface Evidence {
  sys?: RegExp;
  fetch?: RegExp;
  fetchBody?: { url: RegExp; body: Record<string, unknown> };
  wizard?: boolean;
  router?: RegExp;
  session?: boolean;
  activeContext?: boolean;
  forbidSys?: RegExp[];
}

const EVIDENCE: Record<string, Evidence | ((form: string) => Evidence)> = {
  help: { sys: /Welcome to the Relay|Advanced Relay Commands/ },
  dm: { activeContext: true },
  chat: (form) => (form.includes("[") ? { sys: /Available channels/ } : { activeContext: true }),
  channel: { activeContext: true },
  users: { sys: /Found 1 member/ },
  profile: { router: /\/profile\/p2/ },
  id: { sys: /Profile ID/ },
  who: { sys: /user\(s\) online/ },
  clear: { sys: /screen cleared/ },
  friend: { sys: /now your friend/ },
  unfriend: { sys: /removed from friends/ },
  friends: { sys: /Sarah/ },
  block: { sys: /blocked/ },
  unblock: { sys: /unblocked/ },
  blocks: { sys: /Sarah/ },
  staff: { sys: /staff channel/ },
  ban: { sys: /not yet implemented/ },
  whoami: { sys: /Profile ID/ },
  stats: { sys: /Your Stats/ },
  reputation: { sys: /Reputation/ },
  skills: { sys: /Plumbing/ },
  credentials: { sys: /No credentials yet|Your Credentials/ },
  needs: { sys: /📋 Needs/, fetch: /\/api\/v1\/needs/ },
  need: { router: /\/needs\/a1b2c3d4/ },
  post: { wizard: true },
  accept: { sys: /Interest expressed/, fetch: /\/api\/v1\/acceptances$/ },
  repost: { sys: /reposted/ },
  recommended: { sys: /Recommended For You/ },
  interests: { sys: /[Ii]nterests/ },
  select: { sys: /Interest selected|Contract formed/ },
  decline: { sys: /Interest declined/, fetch: /\/api\/v1\/acceptances\/a1b2c3d4$/ },
  "mark-complete": { sys: /Marked complete|Deal Complete/ },
  contracts: { sys: /Your Contracts/ },
  contract: { router: /\/contracts\/a1b2c3d4/ },
  sign: { sys: /Contract Signed/ },
  complete: { sys: /Marked complete|Deal Complete/ },
  cancel: {
    sys: /Contract cancelled/,
    fetchBody: { url: /\/cancel$/, body: { cancelReason: "Cancelled via Relay" } },
  },
  "request-cancel": { sys: /Cancellation requested/ },
  "respond-cancel": {
    sys: /Cancellation approved/,
    fetchBody: { url: /\/respond-cancel$/, body: { agree: true } },
  },
  remind: { sys: /Reminder sent/ },
  terms: { sys: /Terms (proposed|submitted|agreed)/ },
  escalate: { sys: /escalated to dispute/ },
  reviews: { sys: /Your Reputation/ },
  review: (form) => (form.trim() === "/review" ? { wizard: true } : { sys: /Review submitted/ }),
  notifications: { sys: /No notifications|🔔 Notifications/ },
  read: { sys: /Marked as read/ },
  readall: { sys: /All notifications marked as read/ },
  activity: { sys: /No recent activity|Recent Activity/ },
  pros: { sys: /pros/i },
  search: { sys: /Results for "gardening"/ },
  skill: { sys: /Skill: "gardening"/ },
  nearby: { sys: /Nearby Needs/ },
  lab: { sys: /🧪 Personal Lab/ },
  commands: { sys: /Available Commands/ },
  whatis: { sys: /Usage:/ },
  goto: { router: /\/dashboard/ },
  history: { sys: /Command History/ },
  replay: { sys: /Replaying: \/needs/ },
  undo: { sys: /[Uu]ndo/ },
  benchmark: { sys: /Benchmark Results/ },
  tutorial: { wizard: true },
  tips: { sys: /💡 Tip:/ },
  me: { fetch: /\/api\/v1\/terminal\/messages$/ },
  exit: { router: /\/dashboard/ },
  setbio: { sys: /Bio updated/ },
  setname: { sys: /Name updated/ },
  location: { sys: /Location updated/ },
  addskill: { sys: /Skill "gardening" added/ },
  removeskill: { sys: /Skill "gardening" removed/ },
  phone: { sys: /Mobile saved/ },
  directory: { sys: /Directory listing enabled/ },
  link: { sys: /Linked instagram/ },
  unlink: { sys: /Unlinked instagram/ },
  "need-edit": { wizard: true },
  "need-close": (form) => (/\sconfirm/.test(form) ? { sys: /archived/ } : { sys: /confirm/ }),
  "need-delete": (form) => (/\sconfirm/.test(form) ? { sys: /deleted/ } : { sys: /confirm/ }),
  "credential-add": { wizard: true },
  "credential-list": { fetch: /\/api\/v1\/profiles\/me\/credentials/ },
  "credential-share": { sys: /Verified credential: WWCC/ },
  "credential-delete": { sys: /Credential deleted/ },
  "admin-stats": { sys: /Admin Dashboard/ },
  "admin-users": { sys: /Users \(/ },
  "admin-verifications": { sys: /No pending verifications|Pending Verifications/ },
  "admin-verify": { sys: /Credential verified/ },
  "admin-reject": { sys: /Credential rejected/ },
  "admin-force-cancel": { sys: /force-cancelled/ },
  "admin-contracts": { sys: /No escalated cancellation|Escalated Cancellations/ },
  "admin-msg": { sys: /Message sent/ },
  "admin-announce": { sys: /Announcement sent/ },
  "lab-draft": { sys: /Draft saved: "Garden help"/ },
  "lab-drafts": { sys: /seed draft/ },
  "lab-post": { wizard: true },
  "lab-note": { sys: /Note saved/ },
  "lab-notes": { sys: /Notes:/ },
  "lab-want": { sys: /added to want-list/ },
  "lab-wants": { sys: /kayak/ },
  "lab-script": { sys: /Script "morning" saved/ },
  "lab-scripts": { sys: /morning/ },
  "lab-run": { sys: /Running "morning"/ },
  "lab-clear": { sys: /Lab cleared/ },
  ls: { sys: /📁/ },
  cd: { sys: /📁/, session: true },
  cat: { router: /\/needs\/a1b2c3d4/ },
  pwd: { sys: /📁/ },
  set: { sys: /\$location = "Woy Woy"/ },
  unset: { sys: /\$location removed/ },
  env: { sys: /No environment variables|Environment:/ },
  alias: { sys: /Alias: \/d →/ },
  unalias: { sys: /Alias \/d removed/ },
  macro: { sys: /Macro: \/morning →/ },
  ask: { sys: /🤖 Agent/ },
  status: { sys: /Level/ },
  theme: { sys: /Theme changed to "cyberpunk"/ },
  settings: { sys: /⚙️ Settings/ },
  voice: { sys: /Voice input/ },
};

/** Fallback outputs a subcommand family must never produce for its own forms. */
function familyForbids(name: string): RegExp[] {
  if (name.startsWith("lab-")) return [/🧪 Personal Lab/];
  if (name.startsWith("credential-")) return [/Usage: \/credential </];
  if (name.startsWith("admin-")) return [/Usage: \/admin </, /Admin only\./];
  return [];
}

/** "/admin <verb>" and "/credential <verb>" are documented forms, not registry tokens. */
const SUBCOMMAND_PARENTS = new Set(["admin", "credential"]);

interface Probe {
  result: HandlerResult;
  sys: { text: string; type?: string }[];
  fetches: { url: string; method: string; body: unknown }[];
  ctx: HandlerContext;
}

async function runForm(testCase: FormCase): Promise<Probe> {
  const ctx = makeCtx();
  const result = await dispatchCommand(testCase.cmd, testCase.args, ctx);
  const sys = vi
    .mocked(ctx.addSys)
    .mock.calls.map(([text, type]) => ({ text: String(text), type: type as string | undefined }));
  const fetches = vi.mocked(global.fetch).mock.calls.map(([input, init]) => {
    const i = init as { method?: string; body?: string } | undefined;
    let body: unknown;
    if (i?.body) {
      try {
        body = JSON.parse(i.body);
      } catch {
        body = i.body;
      }
    }
    return { url: String(input), method: i?.method ?? "GET", body };
  });
  return { result, sys, fetches, ctx };
}

function sysText(ctx: HandlerContext): string {
  return vi
    .mocked(ctx.addSys)
    .mock.calls.map(([text]) => String(text))
    .join("\n");
}

function checkEvidence(name: string, form: string, probe: Probe): void {
  const spec = EVIDENCE[name];
  const ev = typeof spec === "function" ? spec(form) : spec;
  const label = `/${name} documented form \`${form}\``;

  for (const re of [...familyForbids(name), ...(ev?.forbidSys ?? [])]) {
    expect(
      probe.sys.some((s) => re.test(s.text)),
      `${label} produced the parent fallback output ${re} — its own handler did not run`
    ).toBe(false);
  }

  if (!ev) {
    // No specific evidence registered — require at least one observable effect.
    const observable =
      probe.sys.length > 0 ||
      probe.fetches.length > 0 ||
      vi.mocked(probe.ctx.setSession).mock.calls.length > 0 ||
      vi.mocked(probe.ctx.setWizard).mock.calls.length > 0 ||
      vi.mocked(probe.ctx.setActiveContext).mock.calls.length > 0 ||
      (probe.ctx.router.push as unknown as Mock).mock.calls.length > 0;
    expect(observable, `${label} produced no observable outcome`).toBe(true);
    return;
  }

  if (ev.sys) {
    expect(
      probe.sys.some((s) => ev.sys!.test(s.text)),
      `${label}: expected system output matching ${ev.sys}\nGot: ${
        probe.sys.map((s) => s.text).join(" | ") || "(none)"
      }`
    ).toBe(true);
  }
  if (ev.fetch) {
    expect(
      probe.fetches.some((f) => ev.fetch!.test(f.url)),
      `${label}: expected a fetch matching ${ev.fetch}\nGot: ${
        probe.fetches.map((f) => f.url).join(" | ") || "(none)"
      }`
    ).toBe(true);
  }
  if (ev.fetchBody) {
    const call = probe.fetches.find((f) => ev.fetchBody!.url.test(f.url));
    expect(call, `${label}: no fetch matching ${ev.fetchBody.url}`).toBeDefined();
    expect(call!.body, `${label}: unexpected request body`).toEqual(
      expect.objectContaining(ev.fetchBody.body)
    );
  }
  if (ev.wizard) {
    expect(
      vi.mocked(probe.ctx.setWizard).mock.calls.length,
      `${label}: expected the wizard to start`
    ).toBeGreaterThan(0);
  }
  if (ev.router) {
    expect(
      (probe.ctx.router.push as unknown as Mock).mock.calls.some(([p]) =>
        ev.router!.test(String(p))
      ),
      `${label}: expected navigation matching ${ev.router}`
    ).toBe(true);
  }
  if (ev.session) {
    expect(
      vi.mocked(probe.ctx.setSession).mock.calls.length,
      `${label}: expected a session update`
    ).toBeGreaterThan(0);
  }
  if (ev.activeContext) {
    expect(
      vi.mocked(probe.ctx.setActiveContext).mock.calls.length,
      `${label}: expected a context switch`
    ).toBeGreaterThan(0);
  }
}

// ─── Suite ───────────────────────────────────────────────────

describe("documented forms — execution guard", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    stubFetch();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  it("every registered command has an evidence expectation (no silent gaps)", () => {
    for (const command of COMMANDS) {
      expect(
        EVIDENCE[command.name],
        `/${command.name} has no evidence expectation — add one so its documented form is guarded`
      ).toBeDefined();
    }
  });

  it("every registered command's documented forms are exercised", () => {
    const covered = new Set(CASES.map((c) => c.name));
    for (const command of COMMANDS) {
      expect(covered.has(command.name), `/${command.name} produced no invocation`).toBe(true);
    }
  });

  it("every usage variant and example appears as a case", () => {
    for (const command of COMMANDS) {
      for (const form of documentedForms(command)) {
        expect(
          CASES.some((c) => c.name === command.name && c.form === form),
          `/${command.name} form \`${form}\` was not exercised`
        ).toBe(true);
      }
    }
  });

  it("parsed invocations contain no unsubstituted placeholders", () => {
    for (const c of CASES) {
      expect([c.cmd, ...c.args].join(" "), `/${c.name} form \`${c.form}\``).not.toMatch(/[<>]/);
    }
  });

  it.each(CASES)("/$name documented form `$form` runs its own handler", async (testCase) => {
    const probe = await runForm(testCase);

    expect(
      probe.result.handled,
      `/${testCase.name} form \`${testCase.form}\` returned handled:false — not wired in dispatch`
    ).toBe(true);

    expect(
      probe.sys.some((s) => /unknown command/i.test(s.text)),
      `/${testCase.name} form \`${testCase.form}\` emitted "Unknown command"`
    ).toBe(false);

    // No fuzzy fallback: the leading token must be a registry name/alias or a
    // documented subcommand parent.
    expect(
      resolveCommand(testCase.cmd) !== undefined || SUBCOMMAND_PARENTS.has(testCase.cmd),
      `/${testCase.name} form \`${testCase.form}\` starts with unregistered token "${testCase.cmd}"`
    ).toBe(true);

    checkEvidence(testCase.name, testCase.form, probe);
  });
});

// ─── /help coverage ──────────────────────────────────────────

const NON_ADMIN_CATEGORIES = [
  ...new Set(COMMANDS.filter((c) => !c.adminOnly).map((c) => c.category)),
];
const NON_ADMIN_IMPLEMENTED = COMMANDS.filter((c) => c.implemented && !c.adminOnly).map(
  (c) => c.name
);

/** Category help lines: "  /name, alias, alias   → description". */
function parseCategoryHelp(text: string): string[] {
  return [...text.matchAll(/^ {2}\/([a-z0-9-]+)/gm)].map((m) => m[1]);
}

/** Advanced help lines: "     /name|alias|alias   → description". */
function parseAdvancedHelp(text: string): string[] {
  return [...text.matchAll(/^ {5}\/([a-z0-9-]+)/gm)].map((m) => m[1]);
}

describe("/help mentions every non-admin command exactly once", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    stubFetch();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  it.each(NON_ADMIN_CATEGORIES)("/help %s is not empty", async (category) => {
    const ctx = makeCtx({ isAdmin: false });
    const result = await dispatchCommand("help", [category], ctx);
    expect(result.handled).toBe(true);
    const listed = parseCategoryHelp(sysText(ctx));
    expect(listed.length, `/help ${category} listed no commands`).toBeGreaterThan(0);
  });

  it("every non-admin command appears in exactly one category", async () => {
    const counts = new Map<string, number>();
    for (const category of NON_ADMIN_CATEGORIES) {
      const ctx = makeCtx({ isAdmin: false });
      await dispatchCommand("help", [category], ctx);
      for (const name of parseCategoryHelp(sysText(ctx))) {
        counts.set(name, (counts.get(name) ?? 0) + 1);
      }
    }
    for (const name of NON_ADMIN_IMPLEMENTED) {
      expect(
        counts.get(name) ?? 0,
        `/${name} should be mentioned in exactly one /help category`
      ).toBe(1);
    }
    for (const [name] of counts) {
      expect(
        NON_ADMIN_IMPLEMENTED,
        `/help listed /${name}, which is not a non-admin implemented command`
      ).toContain(name);
    }
  });

  it("/help advanced mentions every non-admin command exactly once", async () => {
    const ctx = makeCtx({ isAdmin: false });
    const result = await dispatchCommand("help", ["advanced"], ctx);
    expect(result.handled).toBe(true);
    const listed = parseAdvancedHelp(sysText(ctx));
    for (const name of NON_ADMIN_IMPLEMENTED) {
      const count = listed.filter((l) => l === name).length;
      expect(count, `/${name} should appear exactly once in /help advanced`).toBe(1);
    }
    expect(listed.length).toBe(NON_ADMIN_IMPLEMENTED.length);
  });
});

// ─── Tutorial safe-commands source guard ─────────────────────

describe("tutorial steps are never swallowed by the wizard safe-commands gate", () => {
  const clientSource = readFileSync("src/app/(app)/relay/_components/terminal-client.tsx", "utf8");
  const wizardSource = readFileSync("src/app/(app)/relay/_components/terminal-wizard.ts", "utf8");

  const safeBlock = clientSource.match(/const safeCommands = new Set\(\[([\s\S]*?)\]\)/);
  const safeTokens = safeBlock ? [...safeBlock[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]) : [];
  const tutorialChecks = [...wizardSource.matchAll(/check:\s*"([^"]+)"/g)].map((m) => m[1]);

  it("extracts the safe-commands block and the tutorial checks (guard the guard)", () => {
    expect(safeBlock, "safeCommands block not found in terminal-client.tsx").toBeTruthy();
    expect(safeTokens.length).toBeGreaterThanOrEqual(20);
    expect(tutorialChecks.length).toBeGreaterThanOrEqual(5);
  });

  it.each(tutorialChecks.map((c) => [c] as const))(
    "tutorial check /%s is in the wizard safe-commands block",
    (check) => {
      expect(
        safeTokens,
        `TUTORIAL_STEPS check "${check}" is not in the wizard safe-commands block — ` +
          `the wizard would swallow the very command the tutorial asks for`
      ).toContain(check);
    }
  );

  it.each(tutorialChecks.map((c) => [c] as const))(
    "tutorial check /%s resolves to a registered command",
    (check) => {
      expect(
        resolveCommand(check),
        `tutorial check "${check}" is not a registry token`
      ).toBeDefined();
    }
  );
});

// ─── Aliases ─────────────────────────────────────────────────

const IMPLEMENTED = COMMANDS.filter((c) => c.implemented);
const ALIAS_ROWS = IMPLEMENTED.flatMap((c) => c.aliases.map((a) => [c.name, a] as const));

describe("aliases resolve to their own command and /whatis works for each", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    stubFetch();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  it.each(ALIAS_ROWS)("/%s alias '%s' resolves and /whatis explains it", async (name, alias) => {
    expect(resolveCommand(alias)?.name, `alias '${alias}' does not resolve to /${name}`).toBe(name);
    const ctx = makeCtx();
    const result = await dispatchCommand("whatis", [alias], ctx);
    expect(result.handled).toBe(true);
    const text = sysText(ctx);
    expect(text, `/whatis ${alias} did not describe /${name}`).toContain(`/${name}`);
    expect(text, `/whatis ${alias} did not include usage`).toContain("Usage:");
  });
});
