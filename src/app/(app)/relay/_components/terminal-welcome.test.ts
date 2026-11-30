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
    expect(script).toContain("/yes"); // draft review confirms
    expect(script).toContain("/accept k4d2"); // interest, with real syntax
    expect(script).toContain("/interests"); // poster sees who's keen
    expect(script).toContain("/select a91f"); // picks an acceptance id
    expect(script).toContain("contract"); // contract created
    expect(script).toContain("/terms submit c81x"); // terms lifecycle
    expect(script).toContain("/terms agree c81x");
    expect(script).toContain("/sign c81x"); // both sign
    expect(script).toContain("/complete c81x"); // completion
    expect(script).toContain("/review c81x 9"); // real review syntax
    expect(script).toContain("/review c81x 10");
  });

  it("only teaches commands that exist in the registry", () => {
    const script = MAIN_WELCOME_SCRIPT.lines.map((l) => l.text).join("\n");
    const taught = [...script.matchAll(/\/([a-z][a-z-]+)/g)].map((m) => m[1]);
    const known = new Set([
      "yes",
      "accept",
      "interests",
      "select",
      "terms",
      "sign",
      "complete",
      "review",
      "exit",
      "post",
      "cancel",
      "back",
      "edit",
      "reputation",
      "contract",
      "request-cancel",
      "escalate",
    ]);
    for (const cmd of taught) {
      expect(known.has(cmd), `script teaches unknown command /${cmd}`).toBe(true);
    }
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
    expect(WELCOME_DEEP_DIVES.length).toBeGreaterThanOrEqual(4);
    const ids = WELCOME_DEEP_DIVES.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const dive of WELCOME_DEEP_DIVES) {
      expect(dive.title.length).toBeGreaterThan(5);
      expect(dive.lines.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("covers the key Relay abilities: call-outs, trade desk, off-grid, contracts", () => {
    const all = WELCOME_DEEP_DIVES.map((d) => d.lines.map((l) => l.text).join("\n")).join("\n");
    expect(all).toMatch(/base station/i);
    expect(all).toMatch(/trade desk/i);
    expect(all).toMatch(/off-grid|offline/i);
    expect(all).toMatch(/\/yes/);
    expect(all).toMatch(/\/terms submit/);
    expect(all).toMatch(/\/escalate/);
    expect(all).toMatch(/\/request-cancel/);
  });

  it("tells the truth about wizard controls and review ratings", () => {
    const desk = WELCOME_DEEP_DIVES.find((d) => d.id === "trade-desk");
    const deskText = desk!.lines.map((l) => l.text).join("\n");
    expect(deskText).toContain("/back");
    expect(deskText).toContain("/cancel");
    expect(deskText).toContain("/edit");
    const contracts = WELCOME_DEEP_DIVES.find((d) => d.id === "contracts-reviews");
    const contractText = contracts!.lines.map((l) => l.text).join("\n");
    expect(contractText).toContain("1-10"); // real rating range
    expect(contractText).toContain("+50 XP"); // real completion reward
  });

  it("every deep-dive line has content", () => {
    for (const dive of WELCOME_DEEP_DIVES) {
      for (const line of dive.lines) {
        expect(line.text.length).toBeGreaterThan(10);
      }
    }
  });
});
