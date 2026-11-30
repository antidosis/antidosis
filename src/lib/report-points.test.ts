import { describe, it, expect, vi, beforeEach } from "vitest";

import {
  applyReportOutcome,
  clampReportScore,
  reportScoreDelta,
  scoreAfterOutcome,
  REPORT_SCORE_CAP,
  REPORT_SCORE_FLOOR,
} from "./report-points";

const mockFindUnique = vi.fn();
const mockUpdate = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    profile: {
      findUnique: (...args: unknown[]) => mockFindUnique(...args),
      update: (...args: unknown[]) => mockUpdate(...args),
    },
  },
}));

describe("report-points math", () => {
  it("awards +2 for upheld and -2 for dismissed", () => {
    expect(reportScoreDelta("upheld")).toBe(2);
    expect(reportScoreDelta("dismissed")).toBe(-2);
  });

  it("clamps to the floor and cap", () => {
    expect(clampReportScore(REPORT_SCORE_FLOOR - 5)).toBe(REPORT_SCORE_FLOOR);
    expect(clampReportScore(REPORT_SCORE_CAP + 5)).toBe(REPORT_SCORE_CAP);
    expect(clampReportScore(0)).toBe(0);
  });

  it("never lets a score sink below the floor", () => {
    expect(scoreAfterOutcome(REPORT_SCORE_FLOOR, "dismissed")).toBe(REPORT_SCORE_FLOOR);
    expect(scoreAfterOutcome(REPORT_SCORE_FLOOR + 1, "dismissed")).toBe(REPORT_SCORE_FLOOR);
  });

  it("never lets a score rise above the cap", () => {
    expect(scoreAfterOutcome(REPORT_SCORE_CAP, "upheld")).toBe(REPORT_SCORE_CAP);
    expect(scoreAfterOutcome(REPORT_SCORE_CAP - 1, "upheld")).toBe(REPORT_SCORE_CAP);
  });

  it("applies the delta within bounds", () => {
    expect(scoreAfterOutcome(0, "upheld")).toBe(2);
    expect(scoreAfterOutcome(0, "dismissed")).toBe(-2);
    expect(scoreAfterOutcome(10, "upheld")).toBe(12);
    expect(scoreAfterOutcome(-4, "dismissed")).toBe(-6);
  });
});

describe("applyReportOutcome", () => {
  beforeEach(() => vi.clearAllMocks());

  it("persists the clamped score and reports the delta", async () => {
    mockFindUnique.mockResolvedValue({ reportScore: 4 });

    const result = await applyReportOutcome("reporter-1", "upheld");

    expect(result).toEqual({ previous: 4, next: 6, delta: 2 });
    expect(mockUpdate).toHaveBeenCalledWith({
      where: { id: "reporter-1" },
      data: { reportScore: 6 },
    });
  });

  it("clamps at the floor when a serial bad reporter is dismissed again", async () => {
    mockFindUnique.mockResolvedValue({ reportScore: -10 });

    const result = await applyReportOutcome("reporter-1", "dismissed");

    expect(result).toEqual({ previous: -10, next: -10, delta: 0 });
    expect(mockUpdate).toHaveBeenCalledWith({
      where: { id: "reporter-1" },
      data: { reportScore: -10 },
    });
  });

  it("treats a missing profile as a zero score", async () => {
    mockFindUnique.mockResolvedValue(null);

    const result = await applyReportOutcome("ghost", "upheld");

    expect(result).toEqual({ previous: 0, next: 2, delta: 2 });
  });
});
