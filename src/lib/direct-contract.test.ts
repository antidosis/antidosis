import { describe, expect, it } from "vitest";

import {
  contractTitle,
  DIRECT_AGREEMENT_NOTICE,
  DIRECT_AGREEMENT_PREAMBLE,
} from "./direct-contract";

describe("contractTitle", () => {
  it("prefers the need title for exchange contracts", () => {
    expect(
      contractTitle({ kind: "exchange", title: "ignored", need: { title: "Fix my fence" } })
    ).toBe("Fix my fence");
  });

  it("falls back to the contract title, then a generic label", () => {
    expect(contractTitle({ kind: "exchange", title: "Backup title", need: null })).toBe(
      "Backup title"
    );
    expect(contractTitle({ kind: "exchange", title: null, need: null })).toBe("Exchange agreement");
  });

  it("uses the custom title for direct agreements", () => {
    expect(contractTitle({ kind: "direct", title: "Website for local café" })).toBe(
      "Website for local café"
    );
    expect(contractTitle({ kind: "direct", title: null })).toBe("Direct agreement");
  });
});

describe("direct agreement copy", () => {
  it("states Antidosis is not a party and never holds funds", () => {
    for (const copy of [DIRECT_AGREEMENT_NOTICE, DIRECT_AGREEMENT_PREAMBLE]) {
      expect(copy).toMatch(/not a party/i);
    }
    expect(DIRECT_AGREEMENT_PREAMBLE).toMatch(/does not hold, transfer, or guarantee/i);
    expect(DIRECT_AGREEMENT_PREAMBLE).toMatch(/Australian Consumer Law/);
  });
});
