import { describe, expect, it } from "vitest";

import { needFormHints } from "./need-form-hints";

describe("needFormHints", () => {
  it("speaks community-ask when nothing is offered in return", () => {
    const hints = needFormHints("service", "nothing");
    expect(hints.title).toContain("move a couch");
    expect(hints.description).toContain("Genuine asks");
    expect(hints.offer).toContain("Nothing in return");
  });

  it("keeps ask copy regardless of the need side", () => {
    for (const needType of ["service", "item", null] as const) {
      const hints = needFormHints(needType, "nothing");
      expect(hints.title).toContain("move a couch");
      expect(hints.description).toContain("Genuine asks");
      expect(hints.offer).toContain("Nothing in return");
    }
  });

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

  it("suggests pickup-style copy for a giveaway of goods", () => {
    const hints = needFormHints("nothing", "item");
    expect(hints.offer).toContain("succulents");
    expect(hints.offer).toContain("pickup");
  });

  it("suggests service-style copy for a giveaway of a service", () => {
    const hints = needFormHints("nothing", "service");
    expect(hints.offer).toContain("free haircut");
    expect(hints.offer).toContain("guitar lessons");
    expect(hints.offer).not.toContain("succulents");
  });

  it("falls back to the goods giveaway hint for an unknown giveaway offer type", () => {
    expect(needFormHints("nothing", "money").offer).toContain("succulents");
    expect(needFormHints("nothing", undefined).offer).toContain("succulents");
  });

  it("covers the full hints matrix", () => {
    const matrix: Array<[Parameters<typeof needFormHints>[0], string | undefined, RegExp]> = [
      ["service", "service", /gardening/i],
      ["service", "item", /Weber BBQ/i],
      ["service", "money", /\$40 cash/i],
      ["item", "service", /gardening/i],
      ["item", "item", /Weber BBQ/i],
      ["item", "money", /\$40 cash/i],
      ["money", "service", /gardening/i],
      ["money", "item", /Weber BBQ/i],
      ["money", "money", /\$40 cash/i],
      ["nothing", "service", /haircut/i],
      ["nothing", "item", /succulents/i],
      ["service", "nothing", /Nothing in return/i],
      ["item", "nothing", /Nothing in return/i],
      [null, "nothing", /Nothing in return/i],
      [null, "service", /gardening/i],
      [null, "item", /Weber BBQ/i],
      [null, "money", /\$40 cash/i],
      [null, undefined, /Two hours of gardening, or \$40/i],
    ];
    for (const [needType, offerType, offerPattern] of matrix) {
      expect(needFormHints(needType, offerType).offer).toMatch(offerPattern);
    }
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
