import { describe, expect, it } from "vitest";

import { QUALIFICATION_SUGGESTIONS } from "./qualifications";

describe("QUALIFICATION_SUGGESTIONS", () => {
  it("has no duplicates", () => {
    expect(new Set(QUALIFICATION_SUGGESTIONS).size).toBe(QUALIFICATION_SUGGESTIONS.length);
  });

  it("every suggestion is a non-empty trimmed string", () => {
    for (const suggestion of QUALIFICATION_SUGGESTIONS) {
      expect(suggestion.length).toBeGreaterThan(2);
      expect(suggestion).toBe(suggestion.trim());
    }
  });

  it("covers the safety-critical credentials the platform gates on", () => {
    expect(QUALIFICATION_SUGGESTIONS).toContain("Working With Children Check");
    expect(QUALIFICATION_SUGGESTIONS).toContain("National Police Check");
    expect(QUALIFICATION_SUGGESTIONS).toContain("First Aid and CPR");
  });
});
