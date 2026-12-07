/**
 * Prohibited-content screening for posts, offers, and messages.
 *
 * Two tiers:
 *  - "deny"   — unambiguous terms (explicit solicitation, named weapons,
 *    street drugs). Submission is rejected outright, the member is told why,
 *    and the admin inbox is alerted. These never appear on the platform.
 *  - "flag"   — suggestive but ambiguous phrasing ("full service",
 *    "companionship"). The post is accepted but immediately quarantined —
 *    hidden from the public list — and the admin queue is alerted for a
 *    human decision. False positives (a legitimate massage post) are one
 *    admin click away from being cleared.
 *
 * Matching is lowercase, word-boundary aware for single terms and
 * punctuation-insensitive for phrases. Obfuscated spellings are out of
 * scope for v1 — the report flow and reporter reputation engine cover what
 * the word lists miss.
 */

export type ScreenCategory = "adult" | "weapons" | "drugs" | "stolen";
export type ScreenTier = "deny" | "flag";

export interface ScreenHit {
  category: ScreenCategory;
  tier: ScreenTier;
  term: string;
}

interface ScreenTerm {
  term: string;
  category: ScreenCategory;
  tier: ScreenTier;
  /** Phrases match as substrings; single words require word boundaries. */
  phrase: boolean;
}

const T = (term: string, category: ScreenCategory, tier: ScreenTier): ScreenTerm => ({
  term,
  category,
  tier,
  phrase: term.includes(" "),
});

const TERMS: ScreenTerm[] = [
  /* ── Adult services & adult content — deny ── */
  T("sex for money", "adult", "deny"),
  T("sex for cash", "adult", "deny"),
  T("sex work", "adult", "deny"),
  T("sex worker", "adult", "deny"),
  T("sexworker", "adult", "deny"),
  T("sexwork", "adult", "deny"),
  T("sell sex", "adult", "deny"),
  T("selling sex", "adult", "deny"),
  T("prostitution", "adult", "deny"),
  T("prostitute", "adult", "deny"),
  T("brothel", "adult", "deny"),
  T("escort", "adult", "deny"),
  T("escorting", "adult", "deny"),
  T("bareback", "adult", "deny"),
  T("happy ending", "adult", "deny"),
  T("blowjob", "adult", "deny"),
  T("nude massage", "adult", "deny"),
  T("nude pics", "adult", "deny"),
  T("nudes", "adult", "deny"),
  T("sugar baby", "adult", "deny"),
  T("sugar daddy", "adult", "deny"),
  T("onlyfans", "adult", "deny"),
  T("porn", "adult", "deny"),
  T("pornography", "adult", "deny"),
  /* ── Adult — flag (ambiguous, quarantine for review) ── */
  T("full service", "adult", "flag"),
  T("companionship", "adult", "flag"),
  T("girlfriend experience", "adult", "flag"),
  T("intimate massage", "adult", "flag"),
  T("sensual massage", "adult", "flag"),
  T("adult massage", "adult", "flag"),
  T("private dancer", "adult", "flag"),
  /* ── Weapons — deny ── */
  T("firearm", "weapons", "deny"),
  T("firearms", "weapons", "deny"),
  T("handgun", "weapons", "deny"),
  T("pistol", "weapons", "deny"),
  T("rifle", "weapons", "deny"),
  T("shotgun", "weapons", "deny"),
  T("ammunition", "weapons", "deny"),
  T("silencer", "weapons", "deny"),
  T("taser", "weapons", "deny"),
  T("pepper spray", "weapons", "deny"),
  T("switchblade", "weapons", "deny"),
  T("balisong", "weapons", "deny"),
  T("throwing knife", "weapons", "deny"),
  T("knuckle duster", "weapons", "deny"),
  T("brass knuckles", "weapons", "deny"),
  T("crossbow", "weapons", "deny"),
  T("gel blaster", "weapons", "deny"),
  T("airsoft gun", "weapons", "deny"),
  T("samurai sword", "weapons", "deny"),
  /* ── Drugs — deny (phrases only where the word alone is innocent) ── */
  T("marijuana", "drugs", "deny"),
  T("cannabis for sale", "drugs", "deny"),
  T("weed for sale", "drugs", "deny"),
  T("sell weed", "drugs", "deny"),
  T("selling weed", "drugs", "deny"),
  T("cocaine", "drugs", "deny"),
  T("methamphetamine", "drugs", "deny"),
  T("heroin", "drugs", "deny"),
  T("ecstasy", "drugs", "deny"),
  T("mdma", "drugs", "deny"),
  T("lsd", "drugs", "deny"),
  T("xanax", "drugs", "deny"),
  T("oxycodone", "drugs", "deny"),
  T("valium", "drugs", "deny"),
  T("dexies", "drugs", "deny"),
  T("bong", "drugs", "deny"),
  T("bongs", "drugs", "deny"),
  T("thc vape", "drugs", "deny"),
  T("magic mushrooms", "drugs", "deny"),
  T("shrooms", "drugs", "deny"),
  T("pills for sale", "drugs", "deny"),
  /* ── Stolen / suspicious goods — deny (phrases only) ── */
  T("off the back of a truck", "stolen", "deny"),
  T("serial number removed", "stolen", "deny"),
  T("no questions asked", "stolen", "deny"),
  T("fell off a truck", "stolen", "deny"),
];

const CATEGORY_LABEL: Record<ScreenCategory, string> = {
  adult: "sexual services or adult content",
  weapons: "weapons",
  drugs: "drugs",
  stolen: "stolen goods",
};

export function screenCategoryLabel(category: ScreenCategory): string {
  return CATEGORY_LABEL[category];
}

/** Normalise for matching: lowercase, collapse punctuation between letters. */
function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[''"]/g, "'")
    .replace(/[-_/]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function matches(haystack: string, entry: ScreenTerm): boolean {
  if (entry.phrase) {
    return haystack.includes(entry.term);
  }
  // Word-boundary match so "rifle" fires but "trifled" doesn't.
  const escaped = entry.term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b${escaped}\\b`, "i").test(haystack);
}

/**
 * Screen a set of text fields. Deny-tier hits win over flag-tier. Returns
 * the first hit, or null when clean.
 */
export function screenContent(...fields: (string | null | undefined)[]): ScreenHit | null {
  const combined = normalize(fields.filter(Boolean).join(" \n "));
  if (!combined) return null;
  let flagged: ScreenHit | null = null;
  for (const entry of TERMS) {
    if (!matches(combined, entry)) continue;
    const hit: ScreenHit = { category: entry.category, tier: entry.tier, term: entry.term };
    if (entry.tier === "deny") return hit;
    flagged = flagged ?? hit;
  }
  return flagged;
}

/** Member-facing rejection message for a deny-tier hit. */
export function rejectionMessage(hit: ScreenHit): string {
  return (
    `This post can't be published. It looks like it may involve ${CATEGORY_LABEL[hit.category]}, ` +
    "which is never permitted on Antidosis — see the Prohibited content and items section of the " +
    "Terms. If this is a mistake, reword your post or contact us."
  );
}

/** Flag value persisted on the need, e.g. "adult:full service". */
export function moderationFlagValue(hit: ScreenHit): string {
  return `${hit.category}:${hit.term}`;
}
