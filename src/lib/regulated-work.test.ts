import { describe, expect, it } from "vitest";

import {
  REGULATED_PROFESSIONS,
  credentialTypeLabel,
  isRegulatedProfession,
  regulatedRequirement,
  regulatedRequirementMessage,
} from "./regulated-work";

describe("regulated-work", () => {
  it("gates child-facing professions on a WWCC", () => {
    for (const profession of ["babysitter", "tutor", "kids_entertainer"]) {
      expect(isRegulatedProfession(profession)).toBe(true);
      expect(regulatedRequirement(profession)?.credentialTypes).toEqual(["wwcc"]);
    }
  });

  it("gates vulnerable-person professions on a criminal history check or WWCC", () => {
    for (const profession of ["aged_care", "disability_support"]) {
      expect(regulatedRequirement(profession)?.credentialTypes).toEqual([
        "criminal_history",
        "wwcc",
      ]);
    }
  });

  it("leaves ordinary professions unregulated", () => {
    for (const profession of ["plumber", "web_developer", "photographer", "not_a_real_key"]) {
      expect(isRegulatedProfession(profession)).toBe(false);
      expect(regulatedRequirement(profession)).toBeNull();
    }
  });

  it("every regulated entry names a valid credential type and audience", () => {
    for (const requirement of Object.values(REGULATED_PROFESSIONS)) {
      expect(requirement.credentialTypes.length).toBeGreaterThan(0);
      expect(requirement.audience.length).toBeGreaterThan(0);
      for (const type of requirement.credentialTypes) {
        expect(["wwcc", "criminal_history"]).toContain(type);
      }
    }
  });

  it("builds a member-facing message that names the check and the path", () => {
    const message = regulatedRequirementMessage("Babysitter", REGULATED_PROFESSIONS.babysitter!);
    expect(message).toContain("Babysitter");
    expect(message).toContain("children");
    expect(message).toContain("Working With Children Check");
    expect(message).toContain("Trust & ID");
  });

  it("labels both credential types", () => {
    expect(credentialTypeLabel("wwcc")).toBe("Working With Children Check");
    expect(credentialTypeLabel("criminal_history")).toBe("criminal history check");
  });
});
