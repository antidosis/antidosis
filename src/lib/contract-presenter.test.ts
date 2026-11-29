import { describe, expect, it } from "vitest";

import { presentContract } from "./contract-presenter";

describe("presentContract", () => {
  it("strips the invite token hash and invite email", () => {
    const contract = {
      id: "c1",
      status: "draft",
      inviteTokenHash: "deadbeef".repeat(8),
      inviteEmail: "invitee@example.com",
    };
    const safe = presentContract(contract);
    expect(safe).toEqual({ id: "c1", status: "draft" });
    expect("inviteTokenHash" in safe).toBe(false);
    expect("inviteEmail" in safe).toBe(false);
  });

  it("handles contracts without invite fields", () => {
    const safe = presentContract({ id: "c2", status: "active", inviteTokenHash: null });
    expect(safe).toEqual({ id: "c2", status: "active" });
  });

  it("does not mutate the original contract", () => {
    const contract = { id: "c3", inviteTokenHash: "hash", inviteEmail: "a@b.c" };
    presentContract(contract);
    expect(contract.inviteTokenHash).toBe("hash");
    expect(contract.inviteEmail).toBe("a@b.c");
  });
});
