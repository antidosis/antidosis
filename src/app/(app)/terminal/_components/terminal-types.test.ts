import { describe, expect, it } from "vitest";

import { roomKeyOf, type ActiveContext } from "./terminal-types";

describe("roomKeyOf", () => {
  it("scopes channels by id", () => {
    const ctx: ActiveContext = { type: "channel", id: "ch1", name: "general" };
    expect(roomKeyOf(ctx)).toBe("channel:ch1");
  });

  it("scopes DMs by the other user, falling back to the thread id", () => {
    expect(roomKeyOf({ type: "dm", otherUserId: "u2", threadId: "t1" })).toBe("dm:u2");
    expect(roomKeyOf({ type: "dm", threadId: "t1" })).toBe("dm:t1");
  });

  it("scopes console rooms by name so station, desk and welcome net are distinct", () => {
    expect(roomKeyOf({ type: "console", name: "Base station" })).toBe("console:Base station");
    expect(roomKeyOf({ type: "console", name: "Trade desk" })).toBe("console:Trade desk");
    expect(roomKeyOf({ type: "console", name: "Welcome net" })).toBe("console:Welcome net");
  });

  it("defaults sensibly for missing context", () => {
    expect(roomKeyOf(null)).toBe("console:Base station");
    expect(roomKeyOf({ type: "console" })).toBe("console:Base station");
  });

  it("different rooms never share a key", () => {
    const keys = new Set([
      roomKeyOf({ type: "channel", id: "ch1" }),
      roomKeyOf({ type: "channel", id: "ch2" }),
      roomKeyOf({ type: "dm", otherUserId: "u1" }),
      roomKeyOf({ type: "console", name: "Base station" }),
      roomKeyOf({ type: "console", name: "Trade desk" }),
    ]);
    expect(keys.size).toBe(5);
  });
});
