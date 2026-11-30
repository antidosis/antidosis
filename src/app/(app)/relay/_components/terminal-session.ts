/**
 * Terminal Session Persistence
 * ============================
 * Everything survives reload. Full state restoration for wizards,
 * environment variables, aliases, filesystem paths, lab data,
 * gamification, and settings.
 */

const SESSION_KEY = "antidosis_terminal_session_v2";

export interface LabDraft {
  title: string;
  description?: string;
  offerType?: string;
  offerDescription?: string;
  offerValue?: number;
  locationName?: string;
  needCategory?: string;
  requiredSkills?: string[];
  requiresContract?: boolean;
  deadline?: string;
  timeRange?: string;
  createdAt: string;
}

export interface LabNote {
  text: string;
  createdAt: string;
}

export type TerminalTheme = "default" | "cyberpunk" | "matrix" | "minimal" | "ocean";

export interface TerminalSettings {
  theme: TerminalTheme;
  compactMode: boolean;
  notifyDm: boolean;
  notifyMention: boolean;
  showAmbientStatus: boolean;
  showTypingIndicator: boolean;
  voiceEnabled: boolean;
  vimMode: boolean;
  commandProgression: boolean;
}

export interface TerminalSession {
  version: 2;
  userId: string;
  // Filesystem
  cwd: string;
  // Wizard
  wizard: WizardState | null;
  // Shell
  env: Record<string, string>;
  aliases: Record<string, string>;
  macros: Record<string, string[]>;
  history: string[];
  bookmarks: Record<string, string>;
  // Lab
  lab: {
    drafts: LabDraft[];
    notes: LabNote[];
    wants: string[];
    scripts: Record<string, string[]>;
    folders: string[];
  };
  // Gamification
  xp: number;
  badges: string[];
  streakDays: number;
  lastActiveDate: string;
  /** Welcome net demo has played for this member. */
  welcomeSeen?: boolean;
  // Settings
  settings: TerminalSettings;
  // Context
  lastViewed: {
    needId?: string;
    contractId?: string;
    userId?: string;
    channelId?: string;
  };
}

/** One selectable option persisted in wizard data (e.g. review deal choices). */
export interface WizardChoice {
  value: string;
  label: string;
}

/** Values a wizard step can hold — strings, flags, tag lists, or choice lists. */
export type WizardValue = string | number | boolean | string[] | WizardChoice[] | undefined;

export type WizardData = Record<string, WizardValue>;

export interface WizardState {
  type: "post" | "review" | "credential" | "tutorial" | "edit_need";
  step: number;
  data: WizardData;
  prompt: string;
}

function defaultSettings(): TerminalSettings {
  return {
    theme: "default",
    compactMode: false,
    notifyDm: true,
    notifyMention: true,
    showAmbientStatus: true,
    showTypingIndicator: true,
    voiceEnabled: false,
    vimMode: false,
    commandProgression: false,
  };
}

function defaultSession(userId: string): TerminalSession {
  const today = new Date().toISOString().split("T")[0];
  return {
    version: 2,
    userId,
    cwd: "/",
    wizard: null,
    env: {},
    aliases: {},
    macros: {},
    history: [],
    bookmarks: {},
    lab: {
      drafts: [],
      notes: [],
      wants: [],
      scripts: {},
      folders: [],
    },
    xp: 0,
    badges: [],
    streakDays: 0,
    lastActiveDate: today,
    settings: defaultSettings(),
    lastViewed: {},
  };
}

export function loadSession(userId: string): TerminalSession {
  try {
    const raw = localStorage.getItem(`${SESSION_KEY}_${userId}`);
    if (!raw) return defaultSession(userId);
    const parsed = JSON.parse(raw) as TerminalSession;
    if (parsed.version !== 2) return defaultSession(userId);
    // Merge with defaults for any missing fields (backward compat)
    const defaults = defaultSession(userId);
    const merged = {
      ...defaults,
      ...parsed,
      settings: { ...defaults.settings, ...parsed.settings },
      lab: { ...defaults.lab, ...parsed.lab },
      lastViewed: { ...defaults.lastViewed, ...parsed.lastViewed },
    };
    // First load of a new calendar day grants the daily-login XP and moves
    // the streak; addXp stamps lastActiveDate so repeat loads don't re-grant.
    const today = new Date().toISOString().split("T")[0];
    if (merged.lastActiveDate !== today) return addXp(merged, "daily_login");
    return merged;
  } catch {
    return defaultSession(userId);
  }
}

export function saveSession(session: TerminalSession): void {
  try {
    localStorage.setItem(`${SESSION_KEY}_${session.userId}`, JSON.stringify(session));
  } catch {
    // Storage full or unavailable
  }
}

// ─── XP & Gamification ───────────────────────────────────────

const XP_TABLE: Record<string, number> = {
  post_need: 50,
  complete_deal: 50,
  leave_review: 10,
  send_message: 1,
  daily_login: 10,
};

export function addXp(session: TerminalSession, action: keyof typeof XP_TABLE): TerminalSession {
  const gain = XP_TABLE[action] || 0;
  const today = new Date().toISOString().split("T")[0];
  let streak = session.streakDays;
  if (session.lastActiveDate !== today) {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yestStr = yesterday.toISOString().split("T")[0];
    streak = session.lastActiveDate === yestStr ? streak + 1 : 1;
  }
  const streakBonus = Math.min(streak, 7) * 2;
  const totalGain = gain + (action === "daily_login" ? streakBonus : 0);

  return {
    ...session,
    xp: session.xp + totalGain,
    streakDays: streak,
    lastActiveDate: today,
  };
}

export function getLevel(xp: number): { level: number; title: string; nextThreshold: number } {
  const thresholds = [
    0, 100, 300, 600, 1000, 1500, 2100, 2800, 3600, 4500, 5500, 6600, 7800, 9100, 10500, 12000,
    13600, 15300, 17100, 19000,
  ];
  let level = 1;
  for (let i = 0; i < thresholds.length; i++) {
    if (xp >= thresholds[i]) level = i + 1;
    else break;
  }
  const titles = [
    "Newcomer",
    "Seedling",
    "Trader",
    "Regular",
    "Dealmaker",
    "Connector",
    "Pillar",
    "Veteran",
    "Master",
    "Legend",
    "Grandmaster",
    "Oracle",
    "Titan",
    "Immortal",
    "Demigod",
    "Avatar",
    "Cosmic",
    "Eternal",
    "Transcendent",
    "Omnipotent",
  ];
  const next = thresholds[level] ?? thresholds[thresholds.length - 1] * 2;
  return { level, title: titles[level - 1] ?? "Beyond", nextThreshold: next };
}

export function checkBadges(
  session: TerminalSession,
  stats: {
    needsPosted: number;
    dealsCompleted: number;
    reviewsReceived: number;
    ratingAvg: number | null;
    isVerified: boolean;
  }
): string[] {
  const newBadges: string[] = [];
  const has = (b: string) => session.badges.includes(b);
  const award = (b: string) => {
    if (!has(b)) newBadges.push(b);
  };

  if (stats.needsPosted >= 1) award("🌱 Seedling");
  if (stats.dealsCompleted >= 5) award("🤝 Dealmaker");
  if (stats.dealsCompleted >= 20) award("🏆 Centurion");
  if (stats.reviewsReceived >= 5) award("⭐ Critic");
  if (stats.ratingAvg && stats.ratingAvg >= 9 && stats.dealsCompleted >= 5) award("🏅 Trusted");
  if (stats.isVerified) award("🛡️ Verified");
  if (session.streakDays >= 7) award("🔥 Streak Starter");
  if (session.streakDays >= 30) award("⚡ Streak Master");

  return newBadges;
}

interface BadgeProfile {
  jobsCompleted: number;
  ratingAvg: number | null;
  isVerified: boolean;
}

export async function refreshBadges(
  session: TerminalSession,
  profile: BadgeProfile | null
): Promise<{ session: TerminalSession; newBadges: string[] }> {
  const [needsRes, meRes] = await Promise.all([
    fetch("/api/v1/needs/mine").then((r) => (r.ok ? r.json() : [])),
    fetch("/api/v1/profiles/me").then((r) => (r.ok ? r.json() : null)),
  ]);
  // /api/v1/needs/mine returns a bare array; /api/v1/profiles/me returns the
  // profile with a reviewsReceived include (capped at 10 — plenty for the
  // 5-received Critic threshold).
  const needs = Array.isArray(needsRes) ? needsRes : [];
  const reviewsReceived = Array.isArray(meRes?.reviewsReceived) ? meRes.reviewsReceived.length : 0;

  const stats = {
    needsPosted: needs.length,
    dealsCompleted: profile?.jobsCompleted || 0,
    reviewsReceived,
    ratingAvg: profile?.ratingAvg ?? null,
    isVerified: profile?.isVerified || false,
  };

  const newBadges = checkBadges(session, stats);
  if (newBadges.length === 0) return { session, newBadges: [] };

  const updatedSession = {
    ...session,
    badges: [...session.badges, ...newBadges],
  };

  return { session: updatedSession, newBadges };
}

// ─── Alias Resolution ────────────────────────────────────────

const MAX_ALIAS_DEPTH = 10;

export function resolveAlias(session: TerminalSession, input: string, depth = 0): string {
  if (depth > MAX_ALIAS_DEPTH) return input;
  const text = input.trim();
  if (!text.startsWith("/")) return input;
  // Alias names are stored lowercase — normalize the lookup to match.
  const cmd = text.slice(1).split(" ")[0].toLowerCase();
  const alias = session.aliases[cmd];
  if (!alias) return input;
  const args = text.slice(1 + cmd.length).trim();
  const resolved = args ? `/${alias} ${args}` : `/${alias}`;
  return resolveAlias(session, resolved, depth + 1);
}

export function resolveMacro(session: TerminalSession, input: string): string[] | null {
  const text = input.trim();
  if (!text.startsWith("/")) return null;
  // Macro names are stored lowercase — normalize the lookup to match.
  const cmd = text.slice(1).split(" ")[0].toLowerCase();
  const macro = session.macros[cmd];
  if (!macro) return null;
  return macro;
}
