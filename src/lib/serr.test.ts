import { describe, expect, it } from "vitest";

import {
  mostRecentSerrPeriod,
  serrPeriodsForYear,
  summarizeSellers,
  toSerrCsv,
  type SerrSeller,
} from "./serr";

const SELLER: SerrSeller = {
  profileId: "p1",
  fullName: "Jane Citizen",
  email: "jane@example.com",
  mobile: "+61400000000",
  abn: "12345678901",
  locationName: "Gosford",
  transactions: [
    {
      source: "contract",
      id: "t1",
      completedAt: new Date("2026-03-10T00:00:00.000Z"),
      needTitle: "Fix my fence",
      offerType: "money",
      cashAmountAud: 150,
    },
    {
      source: "acceptance",
      id: "t2",
      completedAt: new Date("2026-04-02T00:00:00.000Z"),
      needTitle: "Lemons for oranges",
      offerType: "item",
      cashAmountAud: 0,
    },
  ],
};

describe("serrPeriodsForYear", () => {
  it("returns the two statutory half-years", () => {
    const [h1, h2] = serrPeriodsForYear(2026);
    expect(h1.from.toISOString()).toBe("2026-01-01T00:00:00.000Z");
    expect(h1.to.toISOString()).toBe("2026-06-30T23:59:59.999Z");
    expect(h2.from.toISOString()).toBe("2026-07-01T00:00:00.000Z");
    expect(h2.to.toISOString()).toBe("2026-12-31T23:59:59.999Z");
  });
});

describe("mostRecentSerrPeriod", () => {
  it("returns H1 once the second half has started", () => {
    const period = mostRecentSerrPeriod(new Date("2026-08-15T00:00:00.000Z"));
    expect(period.label).toContain("2026 H1");
  });

  it("returns the previous year's H2 in the first half of the year", () => {
    const period = mostRecentSerrPeriod(new Date("2026-02-01T00:00:00.000Z"));
    expect(period.label).toContain("2025 H2");
  });

  it("treats 1 July exactly as the start of H2 (so the completed period is H1)", () => {
    const period = mostRecentSerrPeriod(new Date("2026-07-01T00:00:00.000Z"));
    expect(period.label).toContain("2026 H1");
  });
});

describe("summarizeSellers", () => {
  it("counts transactions, cash transactions and totals, sorted by cash desc", () => {
    const other: SerrSeller = {
      ...SELLER,
      profileId: "p2",
      fullName: "Bob",
      transactions: [
        {
          source: "contract",
          id: "t3",
          completedAt: new Date("2026-05-01T00:00:00.000Z"),
          needTitle: "Big job",
          offerType: "money",
          cashAmountAud: 900.555,
        },
      ],
    };
    const summaries = summarizeSellers([SELLER, other]);
    expect(summaries[0].profileId).toBe("p2");
    expect(summaries[0].totalCashAud).toBe(900.56);
    const jane = summaries.find((s) => s.profileId === "p1")!;
    expect(jane.transactionCount).toBe(2);
    expect(jane.cashTransactionCount).toBe(1);
    expect(jane.totalCashAud).toBe(150);
  });
});

describe("toSerrCsv", () => {
  it("emits one row per transaction with the statutory header", () => {
    const csv = toSerrCsv([SELLER]);
    const lines = csv.trim().split("\r\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain("Payee ABN");
    expect(lines[0]).toContain("Gross Consideration (AUD)");
    expect(lines[1]).toContain("12345678901");
    expect(lines[1]).toContain("2026-03-10");
    expect(lines[1]).toContain("150.00");
    expect(lines[2]).toContain("0.00");
  });

  it("escapes cells containing commas, quotes and newlines", () => {
    const tricky: SerrSeller = {
      ...SELLER,
      fullName: 'Smith, "Bob"\nJr',
      transactions: [{ ...SELLER.transactions[0], needTitle: 'Fence, "the good one"' }],
    };
    const csv = toSerrCsv([tricky]);
    // Rows are joined with \r\n; the embedded bare \n stays inside the quoted
    // cell, so splitting on \r\n still yields exactly header + one row.
    const lines = csv.trim().split("\r\n");
    expect(lines).toHaveLength(2);
    expect(csv).toContain('"Smith, ""Bob""\nJr"');
    expect(csv).toContain('"Fence, ""the good one"""');
  });

  it("renders missing payee fields as empty cells", () => {
    const sparse: SerrSeller = {
      ...SELLER,
      fullName: null,
      mobile: null,
      abn: null,
      locationName: null,
      transactions: [SELLER.transactions[0]],
    };
    const csv = toSerrCsv([sparse]);
    expect(csv).toContain(",Jane Citizen".replace("Jane Citizen", "") + ",");
    expect(csv).toMatch(/,,/);
  });
});
