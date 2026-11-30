import { describe, expect, it } from "vitest";

import {
  REGULATED_DECLARATION_TICK,
  REGULATED_PROFESSIONS,
  credentialTypeLabel,
  detectRegulatedWork,
  isRegulatedProfession,
  regulatedDeclarationSummary,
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

describe("detectRegulatedWork", () => {
  it("detects child-facing work from the title", () => {
    expect(
      detectRegulatedWork({ title: "Need a babysitter this Friday", skills: [] })?.profession
    ).toBe("babysitter");
    expect(detectRegulatedWork({ title: "Maths tutor for year 8", skills: [] })?.profession).toBe(
      "tutor"
    );
  });

  it("detects regulated work from required skills", () => {
    const match = detectRegulatedWork({ title: "Weekend help", skills: ["Aged Care"] });
    expect(match?.profession).toBe("aged_care");
    expect(match?.requirement.credentialTypes).toContain("criminal_history");
  });

  it("detects disability support and kids entertainers", () => {
    expect(
      detectRegulatedWork({ title: "NDIS support worker for outings", skills: [] })?.profession
    ).toBe("disability_support");
    expect(
      detectRegulatedWork({ title: "Face painting for a birthday", skills: [] })?.profession
    ).toBe("kids_entertainer");
  });

  it("returns null for ordinary needs", () => {
    expect(detectRegulatedWork({ title: "Help moving furniture", skills: ["Lifting"] })).toBeNull();
    expect(detectRegulatedWork({ title: "Mow my lawn", skills: [] })).toBeNull();
  });

  it("every pattern key is a regulated profession", () => {
    for (const profession of [
      "babysitter",
      "tutor",
      "kids_entertainer",
      "aged_care",
      "disability_support",
    ]) {
      expect(isRegulatedProfession(profession)).toBe(true);
    }
  });
});

describe("regulated declaration copy", () => {
  it("keeps the exact declaration sentence stable (shared web + Relay)", () => {
    expect(REGULATED_DECLARATION_TICK).toBe(
      "I declare that I hold (or will verify before offering this service) the required credential, and I understand that providing false declarations leads to removal and possible lifetime ban."
    );
  });

  it("summarises what is required and that posting without it is blocked", () => {
    const summary = regulatedDeclarationSummary("Babysitter", REGULATED_PROFESSIONS.babysitter!);
    expect(summary).toContain("Babysitter");
    expect(summary).toContain("children");
    expect(summary).toContain("Working With Children Check");
    expect(summary).toContain("blocked");
  });
});
