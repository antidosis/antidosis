import { describe, it, expect } from "vitest";

import { createIpBlockSchema } from "./security";

describe("createIpBlockSchema", () => {
  it("accepts a valid IPv4 with optional fields", () => {
    const parsed = createIpBlockSchema.safeParse({
      ip: "203.0.113.10",
      reason: "credential stuffing",
      expiresInDays: 7,
    });
    expect(parsed.success).toBe(true);
  });

  it("accepts a valid IPv6", () => {
    expect(createIpBlockSchema.safeParse({ ip: "2001:db8::1" }).success).toBe(true);
  });

  it("treats a missing expiry as a lifetime block", () => {
    const parsed = createIpBlockSchema.safeParse({ ip: "203.0.113.10" });
    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.expiresInDays == null).toBe(true);
  });

  it("rejects octets over 255", () => {
    expect(createIpBlockSchema.safeParse({ ip: "999.1.2.3" }).success).toBe(false);
    expect(createIpBlockSchema.safeParse({ ip: "10.0.0.256" }).success).toBe(false);
  });

  it("rejects hostnames and junk", () => {
    expect(createIpBlockSchema.safeParse({ ip: "evil.example.com" }).success).toBe(false);
    expect(createIpBlockSchema.safeParse({ ip: "deadbeef" }).success).toBe(false);
    expect(createIpBlockSchema.safeParse({ ip: "" }).success).toBe(false);
  });

  it("rejects unreasonable expiries", () => {
    expect(createIpBlockSchema.safeParse({ ip: "203.0.113.10", expiresInDays: 0 }).success).toBe(
      false
    );
    expect(
      createIpBlockSchema.safeParse({ ip: "203.0.113.10", expiresInDays: 99999 }).success
    ).toBe(false);
  });
});
