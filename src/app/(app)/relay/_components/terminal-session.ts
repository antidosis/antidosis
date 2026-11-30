/**
 * Terminal Session Persistence
 * ============================
 * Everything survives reload. Full state restoration for wizards,
 * environment variables, aliases, filesystem paths, lab data,
 * and settings.
 *
 * Gamification note: XP, badges and the daily streak are owned by the server
 * (Profile.xp + Profile.streakDays, computed badges on GET /api/v1/profiles/me).
 * The session only MIRRORS them so render code keeps working offline between
 * syncs.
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
  // Gamification (mirror of server state — see syncGamification)
  xp: number;
  badges: string[];
  /** Mirror of Profile.streakDays — account-wide, synced from profiles/me. */
  streakDays: number;
  /** Legacy field from the retired local streak; kept for stored-session compat. */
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
    // The streak is server-owned — nothing moves here; syncGamification
    // overwrites the mirror from profiles/me once the session is restored.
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

// ─── Gamification Mirror ─────────────────────────────────────
// XP, badges and the daily streak are awarded and stored server-side
// (Profile.xp + XpEvent + Profile.streakDays, badges computed on read). The
// session mirrors them for rendering; these helpers are the only way the
// mirror changes.

export interface ServerGamification {
  xp: number;
  badges: string[];
  /** Optional so older servers/tests without the field still type-check. */
  streakDays?: number;
}

/**
 * Overwrite the session mirror with the server's gamification state and
 * report which badges are additions, so the caller can celebrate them.
 * A missing streakDays leaves the mirrored streak untouched.
 */
export function syncGamification(
  session: TerminalSession,
  server: ServerGamification
): { session: TerminalSession; newBadges: string[] } {
  const newBadges = server.badges.filter((b) => !session.badges.includes(b));
  return {
    session: {
      ...session,
      xp: server.xp,
      badges: [...server.badges],
      streakDays: typeof server.streakDays === "number" ? server.streakDays : session.streakDays,
    },
    newBadges,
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
