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
