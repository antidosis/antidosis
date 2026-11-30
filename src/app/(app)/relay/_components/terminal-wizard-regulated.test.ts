import { describe, expect, it } from "vitest";

import { REGULATED_DECLARATION_TICK } from "@/lib/regulated-work";

import type { WizardData } from "./terminal-session";
import { getPrompt, getSteps } from "./terminal-wizard";

function postReviewPrompt(data: WizardData): string {
  const steps = getSteps("post", data);
  const reviewIdx = steps.findIndex((s) => s.type === "review");
  return getPrompt("post", reviewIdx, data);
}

const basePost: WizardData = {
  postMode: "quick",
  title: "Help moving a sofa",
  description: "One sofa, ground floor to first floor, Saturday morning.",
  offerType: "money",
  offerDescription: "$40 cash",
  locationName: "woy_woy_2256",
};

describe("post wizard regulated-work declaration", () => {
  it("shows the declaration when the title names regulated work", () => {
    const prompt = postReviewPrompt({ ...basePost, title: "Need a babysitter this Friday night" });
    expect(prompt).toContain("Regulated work");
    expect(prompt).toContain("Working With Children Check");
    expect(prompt).toContain(REGULATED_DECLARATION_TICK);
    expect(prompt).toContain("/yes confirms this declaration");
  });

  it("detects regulated work from required skills in detailed mode", () => {
    const prompt = postReviewPrompt({
      ...basePost,
      postMode: "detailed",
      requiredSkills: ["Aged care"],
    });
    expect(prompt).toContain("Regulated work");
    expect(prompt).toContain("criminal history check");
    expect(prompt).toContain(REGULATED_DECLARATION_TICK);
  });

  it("stays silent for ordinary needs", () => {
    const prompt = postReviewPrompt(basePost);
    expect(prompt).not.toContain("Regulated work");
    expect(prompt).not.toContain(REGULATED_DECLARATION_TICK);
  });
});
