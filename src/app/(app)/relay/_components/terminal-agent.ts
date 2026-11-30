/**
 * Terminal Agent & NLP Layer
 * ==========================
 * Natural language intent parsing + contextual response engine.
 * No LLM — fast, deterministic, offline-capable rule-based system.
 */

import type { ApiAcceptance, ApiContract, ApiNeed, ApiNotification } from "@/lib/api-types";

// ─── Intent Classification ───────────────────────────────────

export type Intent =
  | "CREATE_NEED"
  | "SEARCH"
  | "BROWSE"
  | "DM"
  | "SIGN_CONTRACT"
  | "COMPLETE_DEAL"
  | "REMIND"
  | "CANCEL"
  | "HELP"
  | "STATS"
  | "ACTIVITY"
  | "WHOAMI"
  | "NOTIFICATIONS"
  | "PROFILE"
  | "PROS"
  | "REVIEW"
  | "ASK_AGENT"
  | "POST_REVIEW"
  | "VIEW_CONTRACT"
  | "ACCEPT_NEED"
  | "UNKNOWN";

interface ParsedIntent {
  intent: Intent;
  args: Record<string, string>;
  confidence: number;
}

const INTENT_PATTERNS: { intent: Intent; patterns: RegExp[]; weight: number }[] = [
  {
    intent: "CREATE_NEED",
    patterns: [
      /^i need\b/i,
      /^i want\b/i,
      /^looking for\b/i,
      /^post a need/i,
      /^create a need/i,
      /^new need/i,
      /^help me find/i,
      /^can someone/i,
    ],
    weight: 1.0,
  },
  {
    intent: "SEARCH",
    patterns: [
      /^search\b/i,
      /^find\b/i,
      /^look for\b/i,
      /^show me\b/i,
      /^where (is|are)\b/i,
      /^do you have\b/i,
    ],
    weight: 0.9,
  },
  {
    intent: "BROWSE",
    patterns: [
      /^browse\b/i,
      /^what'?s available/i,
      /^what can i find/i,
      /^open needs/i,
      /^show needs/i,
      /^list needs/i,
    ],
    weight: 0.9,
  },
  {
    intent: "DM",
    patterns: [
      /^message\b/i,
      /^text\b/i,
      /^dm\b/i,
      /^send (a )?message/i,
      /^tell\s+\w+/i,
      /^ask\s+\w+/i,
      /^contact\b/i,
      /^reach out/i,
    ],
    weight: 0.9,
  },
  {
    intent: "SIGN_CONTRACT",
    patterns: [/^sign\b/i, /^agree to\b/i, /^approve\b/i, /^confirm (the )?contract/i, /^i agree/i],
    weight: 0.85,
  },
  {
    intent: "COMPLETE_DEAL",
    patterns: [
      /^complete\b/i,
      /^finish\b/i,
      /^done\b/i,
      /^mark (as )?complete/i,
      /^mark (it )?done/i,
      /^we'?re done/i,
      /^finished\b/i,
    ],
    weight: 0.85,
  },
  {
    intent: "REMIND",
    patterns: [/^remind\b/i, /^nudge\b/i, /^poke\b/i, /^send a reminder/i, /^follow up/i],
    weight: 0.8,
  },
  {
    intent: "CANCEL",
    patterns: [/^cancel\b/i, /^abort\b/i, /^stop\b/i, /^withdraw\b/i, /^call off/i],
    weight: 0.8,
  },
  {
    intent: "HELP",
    patterns: [
      /^help\b/i,
      /^how do( |')i\b/i,
      /^how (to|does)\b/i,
      /^what (is|are|does)\b/i,
      /^guide\b/i,
      /^tutorial\b/i,
      /^explain\b/i,
      /^i don'?t understand/i,
      /^confused/i,
    ],
    weight: 0.9,
  },
  {
    intent: "STATS",
    patterns: [
      /^stats\b/i,
      /^my stats/i,
      /^dashboard\b/i,
      /^how am i doing/i,
      /^my activity/i,
      /^my progress/i,
      /^overview\b/i,
    ],
    weight: 0.85,
  },
  {
    intent: "ACTIVITY",
    patterns: [
      /^activity\b/i,
      /^what'?s new/i,
      /^what'?s happening/i,
      /^recent/i,
      /^feed\b/i,
      /^updates\b/i,
      /^news\b/i,
    ],
    weight: 0.8,
  },
  {
    intent: "WHOAMI",
    patterns: [/^who am i/i, /^my profile/i, /^about me/i, /^my info/i, /^my details/i],
    weight: 0.9,
  },
  {
    intent: "NOTIFICATIONS",
    patterns: [
      /^notifications?\b/i,
      /^inbox\b/i,
      /^messages?\b/i,
      /^alerts?\b/i,
      /^what did i miss/i,
      /^anything new for me/i,
    ],
    weight: 0.85,
  },
  {
    intent: "PROFILE",
    patterns: [/^profile\b/i, /^who is\b/i, /^view\b/i, /^show me\s+\w+/i, /^look up\b/i],
    weight: 0.8,
  },
  {
    intent: "PROS",
    patterns: [
      /^pros\b/i,
      /^experts\b/i,
      /^verified\b/i,
      /^who can help/i,
      /^who is good at/i,
      /^find a pro/i,
    ],
    weight: 0.8,
  },
  {
    intent: "REVIEW",
    patterns: [/^review\b/i, /^rate\b/i, /^leave (a )?review/i, /^feedback\b/i, /^how was/i],
    weight: 0.8,
  },
  {
    intent: "VIEW_CONTRACT",
    patterns: [
      /^view (the )?contract/i,
      /^show (the )?contract/i,
      /^contract\b/i,
      /^my contracts/i,
      /^deal\b/i,
      /^agreement\b/i,
    ],
    weight: 0.8,
  },
  {
    intent: "ACCEPT_NEED",
    patterns: [
      /^accept\b/i,
      /^i('m| am) interested/i,
      /^i can help/i,
      /^i can do/i,
      /^apply\b/i,
      /^express interest/i,
    ],
    weight: 0.8,
  },
  {
    intent: "ASK_AGENT",
    patterns: [
      /^ask\b/i,
      /^what should/i,
      /^what do you think/i,
      /^advice\b/i,
      /^suggest\b/i,
      /^recommend\b/i,
      /^tip\b/i,
    ],
    weight: 0.75,
  },
];

// ─── Call-out drafting (mesh-net style need posting) ────────
//
// On a real mesh net you don't fill in a form — you key the mic and say what
// you need and what you're offering. parseCallOut turns that kind of plain
// broadcast ("I need a plumber in Gosford, offering $80") into a structured
// need draft. The Relay pre-fills the post wizard with it: complete drafts go
// straight to the review step, incomplete ones continue conversationally from
// the first missing field.

export interface CallOutDraft {
  title: string;
  description: string;
  offerType: "service" | "item" | "money";
  offerDescription?: string;
  offerValue?: string;
  locationName?: string;
  /** Inferred exchange mode (valid EXCHANGE_MODES value), when recognisable. */
  needCategory?: string;
}

const CALL_OUT_TRIGGER = /^(?:i need|i want|looking for|help me find|can someone|need)\b/i;

/** Markers that split "what I need" from "what I offer". */
const OFFER_MARKER =
  /\b(?:in return|in exchange|i can offer|i'll offer|i can pay|i'll pay|willing to pay|offering|to swap|to trade|for trade)\b/i;

/** "for $80" / "for 80 bucks" also introduces an offer. */
const FOR_PRICE_MARKER = /\bfor\s+(?=\$?\d)/i;

function titleFrom(needPart: string): string {
  const words = needPart.trim().split(/\s+/).slice(0, 10);
  const title = words.join(" ").replace(/[,.!?]+$/, "");
  return title.length > 60 ? title.slice(0, 57).trimEnd() + "…" : title;
}

/**
 * Offer-side classification. Order matters: money is unambiguous, service
 * signals beat possession ("shout out to my 5k followers" is a service, not
 * a good — "my" alone must never win), and goods are the last resort.
 */
const MONEY_SIGNALS = /\$|\bpay\b|\bcash\b|\bbucks?\b|\bdollars?\b|\baud\b/i;

const SERVICE_SIGNALS =
  /\b(shout ?outs?|shoutouts?|promos?|promote|promotion|exposure|followers?|audience|sponsored|lessons?|tutor(?:ing)?|teach(?:ing)?|coach(?:ing)?|mentor(?:ing)?|fix(?:ing)?|repairs?|repairing|cleaning|mowing|mow|lawn care|gardening|design(?:ing)?|building|website|photography|photos?|videography|editing|dog walk(?:ing)?|pet sit(?:ting)?|babysit(?:ting)?|cooking|chef|drive|driving|deliver(?:y|ing)?|moving|handyman|plumbing|electrical|painting|assembly|install(?:ing|ation)?|haircut|barber|massage|training|instruction|review(?:ing)? your|content creation)\b/i;

const ITEM_SIGNALS = /\bmy\b|\bswap\b|\btrade\b|\bi have\b|\bi(?:'ll| will) give\b/i;

function inferOfferType(offerText: string): "service" | "item" | "money" {
  if (MONEY_SIGNALS.test(offerText)) return "money";
  if (SERVICE_SIGNALS.test(offerText)) return "service";
  if (ITEM_SIGNALS.test(offerText)) return "item";
  // Ambiguous offers default to service — misclassifying a service as goods
  // (the old "my" bug) is far worse than the reverse.
  return "service";
}

/**
 * Need-side exchange-mode inference. First match wins, so specific modes
 * (promotion, care) are checked before broad ones (creative, community).
 * Values must stay valid EXCHANGE_MODES keys.
 */
const CATEGORY_RULES: [RegExp, string][] = [
  [
    /\b(shout ?outs?|shoutouts?|promos?|promote|promotion|exposure|followers?|audience|sponsored|influencer)\b/i,
    "promotion",
  ],
  [
    /\b(babysit(?:ting)?|child ?care|kids?|children|elderly|aged care|disability|carer|care for|social visit)\b/i,
    "care-support",
  ],
  [/\b(lift|ride|drive me|pick me up|drop me|car ?pool)\b/i, "rideshare"],
  [
    /\b(errands?|deliver(?:y)?|pick (?:up|something)|drop off|collect|grab (?:me|a))\b/i,
    "errands-delivery",
  ],
  [/\b(borrow|lend|loan)\b/i, "borrow-lend"],
  [/\b(rent(?:al)?|hire|lease)\b/i, "money-for-hire"],
  [
    /\b(tutor(?:ing)?|teach(?:ing)?|lessons?|learn(?:ing)?|mentor(?:ing)?|coach(?:ing)?)\b/i,
    "learning-mentoring",
  ],
  [/\b(give ?away|free(?:bies)?|gratis)\b/i, "free-giveaway"],
  [/\b(volunteer(?:ing)?|community|charity|neighbou?rs?)\b/i, "community-help"],
  [
    /\b(design|logo|art(?:work)?|music|photography|photos?|video|creative|draw(?:ing)?|paint(?:ing)?|mix(?:ing)?)\b/i,
    "creative",
  ],
];

function inferNeedCategory(needText: string): string | undefined {
  for (const [pattern, mode] of CATEGORY_RULES) {
    if (pattern.test(needText)) return mode;
  }
  return undefined;
}

export function parseCallOut(
  text: string,
  suburbs: { name: string; formatted: string }[]
): CallOutDraft | null {
  const trimmed = text.trim();
  if (!CALL_OUT_TRIGGER.test(trimmed)) return null;

  // Split the broadcast into need / offer halves at the first offer marker.
  const markerMatch = trimmed.match(OFFER_MARKER) ?? trimmed.match(FOR_PRICE_MARKER);
  const needPart = markerMatch ? trimmed.slice(0, markerMatch.index).trim() : trimmed;
  let offerPart = markerMatch
    ? trimmed.slice((markerMatch.index ?? 0) + markerMatch[0].length).trim()
    : "";

  // Location: longest suburb name mentioned anywhere in the broadcast wins.
  const lower = trimmed.toLowerCase();
  const location = [...suburbs]
    .sort((a, b) => b.name.length - a.name.length)
    .find((s) => lower.includes(s.name.toLowerCase()));

  // Strip the location out of the offer text so "offering $80 in Gosford"
  // doesn't read as part of the offer description.
  if (location && offerPart) {
    offerPart = offerPart
      .replace(
        new RegExp(
          `\\b(?:in|at|near|around)?\\s*${location.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`,
          "ig"
        ),
        ""
      )
      .replace(/\s{2,}/g, " ")
      .trim();
  }

  // The need text with the trigger phrase and location stripped.
  const needCore = needPart
    .replace(CALL_OUT_TRIGGER, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (needCore.length < 4) return null;

  // A dollar value only counts with explicit money context — "5k followers"
  // is an audience size, not a price.
  const valueMatch =
    trimmed.match(/\$(\d+(?:\.\d{1,2})?)/) ??
    trimmed.match(/\b(\d+(?:\.\d{1,2})?)\s*(?:dollars|bucks|aud)\b/i);

  return {
    title: titleFrom(needCore),
    description: trimmed,
    offerType: offerPart ? inferOfferType(offerPart) : "money",
    offerDescription: offerPart || undefined,
    offerValue: offerPart ? valueMatch?.[1] : undefined,
    locationName: location?.formatted ?? location?.name,
    needCategory: inferNeedCategory(needCore),
  };
}

export function parseIntent(input: string): ParsedIntent {
  const text = input.trim();

  // Check for explicit command prefix
  if (text.startsWith("/")) {
    const cmd = text.slice(1).split(" ")[0].toLowerCase();
    const intentMap: Record<string, Intent> = {
      post: "CREATE_NEED",
      needs: "BROWSE",
      need: "BROWSE",
      dm: "DM",
      msg: "DM",
      message: "DM",
      sign: "SIGN_CONTRACT",
      complete: "COMPLETE_DEAL",
      remind: "REMIND",
      cancel: "CANCEL",
      help: "HELP",
      stats: "STATS",
      dashboard: "STATS",
      activity: "ACTIVITY",
      whoami: "WHOAMI",
      notifications: "NOTIFICATIONS",
      profile: "PROFILE",
      pros: "PROS",
      review: "REVIEW",
      contract: "VIEW_CONTRACT",
      contracts: "VIEW_CONTRACT",
      accept: "ACCEPT_NEED",
      ask: "ASK_AGENT",
      search: "SEARCH",
      find: "SEARCH",
    };
    const intent = intentMap[cmd] || "UNKNOWN";
    const args = extractArgs(text);
    return { intent, args, confidence: 1.0 };
  }

  // NLP pattern matching
  let bestIntent: Intent = "UNKNOWN";
  let bestConfidence = 0;

  for (const { intent, patterns, weight } of INTENT_PATTERNS) {
    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match) {
        const confidence = weight * (match[0].length / text.length);
        if (confidence > bestConfidence) {
          bestConfidence = confidence;
          bestIntent = intent;
        }
      }
    }
  }

  const args = extractArgs(text);
  return { intent: bestIntent, args, confidence: bestConfidence };
}

function extractArgs(text: string): Record<string, string> {
  const args: Record<string, string> = {};

  // Extract quoted strings
  const quotes = text.match(/"([^"]*)"/g);
  if (quotes) {
    args.quoted = quotes.map((q) => q.slice(1, -1)).join(" ");
  }

  // Extract names (capitalized words after "to", "with", "from")
  const nameMatch = text.match(/(?:to|with|from|about|for)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/);
  if (nameMatch) args.name = nameMatch[1];

  // Extract IDs (UUID-like patterns)
  const idMatch = text.match(/([a-f0-9]{8})/i);
  if (idMatch) args.id = idMatch[1];

  // Extract dollar amounts
  const moneyMatch = text.match(/\$?(\d+(?:\.\d{2})?)/);
  if (moneyMatch) args.value = moneyMatch[1];

  // Extract everything after first verb as description
  const descMatch = text.match(/(?:need|want|looking for|offer|have)\s+(.+)/i);
  if (descMatch) args.description = descMatch[1];

  return args;
}

// ─── Agent Response Engine ───────────────────────────────────

interface UserContext {
  myProfile: { id: string; ratingAvg: number | null; ratingCount: number | null } | null;
  notifications: ApiNotification[];
  contracts: ApiContract[];
  needs: ApiNeed[];
  acceptances: ApiAcceptance[];
  unreadDmCount: number;
  pendingSignatures: ApiContract[];
  pendingCompletions: ApiContract[];
  pendingReviews: ApiContract[];
}

export async function generateAgentResponse(
  question: string,
  context: UserContext
): Promise<string> {
  const q = question.toLowerCase();

  // Pending actions awareness
  if (q.includes("what should i do") || q.includes("what do i need") || q.includes("pending")) {
    return buildPendingActionsResponse(context);
  }

  // Contract help
  if (q.includes("contract") && (q.includes("how") || q.includes("what"))) {
    if (q.includes("sign")) {
      return `📖 Signing a Contract\n\n  When both parties agree on terms, you sign with your typed full name.\n  This creates a legal record of the agreement.\n\n  → /sign <contractId> to sign\n  → /contract <id> to review terms first`;
    }
    if (q.includes("cancel")) {
      return `📖 Cancelling a Contract\n\n  Before terms are locked: /cancel <id> (unilateral)\n  After terms are locked: /request-cancel <id> <reason> (needs mutual agreement)\n\n  If the other party declines, you can /escalate to admin.`;
    }
    return `📖 Contracts bind both parties to agreed terms.\n\n  1. Express interest: /accept <needId>\n  2. Poster selects you → contract created\n  3. Both write & submit terms\n  4. Both agree → terms lock\n  5. Both sign → contract active\n  6. Both mark complete → deal done\n\n  View yours: /contracts`;
  }

  // Need help
  if (q.includes("need") && (q.includes("how") || q.includes("post") || q.includes("create"))) {
    return `📖 Posting a Need\n\n  /post launches an interactive wizard. You'll need:\n  • A clear title and description\n  • What you're offering in return\n  • Your location (Central Coast only)\n  • Optional: skills needed, deadline, contract requirement\n\n  Tips:\n  • Specific needs get more responses\n  • Adding a value estimate helps people gauge fairness\n  • Verification helps others assess your profile`;
  }

  // Rating/reputation help
  if (q.includes("rating") || q.includes("reputation") || q.includes("review")) {
    return `⭐ Reputation on Antidosis\n\n  Your rating is calculated from reviews after completed deals.\n  It's a 1-10 scale shown as stars.\n\n  How to improve:\n  • Complete deals and leave reviews (/review)\n  • Be responsive to messages\n  • Get verified credentials (/credential add)\n\n  Current: ${context.myProfile?.ratingAvg ? `${context.myProfile.ratingAvg}/10 (${context.myProfile.ratingCount} reviews)` : "No ratings yet"}`;
  }

  // Verification help
  if (q.includes("verify") || q.includes("credential") || q.includes("badge")) {
    return `🛡️ Verification\n\n  Upload credentials to prove your skills:\n  → /credential add\n\n  Supported types: license, qualification, certification,\n  WWCC, insurance, business registration, and more.\n\n  Verified credentials show a ✅ on your profile.`;
  }

  // Verification status help
  if (q.includes("pro") || q.includes("premium") || q.includes("subscription")) {
    return `🛡️ Verified Membership\n\n  There are no paid tiers — everything is free.\n\n  Verified members get:\n  • Visibility in search and the directory\n  • Trust badge on your profile\n\n  To get verified:\n  • Upload ID (/credential add) and verify your mobile (/phone)\n\n  → /whoami to check your status`;
  }

  // Messaging help
  if (q.includes("message") || q.includes("dm") || q.includes("chat")) {
    return `💬 Messaging\n\n  Direct messages are private conversations:\n  → /dm <name> <message> — start a chat\n  → /dm threads — see all your conversations\n  → @mention in channels to ping someone\n\n  You can also message from any need:\n  → /need <id> → click message poster`;
  }

  // Discovery help
  if (q.includes("find") || q.includes("search") || q.includes("browse")) {
    return `🔍 Finding Opportunities\n\n  /needs — browse all open needs\n  /recommended — needs matching your skills\n  /nearby — local needs\n  /pros — browse verified professionals\n  /search <query> — search across everything\n  /skill <name> — find by specific skill`;
  }

  // Generic help fallback
  return `🤖 I'm here to help! Here are some things you can ask:\n\n  • "How do I post a need?"\n  • "What contracts need my attention?"\n  • "How does signing work?"\n  • "How do I improve my rating?"\n  • "What are Pro benefits?"\n\n  Or browse commands: /help for basics, /help advanced for everything.`;
}

function buildPendingActionsResponse(context: UserContext): string {
  const parts: string[] = [];

  if (context.pendingSignatures.length > 0) {
    parts.push(
      `  📝 ${context.pendingSignatures.length} contract${context.pendingSignatures.length > 1 ? "s" : ""} waiting for your signature:` +
        context.pendingSignatures
          .map((c) => `\n     • ${c.need?.title || "Contract"} → /sign ${c.id.slice(0, 8)}`)
          .join("")
    );
  }

  if (context.pendingCompletions.length > 0) {
    parts.push(
      `  ✅ ${context.pendingCompletions.length} deal${context.pendingCompletions.length > 1 ? "s" : ""} waiting for completion:` +
        context.pendingCompletions
          .map((c) => `\n     • ${c.need?.title || "Deal"} → /complete ${c.id.slice(0, 8)}`)
          .join("")
    );
  }

  if (context.pendingReviews.length > 0) {
    parts.push(
      `  ⭐ ${context.pendingReviews.length} review${context.pendingReviews.length > 1 ? "s" : ""} pending:` +
        context.pendingReviews
          .map((r) => `\n     • ${r.need?.title || "Deal"} → /review ${r.id.slice(0, 8)}`)
          .join("")
    );
  }

  if (context.unreadDmCount > 0) {
    parts.push(
      `  💬 ${context.unreadDmCount} unread DM${context.unreadDmCount > 1 ? "s" : ""} → /dm threads`
    );
  }

  const unreadNotifs = context.notifications.filter((n) => !n.read).length;
  if (unreadNotifs > 0) {
    parts.push(
      `  🔴 ${unreadNotifs} unread notification${unreadNotifs > 1 ? "s" : ""} → /notifications`
    );
  }

  if (parts.length === 0) {
    return `🤖 You're all caught up! 🎉\n\n  No pending actions right now.\n\n  💡 Want to stay busy?\n     • /recommended — needs matching your skills\n     • /activity — see what's happening\n     • /post — create a new need`;
  }

  return `🤖 Here's what needs your attention:\n\n${parts.join("\n\n")}`;
}

// ─── Contextual Suggestions ──────────────────────────────────

export function getContextualSuggestion(context: UserContext): string | null {
  if (context.pendingSignatures.length > 0) {
    const c = context.pendingSignatures[0];
    return `📝 You have a contract waiting for signature: /sign ${c.id.slice(0, 8)}`;
  }
  if (context.pendingCompletions.length > 0) {
    const c = context.pendingCompletions[0];
    return `✅ Mark a deal complete: /complete ${c.id.slice(0, 8)}`;
  }
  if (context.pendingReviews.length > 0) {
    const r = context.pendingReviews[0];
    return `⭐ Leave a review: /review ${r.id.slice(0, 8)}`;
  }
  if (context.unreadDmCount > 0) {
    return `💬 ${context.unreadDmCount} unread message${context.unreadDmCount > 1 ? "s" : ""} → /dm threads`;
  }
  const unreadNotifs = context.notifications.filter((n) => !n.read).length;
  if (unreadNotifs > 0) {
    return `🔔 ${unreadNotifs} unread notification${unreadNotifs > 1 ? "s" : ""} → /notifications`;
  }
  return null;
}
