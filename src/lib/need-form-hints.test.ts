import { describe, expect, it } from "vitest";

import { needFormHints } from "./need-form-hints";

describe("needFormHints", () => {
  it("falls back to the generic copy when nothing is selected", () => {
    const hints = needFormHints(null, undefined);
    expect(hints.title).toContain("Help move a sofa");
    expect(hints.offer).toContain("Two hours of gardening, or $40");
  });

  it("speaks giveaway when the giveaway chip is picked", () => {
    const hints = needFormHints("nothing", "item");
    expect(hints.title).toContain("Free lemon tree");
    expect(hints.description).toContain("pickup");
    expect(hints.offer).toContain("Free —");
  });

  it("never suggests a sofa move on a giveaway", () => {
    const hints = needFormHints("nothing", "service");
    expect(hints.title).not.toContain("sofa");
    expect(hints.description).not.toContain("what needs doing");
  });

  it("adapts to a service request", () => {
    const hints = needFormHints("service", "money");
    expect(hints.title).toContain("leaky tap");
    expect(hints.offer).toContain("$40 cash");
  });

  it("adapts to an item request", () => {
    const hints = needFormHints("item", "item");
    expect(hints.title).toContain("second-hand fridge");
    expect(hints.offer).toContain("Weber BBQ");
  });

  it("adapts to a money request with a terms nudge", () => {
    const hints = needFormHints("money", "service");
    expect(hints.title).toContain("$150");
    expect(hints.description).toContain("Clear terms");
  });

  it("keeps the selected need side but the default offer when the offer is unknown", () => {
    const hints = needFormHints("service", undefined);
    expect(hints.title).toContain("leaky tap");
    expect(hints.offer).toContain("Two hours of gardening, or $40");
  });
});
