import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { hashInviteToken } from "./invite-token";

describe("hashInviteToken", () => {
  it("returns the sha256 hex digest of the token", () => {
    const token = "invite-token-abc123";
    const expected = createHash("sha256").update(token).digest("hex");
    expect(hashInviteToken(token)).toBe(expected);
  });

  it("is deterministic and collision-resistant across tokens", () => {
    expect(hashInviteToken("a")).toBe(hashInviteToken("a"));
    expect(hashInviteToken("a")).not.toBe(hashInviteToken("b"));
    expect(hashInviteToken("a")).toHaveLength(64);
  });

  it("never stores the raw token shape", () => {
    const token = "super-secret-token";
    expect(hashInviteToken(token)).not.toContain(token);
  });
});
