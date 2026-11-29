import { describe, expect, it } from "vitest";

import { twilioErrInfo } from "./twilio-error";

describe("twilioErrInfo", () => {
  it("extracts message, code and status from a Twilio-shaped error", () => {
    const err = Object.assign(new Error("Invalid phone number"), {
      code: 21211,
      status: 400,
    });
    expect(twilioErrInfo(err)).toEqual({
      message: "Invalid phone number",
      code: 21211,
      status: 400,
    });
  });

  it("keeps string codes and statuses", () => {
    const info = twilioErrInfo({ message: "boom", code: "E_X", status: "failed" });
    expect(info.code).toBe("E_X");
    expect(info.status).toBe("failed");
  });

  it("marks missing fields as unknown", () => {
    expect(twilioErrInfo({ message: "only message" })).toEqual({
      message: "only message",
      code: "unknown",
      status: "unknown",
    });
  });

  it("handles non-object throwables", () => {
    expect(twilioErrInfo("string failure")).toEqual({
      message: "string failure",
      code: "unknown",
      status: "unknown",
    });
    expect(twilioErrInfo(null)).toEqual({
      message: "null",
      code: "unknown",
      status: "unknown",
    });
    expect(twilioErrInfo(undefined).code).toBe("unknown");
  });
});
