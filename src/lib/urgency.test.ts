import { describe, expect, it } from "vitest";

import { getUrgencyLabel, getUrgencyTone, URGENT_CONTACT_MIN } from "./urgency";

describe("getUrgencyLabel", () => {
  it("labels the full 0–9 scale", () => {
    expect(getUrgencyLabel(0)).toBe("Whenever convenient");
    expect(getUrgencyLabel(1)).toBe("Flexible");
    expect(getUrgencyLabel(2)).toBe("Flexible");
    expect(getUrgencyLabel(3)).toBe("Soon");
    expect(getUrgencyLabel(4)).toBe("Soon");
    expect(getUrgencyLabel(5)).toBe("Medium urgency");
    expect(getUrgencyLabel(6)).toBe("Medium urgency");
    expect(getUrgencyLabel(7)).toBe("Urgent");
    expect(getUrgencyLabel(8)).toBe("Urgent");
    expect(getUrgencyLabel(9)).toBe("As soon as possible");
  });
});

describe("getUrgencyTone", () => {
  it("maps the scale to quiet/medium/urgent", () => {
    expect(getUrgencyTone(0)).toBe("quiet");
    expect(getUrgencyTone(4)).toBe("quiet");
    expect(getUrgencyTone(5)).toBe("medium");
    expect(getUrgencyTone(6)).toBe("medium");
    expect(getUrgencyTone(URGENT_CONTACT_MIN)).toBe("urgent");
    expect(getUrgencyTone(9)).toBe("urgent");
  });

  it("urgent threshold matches the contact-gate constant", () => {
    expect(getUrgencyTone(URGENT_CONTACT_MIN - 1)).not.toBe("urgent");
    expect(getUrgencyTone(URGENT_CONTACT_MIN)).toBe("urgent");
  });
});
