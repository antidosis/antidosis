import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { hashOtpCode } from "./otp";

describe("hashOtpCode", () => {
  it("hashes code + mobile so a DB read cannot reveal active codes", () => {
    const expected = createHash("sha256").update("123456:+61400000000").digest("hex");
    expect(hashOtpCode("123456", "+61400000000")).toBe(expected);
  });

  it("the same code on a different mobile hashes differently (mobile is the salt)", () => {
    expect(hashOtpCode("123456", "+61400000000")).not.toBe(hashOtpCode("123456", "+61411111111"));
  });

  it("different codes hash differently", () => {
    expect(hashOtpCode("123456", "+61400000000")).not.toBe(hashOtpCode("654321", "+61400000000"));
  });
});
