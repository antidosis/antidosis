import { describe, expect, it, vi, afterEach } from "vitest";

import {
  sparkline,
  barChart,
  progressBar,
  contractPipeline,
  getThemeColors,
  formatTime,
  fmtNeedType,
  truncate,
  THEMES,
} from "./terminal-render";

function lineFor(result: string, prefix: string): string {
  return result.split("\n").find((l) => l.trimStart().startsWith(prefix)) ?? "";
}

describe("sparkline", () => {
  it("returns sparkline for data", () => {
    const result = sparkline([1, 2, 3, 4, 5]);
    expect(result).toContain("▁");
    expect(result).toContain("█");
  });

  it("handles single value", () => {
    // With one value, ratio is 0/1 = 0, so lowest block
    expect(sparkline([5])).toBe("▁");
  });

  it("returns (no data) for empty array", () => {
    expect(sparkline([])).toBe("(no data)");
  });
});

describe("barChart", () => {
  it("renders a bar", () => {
    const result = barChart("Test", 50, 100);
    expect(result).toContain("Test");
    expect(result).toContain("█");
    expect(result).toContain("░");
    expect(result).toContain("50");
  });

  it("handles zero max", () => {
    const result = barChart("Zero", 0, 0);
    expect(result).toContain("Zero");
  });
});

describe("progressBar", () => {
  it("renders 0%", () => {
    expect(progressBar(0)).toBe("[" + "░".repeat(40) + "]");
  });

  it("renders 100%", () => {
    expect(progressBar(100)).toBe("[" + "█".repeat(40) + "]");
  });

  it("renders 50%", () => {
    const result = progressBar(50);
    expect(result).toContain("█");
    expect(result).toContain("░");
  });
});

describe("contractPipeline", () => {
  it("renders draft stage", () => {
    const result = contractPipeline("draft", true, false, false, false, false);
    expect(result).toContain("DRAFT");
    expect(result).toContain("🔄");
    expect(result).toContain("You are here");
  });

  it("renders active stage with signatures", () => {
    const result = contractPipeline("active", true, true, true, false, false);
    expect(result).toContain("ACTIVE");
    expect(result).toContain("✅ Signed");
  });

  it("renders completed stage", () => {
    const result = contractPipeline("completed", true, true, true, true, true);
    expect(result).toContain("DONE");
    // Completed contracts don't show the completion section
    expect(result).not.toContain("Completion:");
  });

  it("attributes signatures correctly when viewer is Party A and only A signed", () => {
    const result = contractPipeline("active", true, true, false, false, false);
    expect(lineFor(result, "You:")).toContain("✅ Signed");
    expect(lineFor(result, "Them:")).toContain("❌ Not signed");
  });

  it("attributes signatures correctly when viewer is Party A and only B signed", () => {
    const result = contractPipeline("active", true, false, true, false, false);
    expect(lineFor(result, "You:")).toContain("❌ Not signed");
    expect(lineFor(result, "Them:")).toContain("✅ Signed");
  });

  it("attributes signatures correctly from Party B's perspective (A signed)", () => {
    const result = contractPipeline("active", false, true, false, false, false);
    expect(lineFor(result, "You:")).toContain("❌ Not signed");
    expect(lineFor(result, "Them:")).toContain("✅ Signed");
  });

  it("attributes signatures correctly from Party B's perspective (B signed)", () => {
    const result = contractPipeline("active", false, false, true, false, false);
    expect(lineFor(result, "You:")).toContain("✅ Signed");
    expect(lineFor(result, "Them:")).toContain("❌ Not signed");
  });

  it("attributes completion correctly when viewer is Party A", () => {
    const result = contractPipeline("pending_completion", true, true, true, true, false);
    const completionLines = result.split("\n").filter((l) => /Marked|Pending/.test(l));
    expect(completionLines[0]).toContain("You:");
    expect(completionLines[0]).toContain("✅ Marked");
    expect(completionLines[1]).toContain("Them:");
    expect(completionLines[1]).toContain("⏳ Pending");
  });

  it("attributes completion correctly from Party B's perspective", () => {
    const result = contractPipeline("pending_completion", false, true, true, true, false);
    const completionLines = result.split("\n").filter((l) => /Marked|Pending/.test(l));
    expect(completionLines[0]).toContain("You:");
    expect(completionLines[0]).toContain("⏳ Pending");
    expect(completionLines[1]).toContain("Them:");
    expect(completionLines[1]).toContain("✅ Marked");
  });

  it("marks a cancelled contract without a position arrow or signature lines", () => {
    const result = contractPipeline("cancelled", true, true, false, false, false);
    expect(result).toContain("cancelled");
    expect(result).not.toContain("You are here");
    expect(result).not.toContain("Signatures:");
  });
});

describe("formatTime", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows only the time for messages from today", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 2, 10, 12, 0, 0));
    const result = formatTime(new Date(2026, 2, 10, 5, 30, 0).toISOString());
    expect(result).toMatch(/^\d{2}:\d{2}:\d{2}$/);
  });

  it("includes the date for messages not from today", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 2, 10, 12, 0, 0));
    const result = formatTime(new Date(2026, 2, 1, 5, 30, 0).toISOString());
    expect(result).toContain("Mar");
    expect(result).toContain("01");
    expect(result).toMatch(/\d{2}:\d{2}:\d{2}/);
  });
});

describe("truncate", () => {
  it("leaves short text alone", () => {
    expect(truncate("hello", 10)).toBe("hello");
  });

  it("truncates with an ellipsis", () => {
    expect(truncate("hello world", 8)).toBe("hello w…");
  });

  it("does not split a surrogate pair at the cut point", () => {
    // "ab😀cd" — the emoji occupies UTF-16 units 2 and 3
    const result = truncate("ab😀cd", 4);
    expect(result).toBe("ab…");
    expect(/[\ud800-\udbff](?![\udc00-\udfff])/.test(result)).toBe(false);
  });
});

describe("getThemeColors", () => {
  it("returns default theme for unknown name", () => {
    expect(getThemeColors("nonexistent")).toEqual(THEMES.default);
  });

  it("returns cyberpunk theme", () => {
    expect(getThemeColors("cyberpunk").accent).toBe("#ff00ff");
  });

  it("returns matrix theme", () => {
    expect(getThemeColors("matrix").accent).toBe("#00ff41");
  });
});

describe("fmtNeedType", () => {
  it("labels a gift-request category as Community Ask", () => {
    expect(fmtNeedType({ needCategory: "gift-request", offerType: "nothing" })).toContain(
      "Community Ask"
    );
  });

  it("labels an offerType-nothing need with no category as a community ask", () => {
    const result = fmtNeedType({ needCategory: null, offerType: "nothing" });
    expect(result).toContain("Community ask");
    expect(result).not.toBe("nothing");
  });

  it("falls back to the exchange-mode label for categorised needs", () => {
    expect(fmtNeedType({ needCategory: "goods-swap", offerType: "item" })).toContain(
      "Goods ↔ Goods"
    );
  });

  it("renders a dash when neither category nor ask is present", () => {
    expect(fmtNeedType({ needCategory: null, offerType: "money" })).toBe("—");
  });
});
