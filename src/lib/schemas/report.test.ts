import { describe, it, expect } from "vitest";

import { createReportSchema, reportReasons, updateReportSchema } from "./report";

const NEED_ID = "11111111-1111-4111-8111-111111111111";

describe("createReportSchema", () => {
  it.each(reportReasons)("accepts the %s reason", (reason) => {
    const parsed = createReportSchema.safeParse({
      targetType: "need",
      targetId: NEED_ID,
      reason,
    });
    expect(parsed.success).toBe(true);
  });

  it("accepts the newer trust-and-safety reasons", () => {
    for (const reason of ["phishing", "malicious_listing", "harassment", "illegal"]) {
      const parsed = createReportSchema.safeParse({
        targetType: "profile",
        targetId: NEED_ID,
        reason,
      });
      expect(parsed.success).toBe(true);
    }
  });

  it("rejects unknown reasons", () => {
    const parsed = createReportSchema.safeParse({
      targetType: "need",
      targetId: NEED_ID,
      reason: "i_dont_like_them",
    });
    expect(parsed.success).toBe(false);
  });
});

describe("updateReportSchema", () => {
  it("accepts an upheld outcome with an optional note", () => {
    const parsed = updateReportSchema.safeParse({ outcome: "upheld", note: "confirmed scam" });
    expect(parsed.success).toBe(true);
  });

  it("accepts a dismissed outcome", () => {
    expect(updateReportSchema.safeParse({ outcome: "dismissed" }).success).toBe(true);
  });

  it("still accepts the legacy status alias", () => {
    expect(updateReportSchema.safeParse({ status: "resolved" }).success).toBe(true);
    expect(updateReportSchema.safeParse({ status: "dismissed" }).success).toBe(true);
  });

  it("requires an outcome or legacy status", () => {
    expect(updateReportSchema.safeParse({}).success).toBe(false);
    expect(updateReportSchema.safeParse({ note: "no outcome" }).success).toBe(false);
  });

  it("rejects invalid outcomes", () => {
    expect(updateReportSchema.safeParse({ outcome: "resolved" }).success).toBe(false);
    expect(updateReportSchema.safeParse({ status: "open" }).success).toBe(false);
  });
});
