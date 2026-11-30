import { describe, expect, it } from "vitest";

import { parseCallOut, parseIntent } from "./terminal-agent";

describe("parseIntent", () => {
  it("parses explicit /help command", () => {
    const result = parseIntent("/help");
    expect(result.intent).toBe("HELP");
    expect(result.confidence).toBe(1);
  });

  it("parses explicit /dm command", () => {
    const result = parseIntent("/dm Sarah hey");
    expect(result.intent).toBe("DM");
    expect(result.confidence).toBe(1);
  });

  it("extracts name after preposition", () => {
    const result = parseIntent("/dm to Sarah hey");
    expect(result.args.name).toBe("Sarah");
  });

  it("parses natural language 'I need'", () => {
    const result = parseIntent("I need a plumber");
    expect(result.intent).toBe("CREATE_NEED");
    expect(result.confidence).toBeGreaterThan(0);
  });

  it("parses natural language 'search'", () => {
    const result = parseIntent("search for gardening");
    expect(result.intent).toBe("SEARCH");
    expect(result.confidence).toBeGreaterThan(0);
  });

  it("parses natural language 'browse'", () => {
    const result = parseIntent("browse needs");
    expect(result.intent).toBe("BROWSE");
    expect(result.confidence).toBeGreaterThan(0);
  });

  it("parses natural language 'sign'", () => {
    const result = parseIntent("sign the contract");
    expect(result.intent).toBe("SIGN_CONTRACT");
    expect(result.confidence).toBeGreaterThan(0);
  });

  it("returns UNKNOWN for gibberish", () => {
    const result = parseIntent("xyz123 nonsense");
    expect(result.intent).toBe("UNKNOWN");
    expect(result.confidence).toBe(0);
  });

  it("extracts quoted strings", () => {
    const result = parseIntent('post "fix my roof"');
    expect(result.args.quoted).toBe("fix my roof");
  });

  it("extracts dollar values", () => {
    const result = parseIntent("I need help for $50");
    expect(result.args.value).toBe("50");
  });

  it("is case-insensitive", () => {
    const lower = parseIntent("i need help");
    const upper = parseIntent("I NEED HELP");
    expect(lower.intent).toBe(upper.intent);
  });
});

describe("parseCallOut", () => {
  const suburbs = [
    { name: "Gosford", formatted: "gosford_2250" },
    { name: "Woy Woy", formatted: "woy_woy_2256" },
    { name: "Avoca Beach", formatted: "avoca_beach_2251" },
  ];

  it("drafts a complete call from a natural broadcast", () => {
    const draft = parseCallOut("I need a plumber in Gosford, offering $80", suburbs);
    expect(draft).not.toBeNull();
    expect(draft!.offerType).toBe("money");
    expect(draft!.offerValue).toBe("80");
    expect(draft!.locationName).toBe("gosford_2250");
    expect(draft!.offerDescription).toContain("80");
    expect(draft!.offerDescription).not.toMatch(/gosford/i);
    expect(draft!.title.length).toBeGreaterThan(3);
  });

  it("drafts a call with no offer — the wizard will ask for one", () => {
    const draft = parseCallOut("I need help moving a couch this weekend", suburbs);
    expect(draft).not.toBeNull();
    expect(draft!.offerDescription).toBeUndefined();
    expect(draft!.locationName).toBeUndefined();
    expect(draft!.title).toContain("help moving a couch");
  });

  it("detects item offers via swap/trade language", () => {
    const draft = parseCallOut("Looking for a ladder in Woy Woy, happy to swap my kayak", suburbs);
    expect(draft!.offerType).toBe("item");
    expect(draft!.locationName).toBe("woy_woy_2256");
  });

  it("detects service offers", () => {
    const draft = parseCallOut(
      "I need my fence fixed in Avoca Beach, I can offer guitar lessons",
      suburbs
    );
    expect(draft!.offerType).toBe("service");
    expect(draft!.offerDescription).toContain("guitar lessons");
  });

  it("handles the 'for $X' offer form", () => {
    const draft = parseCallOut("Need a fridge picked up for $40", suburbs);
    expect(draft!.offerType).toBe("money");
    expect(draft!.offerValue).toBe("40");
  });

  it("prefers the longest suburb match", () => {
    const draft = parseCallOut("I need a hand in Avoca Beach with my deck", suburbs);
    expect(draft!.locationName).toBe("avoca_beach_2251");
  });

  it("returns null for messages that are not call-outs", () => {
    expect(parseCallOut("hello everyone, good morning", suburbs)).toBeNull();
    expect(parseCallOut("what a beautiful day at the beach", suburbs)).toBeNull();
    expect(parseCallOut("I need", suburbs)).toBeNull();
  });

  it("caps the title at a readable length", () => {
    const draft = parseCallOut(
      "I need someone to help me renovate my entire three bedroom house including the kitchen bathroom and deck",
      suburbs
    );
    expect(draft!.title.length).toBeLessThanOrEqual(61);
  });
});
