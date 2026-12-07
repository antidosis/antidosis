import { describe, it, expect } from "vitest";

import {
  deriveNeedOffers,
  formatOfferValue,
  MAX_OFFER_LINES,
  primaryOfferFields,
  stripOfferValues,
} from "./need-offers";

const LEGACY = {
  offerType: "service",
  offerDescription: "Two hours of gardening",
  offerValue: 80,
};

describe("deriveNeedOffers", () => {
  it("parses stored offer lines and preserves ranges", () => {
    const lines = deriveNeedOffers(
      [
        { type: "service", description: "SEO audit", valueLow: 150, valueHigh: 300 },
        { type: "money", description: "$200 cash", valueLow: 200, valueHigh: null },
      ],
      LEGACY
    );
    expect(lines).toHaveLength(2);
    expect(lines[0]).toEqual({
      type: "service",
      description: "SEO audit",
      valueLow: 150,
      valueHigh: 300,
    });
    expect(lines[1].type).toBe("money");
  });

  it("returns an empty list for a stored empty array (community ask)", () => {
    expect(deriveNeedOffers([], LEGACY)).toEqual([]);
  });

  it("falls back to the legacy single offer when the column is null", () => {
    expect(deriveNeedOffers(null, LEGACY)).toEqual([
      { type: "service", description: "Two hours of gardening", valueLow: 80, valueHigh: null },
    ]);
    expect(deriveNeedOffers(undefined, LEGACY)).toHaveLength(1);
  });

  it("drops malformed entries and clamps to the max line count", () => {
    const raw = Array.from({ length: MAX_OFFER_LINES + 2 }, (_, i) => ({
      type: "service",
      description: `Offer ${i}`,
    }));
    raw.push({ type: "oops" } as unknown as { type: string; description: string });
    raw.push("not-an-object" as unknown as { type: string; description: string });
    const lines = deriveNeedOffers(raw, LEGACY);
    expect(lines).toHaveLength(MAX_OFFER_LINES);
    expect(lines[0].description).toBe("Offer 0");
  });

  it("coerces an invalid line type to service and normalises bad ranges", () => {
    const lines = deriveNeedOffers(
      [
        { type: "banana", description: "Mystery", valueLow: 100, valueHigh: 50 },
        { type: "money", description: "Cash", valueHigh: 250 },
      ],
      LEGACY
    );
    expect(lines[0].type).toBe("service");
    expect(lines[0].valueHigh).toBeNull();
    expect(lines[1].valueLow).toBeNull();
    expect(lines[1].valueHigh).toBe(250);
  });
});

describe("primaryOfferFields", () => {
  it("mirrors the first line into the legacy columns", () => {
    expect(
      primaryOfferFields([
        { type: "money", description: "$200 cash", valueLow: 200, valueHigh: null },
        { type: "service", description: "SEO audit", valueLow: 150, valueHigh: 300 },
      ])
    ).toEqual({ offerType: "money", offerDescription: "$200 cash", offerValue: 200 });
  });

  it("returns null for an empty or missing list", () => {
    expect(primaryOfferFields([])).toBeNull();
    expect(primaryOfferFields(null)).toBeNull();
    expect(primaryOfferFields(undefined)).toBeNull();
  });
});

describe("formatOfferValue", () => {
  it("formats ranges, singles and blanks", () => {
    expect(
      formatOfferValue({ type: "service", description: "x", valueLow: 150, valueHigh: 300 })
    ).toBe("$150–300");
    expect(
      formatOfferValue({ type: "money", description: "x", valueLow: 200, valueHigh: 200 })
    ).toBe("≈$200");
    expect(
      formatOfferValue({ type: "service", description: "x", valueLow: null, valueHigh: null })
    ).toBe("");
  });
});

describe("stripOfferValues", () => {
  it("nulls every value while keeping the lines", () => {
    const stripped = stripOfferValues([
      { type: "service", description: "SEO audit", valueLow: 150, valueHigh: 300 },
      { type: "money", description: "$200", valueLow: 200, valueHigh: null },
    ]);
    expect(stripped).toEqual([
      { type: "service", description: "SEO audit", valueLow: null, valueHigh: null },
      { type: "money", description: "$200", valueLow: null, valueHigh: null },
    ]);
  });
});
