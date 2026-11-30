import { describe, expect, it } from "vitest";

import { WELCOME_LINE_DELAY_MS, WELCOME_NET_SCRIPT } from "./terminal-welcome";

describe("welcome net script", () => {
  it("opens and closes with the net controller (system voice)", () => {
    expect(WELCOME_NET_SCRIPT[0].sender).toBeNull();
    expect(WELCOME_NET_SCRIPT[0].text).toContain("demo");
    expect(WELCOME_NET_SCRIPT[WELCOME_NET_SCRIPT.length - 1].sender).toBeNull();
  });

  it("walks the full exchange: call → interest → contract → complete → reviews", () => {
    const script = WELCOME_NET_SCRIPT.map((l) => l.text).join("\n");
    expect(script).toMatch(/offering \$120/); // the call-out
    expect(script).toContain("/accept"); // interest
    expect(script).toContain("contract"); // contract created
    expect(script).toContain("/complete"); // completion
    expect(script).toMatch(/★\d/); // reviews
  });

  it("every line has text and playback is staggered", () => {
    for (const line of WELCOME_NET_SCRIPT) {
      expect(line.text.length).toBeGreaterThan(10);
    }
    expect(WELCOME_LINE_DELAY_MS).toBeGreaterThanOrEqual(500);
  });
});
