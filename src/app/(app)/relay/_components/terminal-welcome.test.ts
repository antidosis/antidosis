import { describe, expect, it } from "vitest";

import { MAIN_WELCOME_SCRIPT, WELCOME_DEEP_DIVES, WELCOME_LINE_DELAY_MS } from "./terminal-welcome";

describe("welcome net main script", () => {
  it("opens and closes with the net controller (system voice)", () => {
    const { lines } = MAIN_WELCOME_SCRIPT;
    expect(lines[0].sender).toBeNull();
    expect(lines[0].text).toContain("demo");
    expect(lines[lines.length - 1].sender).toBeNull();
  });

  it("walks the full exchange: call → interest → contract → complete → reviews", () => {
    const script = MAIN_WELCOME_SCRIPT.lines.map((l) => l.text).join("\n");
    expect(script).toMatch(/offering \$120/); // the call-out
    expect(script).toContain("/accept"); // interest
    expect(script).toContain("contract"); // contract created
    expect(script).toContain("/complete"); // completion
    expect(script).toMatch(/★\d/); // reviews
  });

  it("every line has text and playback is staggered", () => {
    for (const line of MAIN_WELCOME_SCRIPT.lines) {
      expect(line.text.length).toBeGreaterThan(10);
    }
    expect(WELCOME_LINE_DELAY_MS).toBeGreaterThanOrEqual(500);
  });
});

describe("welcome net deep dives", () => {
  it("offers deep dives with unique ids and menu titles", () => {
    expect(WELCOME_DEEP_DIVES.length).toBeGreaterThanOrEqual(3);
    const ids = WELCOME_DEEP_DIVES.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const dive of WELCOME_DEEP_DIVES) {
      expect(dive.title.length).toBeGreaterThan(5);
      expect(dive.lines.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("covers the key Relay abilities: call-outs, trade desk, off-grid", () => {
    const all = WELCOME_DEEP_DIVES.map((d) => d.lines.map((l) => l.text).join("\n")).join("\n");
    expect(all).toMatch(/base station/i);
    expect(all).toMatch(/trade desk/i);
    expect(all).toMatch(/off-grid|offline/i);
    expect(all).toMatch(/\/yes/);
  });

  it("every deep-dive line has content", () => {
    for (const dive of WELCOME_DEEP_DIVES) {
      for (const line of dive.lines) {
        expect(line.text.length).toBeGreaterThan(10);
      }
    }
  });
});
