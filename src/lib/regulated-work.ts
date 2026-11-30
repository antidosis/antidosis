/**
 * Regulated work — professions that involve children or vulnerable people.
 *
 * A self-declared "I hold a WWCC" checkbox is not good enough for this work:
 * publishing one of these directory specialties requires a matching credential
 * that an admin has actually verified. The gate lives in
 * /api/v1/profiles/me/specialties (POST) — this module is the single source of
 * truth for which professions are regulated and which credential types satisfy
 * them.
 *
 * Terms §10 tells members to ask for these checks; this is the enforcement
 * side of that promise for the directory.
 */

export type RegulatedCredentialType = "wwcc" | "criminal_history";

export interface RegulatedRequirement {
  /** Credential types that satisfy the gate (any one, verified). */
  credentialTypes: RegulatedCredentialType[];
  /** Who the work involves — used in user-facing messages. */
  audience: string;
}

export const REGULATED_PROFESSIONS: Record<string, RegulatedRequirement> = {
  babysitter: { credentialTypes: ["wwcc"], audience: "children" },
  tutor: { credentialTypes: ["wwcc"], audience: "children" },
  kids_entertainer: { credentialTypes: ["wwcc"], audience: "children" },
  aged_care: { credentialTypes: ["criminal_history", "wwcc"], audience: "older people" },
  disability_support: {
    credentialTypes: ["criminal_history", "wwcc"],
    audience: "people with disability",
  },
};

export function regulatedRequirement(profession: string): RegulatedRequirement | null {
  return REGULATED_PROFESSIONS[profession] ?? null;
}

export function isRegulatedProfession(profession: string): boolean {
  return profession in REGULATED_PROFESSIONS;
}

export function credentialTypeLabel(type: RegulatedCredentialType): string {
  return type === "wwcc" ? "Working With Children Check" : "criminal history check";
}

/** Human sentence for the gate error / UI hint. */
export function regulatedRequirementMessage(
  professionLabel: string,
  requirement: RegulatedRequirement
): string {
  const checks = requirement.credentialTypes.map(credentialTypeLabel).join(" or ");
  return `${professionLabel} listings involve work with ${requirement.audience} — a verified ${checks} is required before this specialty can go live. Add it in Trust & ID; we review documents within a day.`;
}

/**
 * Needs-side detection. The directory gate works on the specialty key itself;
 * a need has no specialty field, so we match the same professions against the
 * need's title and required skills (deliberately not the free-text
 * description, which is too noisy — same posture as regulated-trades.ts).
 * This drives the declaration shown before posting; enforcement stays
 * server-side.
 */
const REGULATED_WORK_PATTERNS: Record<string, RegExp[]> = {
  babysitter: [/\bbabysit/i, /\bnanny\b/i, /\bchild\s?care/i, /\bchildminding\b/i],
  tutor: [/\btutor/i, /\bhomework\s?help/i],
  kids_entertainer: [
    /\bkids?'?\s?entertainer/i,
    /\bchildren'?s?\s?entertainer/i,
    /\bparty\s?entertainer/i,
    /\bface\s?paint/i,
    /\bballoon\s?(twist|artist)/i,
  ],
  aged_care: [/\baged\s?care/i, /\belderly\s?care/i, /\baged\s?carer\b/i],
  disability_support: [/\bdisability\s?support/i, /\bsupport\s?worker\b/i, /\bndis\b/i],
};

export interface RegulatedWorkMatch {
  /** Key into REGULATED_PROFESSIONS, e.g. "babysitter". */
  profession: string;
  requirement: RegulatedRequirement;
}

/** The first regulated profession named by the need's title or skills, if any. */
export function detectRegulatedWork(input: {
  title: string;
  skills: string[];
}): RegulatedWorkMatch | null {
  const haystacks = [input.title, ...input.skills];
  for (const [profession, patterns] of Object.entries(REGULATED_WORK_PATTERNS)) {
    if (haystacks.some((text) => patterns.some((p) => p.test(text)))) {
      return { profession, requirement: REGULATED_PROFESSIONS[profession]! };
    }
  }
  return null;
}

/**
 * The exact tick-a-box sentence for the regulated-work declaration, shared by
 * the web post form and the Relay post wizard. Changing it here changes both.
 */
export const REGULATED_DECLARATION_TICK =
  "I declare that I hold (or will verify before offering this service) the required credential, and I understand that providing false declarations leads to removal and possible lifetime ban.";

/** Lead-in sentence for the declaration box: what the work involves and which check satisfies it. */
export function regulatedDeclarationSummary(
  professionLabel: string,
  requirement: RegulatedRequirement
): string {
  const checks = requirement.credentialTypes.map(credentialTypeLabel).join(" or ");
  return `${professionLabel} needs involve work with ${requirement.audience}. Anyone offering this service must hold a verified ${checks} — posting or fulfilling it without one is blocked.`;
}
