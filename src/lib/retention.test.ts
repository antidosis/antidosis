import { describe, expect, it } from "vitest";

import { COMMUNITY_ACTIVITY_DAYS, daysAgo, NOTIFICATION_INBOX_DAYS } from "./retention";

describe("daysAgo", () => {
  it("subtracts whole days from the reference date", () => {
    const from = new Date("2026-11-29T12:00:00.000Z");
    expect(daysAgo(30, from).toISOString()).toBe("2026-10-30T12:00:00.000Z");
    expect(daysAgo(0, from).toISOString()).toBe(from.toISOString());
  });

  it("defaults to now", () => {
    const before = Date.now();
    const result = daysAgo(1);
    const after = Date.now();
    expect(result.getTime()).toBeGreaterThanOrEqual(before - 24 * 60 * 60 * 1000);
    expect(result.getTime()).toBeLessThanOrEqual(after - 24 * 60 * 60 * 1000);
  });
});

describe("retention windows", () => {
  it("keeps community activity and inbox at 30 days", () => {
    expect(COMMUNITY_ACTIVITY_DAYS).toBe(30);
    expect(NOTIFICATION_INBOX_DAYS).toBe(30);
  });
});
