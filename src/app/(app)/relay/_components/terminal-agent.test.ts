import { describe, expect, it } from "vitest";

import { isSaleListing, parseCallOut, parseIntent } from "./terminal-agent";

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
    expect(draft!.title).toContain("Help moving a couch");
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

describe("parseCallOut — intelligence", () => {
  const suburbs = [
    { name: "Gosford", formatted: "gosford_2250" },
    { name: "Woy Woy", formatted: "woy_woy_2256" },
  ];

  it("a shoutout to followers is a service, never a good", () => {
    const draft = parseCallOut("I need a shout out to my 5k followers, offering $50", suburbs);
    expect(draft).not.toBeNull();
    expect(draft!.needCategory).toBe("promotion");
    expect(draft!.offerType).toBe("money");
  });

  it("offering a shoutout classifies the offer as a service, not an item", () => {
    const draft = parseCallOut(
      "I need help moving house in Gosford, I can offer a shout out to my 5k followers",
      suburbs
    );
    expect(draft!.offerType).toBe("service");
    expect(draft!.needCategory).toBeUndefined();
  });

  it("'5k followers' is an audience size, not a dollar value", () => {
    const draft = parseCallOut("I need a shoutout to my 5k followers, offering $30", suburbs);
    expect(draft!.offerValue).toBe("30");
  });

  it("possessive goods still classify as items", () => {
    const draft = parseCallOut("I need a ladder, to swap my kayak", suburbs);
    expect(draft!.offerType).toBe("item");
  });

  it("infers care-support for babysitting calls", () => {
    const draft = parseCallOut(
      "I need a babysitter for my two kids on Friday, offering $25 an hour",
      suburbs
    );
    expect(draft!.needCategory).toBe("care-support");
    expect(draft!.offerType).toBe("money");
  });

  it("infers rideshare for lift requests", () => {
    const draft = parseCallOut(
      "I need a lift to Sydney on Tuesday, offering fuel money $20",
      suburbs
    );
    expect(draft!.needCategory).toBe("rideshare");
  });

  it("infers learning-mentoring for lessons", () => {
    const draft = parseCallOut("I need guitar lessons for my son, offering $40 a session", suburbs);
    expect(draft!.needCategory).toBe("learning-mentoring");
  });

  it("infers hire for rental requests", () => {
    const draft = parseCallOut("I need to hire a trailer for the weekend, offering $50", suburbs);
    expect(draft!.needCategory).toBe("money-for-hire");
  });

  it("ambiguous offers default to service, not item", () => {
    const draft = parseCallOut("I need a hand with my deck, offering whatever works", suburbs);
    expect(draft!.offerType).toBe("service");
  });
});

describe("parseCallOut — regressions", () => {
  const suburbs = [
    { name: "Gosford", formatted: "gosford_2250" },
    { name: "Woy Woy", formatted: "woy_woy_2256" },
    { name: "Alison", formatted: "alison_2259" },
  ];

  it("'for 3 kids' is not a price — no fabricated offer", () => {
    const draft = parseCallOut("I need a babysitter for 3 kids on Friday", suburbs);
    expect(draft).not.toBeNull();
    expect(draft!.offerDescription).toBeUndefined();
    expect(draft!.offerValue).toBeUndefined();
  });

  it("takes the offer value from the offer half only", () => {
    const draft = parseCallOut(
      "I need a $200 lawnmower fixed, offering my whipper snipper",
      suburbs
    );
    expect(draft).not.toBeNull();
    expect(draft!.offerType).toBe("item");
    expect(draft!.offerValue).toBeUndefined();
  });

  it("does not pin a need to a suburb named as a person", () => {
    const draft = parseCallOut("I need a gift for Alison, offering $30", suburbs);
    expect(draft).not.toBeNull();
    expect(draft!.locationName).toBeUndefined();
  });

  it("matches suburbs on word boundaries, anchored by locative prepositions", () => {
    expect(parseCallOut("I need a hand near Woy Woy", suburbs)!.locationName).toBe("woy_woy_2256");
    expect(parseCallOut("I need a hand around Gosford", suburbs)!.locationName).toBe(
      "gosford_2250"
    );
    expect(parseCallOut("I need a hand at Gosford", suburbs)!.locationName).toBe("gosford_2250");
  });

  it("never matches a suburb inside the offer half, and leaves offer text intact", () => {
    const draft = parseCallOut("I need a lift, offering to drive you to Gosford", suburbs);
    expect(draft).not.toBeNull();
    expect(draft!.locationName).toBeUndefined();
    expect(draft!.offerDescription).toBe("to drive you to Gosford");
  });

  it("declines sale and rent-out broadcasts — those are listings, not needs", () => {
    expect(parseCallOut("I want to sell my kayak for $200", suburbs)).toBeNull();
    expect(parseCallOut("I want to rent out my trailer for $30 a day", suburbs)).toBeNull();
    expect(isSaleListing("I want to sell my kayak for $200")).toBe(true);
    expect(isSaleListing("I want to rent out my trailer for $30 a day")).toBe(true);
  });

  it("still drafts a genuine need about selling", () => {
    const draft = parseCallOut("I need help selling my kayak, offering $40", suburbs);
    expect(draft).not.toBeNull();
    expect(isSaleListing("I need help selling my kayak, offering $40")).toBe(false);
  });

  it("keeps borrow-lend for a service offer and drops categories that still clash", () => {
    // Borrowing goods in return for a service is exactly the borrow-lend
    // story ("lend me your ladder, I'll teach you guitar").
    const draft = parseCallOut(
      "I need to borrow a ladder for the weekend, I can offer guitar lessons",
      suburbs
    );
    expect(draft).not.toBeNull();
    expect(draft!.offerType).toBe("service");
    expect(draft!.needCategory).toBe("borrow-lend");

    // A sale-shaped inference still clashes with a service offer and must
    // be dropped so the wizard asks instead.
    const clashing = parseCallOut(
      "I need cash for my old kayak, offering two hours of gardening help",
      suburbs
    );
    if (clashing?.offerType === "service") {
      expect(clashing.needCategory).not.toBe("goods-for-money");
    }
  });

  it("surfaces a destination hint for rideshare calls to a known suburb", () => {
    const draft = parseCallOut(
      "I need a lift to Woy Woy on Tuesday, offering fuel money $20",
      suburbs
    );
    expect(draft!.needCategory).toBe("rideshare");
    expect(draft!.destinationName).toBe("woy_woy_2256");
    expect(draft!.locationName).toBeUndefined();
  });

  it("leaves destinationName unset for destinations outside the Coast", () => {
    const draft = parseCallOut(
      "I need a lift to Sydney on Tuesday, offering fuel money $20",
      suburbs
    );
    expect(draft!.needCategory).toBe("rideshare");
    expect(draft!.destinationName).toBeUndefined();
  });

  it("does not hijack platform chat that starts with 'I want' or 'I need'", () => {
    expect(parseCallOut("I want to check my notifications", suburbs)).toBeNull();
    expect(parseCallOut("I need to sign the contract", suburbs)).toBeNull();
    expect(parseCallOut("I want to change my password", suburbs)).toBeNull();
    expect(parseCallOut("I need to update my profile", suburbs)).toBeNull();
  });

  it("accepts natural call-out openers", () => {
    expect(parseCallOut("Anyone have a ladder I can borrow?", suburbs)).not.toBeNull();
    expect(parseCallOut("Does anyone know a good plumber in Gosford?", suburbs)).not.toBeNull();
    expect(parseCallOut("ISO a kayak trailer", suburbs)).not.toBeNull();
    expect(parseCallOut("After a lift to Woy Woy on Friday", suburbs)).not.toBeNull();
    expect(parseCallOut("Who can fix a leaking tap in Gosford?", suburbs)).not.toBeNull();
  });

  it("titles from the need, stripped of location and leading articles", () => {
    const draft = parseCallOut("I need a plumber in Gosford, offering $80", suburbs);
    expect(draft!.title).toBe("Plumber");
  });

  it("does not infer care-support from a kid's bike repair", () => {
    const draft = parseCallOut("I need someone to fix my kid's bike, offering $30", suburbs);
    expect(draft).not.toBeNull();
    expect(draft!.needCategory).toBeUndefined();
  });

  it("does not infer rideshare when 'ride' is the thing being fixed", () => {
    const draft = parseCallOut("I need my ride fixed, offering $50", suburbs);
    expect(draft).not.toBeNull();
    expect(draft!.needCategory).toBeUndefined();
  });
});

describe("parseCallOut — giveaways", () => {
  const suburbs = [
    { name: "Gosford", formatted: "gosford_2250" },
    { name: "Woy Woy", formatted: "woy_woy_2256" },
    { name: "Terrigal", formatted: "terrigal_2260" },
  ];

  it("drafts a giveaway from a 'giving away' broadcast with no call-out trigger", () => {
    const draft = parseCallOut("Giving away a couch, free pickup in Gosford", suburbs);
    expect(draft).not.toBeNull();
    expect(draft!.needCategory).toBe("free-giveaway");
    expect(draft!.offerType).toBe("item");
    expect(draft!.offerValue).toBeUndefined();
    expect(draft!.locationName).toBe("gosford_2250");
    expect(draft!.offerDescription).toBeTruthy();
  });

  it("handles the 'I'm giving away' opening", () => {
    const draft = parseCallOut("I'm giving away my old kayak in Woy Woy", suburbs);
    expect(draft).not.toBeNull();
    expect(draft!.needCategory).toBe("free-giveaway");
    expect(draft!.offerType).toBe("item");
    expect(draft!.locationName).toBe("woy_woy_2256");
  });

  it("treats 'free to a good home' as a giveaway behind an I-need opening", () => {
    const draft = parseCallOut(
      "I need this old fridge gone — free to a good home, in Woy Woy",
      suburbs
    );
    expect(draft).not.toBeNull();
    expect(draft!.needCategory).toBe("free-giveaway");
    expect(draft!.offerType).toBe("item");
  });

  it("treats 'for free' as giveaway phrasing", () => {
    const draft = parseCallOut(
      "I need someone to take my old mattress for free, pickup in Terrigal",
      suburbs
    );
    expect(draft).not.toBeNull();
    expect(draft!.needCategory).toBe("free-giveaway");
    expect(draft!.offerType).toBe("item");
    expect(draft!.offerValue).toBeUndefined();
    expect(draft!.locationName).toBe("terrigal_2260");
  });

  it("snaps a money offer off a giveaway draft", () => {
    const draft = parseCallOut("Giving away my old amp, offering $20 to whoever grabs it", suburbs);
    expect(draft).not.toBeNull();
    expect(draft!.needCategory).toBe("free-giveaway");
    expect(draft!.offerType).toBe("item");
    expect(draft!.offerValue).toBeUndefined();
  });

  it("asking for free help is a request, not a giveaway", () => {
    const draft = parseCallOut("I need free help moving a couch, offering $50", suburbs);
    expect(draft).not.toBeNull();
    expect(draft!.offerType).toBe("money");
    expect(draft!.offerValue).toBe("50");
    expect(draft!.needCategory).toBeUndefined();
  });

  it("giveaway phrasing in ordinary chat still doesn't draft", () => {
    expect(parseCallOut("thanks, this coffee was for free", suburbs)).toBeNull();
    expect(parseCallOut("hello everyone, good morning", suburbs)).toBeNull();
  });
});

describe("parseCallOut — community asks", () => {
  const suburbs = [
    { name: "Gosford", formatted: "gosford_2250" },
    { name: "Woy Woy", formatted: "woy_woy_2256" },
    { name: "Terrigal", formatted: "terrigal_2260" },
  ];

  it("drafts an ask from 'I need free help'", () => {
    const draft = parseCallOut("I need free help moving", suburbs);
    expect(draft).not.toBeNull();
    expect(draft!.needCategory).toBe("gift-request");
    expect(draft!.offerType).toBe("nothing");
    expect(draft!.offerValue).toBeUndefined();
    expect(draft!.offerDescription).toBe(
      "Nothing in return — asking for a hand from the community"
    );
  });

  it("drafts an ask from a bare 'can't afford' broadcast", () => {
    const draft = parseCallOut("can't afford a plumber", suburbs);
    expect(draft).not.toBeNull();
    expect(draft!.needCategory).toBe("gift-request");
    expect(draft!.offerType).toBe("nothing");
  });

  it("keeps the location on a 'can't afford' ask", () => {
    const draft = parseCallOut("I can't afford a plumber in Gosford", suburbs);
    expect(draft).not.toBeNull();
    expect(draft!.needCategory).toBe("gift-request");
    expect(draft!.offerType).toBe("nothing");
    expect(draft!.locationName).toBe("gosford_2250");
  });

  it("drafts an ask from 'no money for' phrasing", () => {
    const draft = parseCallOut("I need help with my garden, no money for a gardener", suburbs);
    expect(draft).not.toBeNull();
    expect(draft!.needCategory).toBe("gift-request");
    expect(draft!.offerType).toBe("nothing");
  });

  it("drafts an ask from need-side 'for free' phrasing", () => {
    const draft = parseCallOut("looking for someone to fix my fence for free", suburbs);
    expect(draft).not.toBeNull();
    expect(draft!.needCategory).toBe("gift-request");
    expect(draft!.offerType).toBe("nothing");
  });

  it("accepts 'anyone able' and 'could someone' ask openers", () => {
    const able = parseCallOut("anyone able to help me move house for free?", suburbs);
    expect(able).not.toBeNull();
    expect(able!.needCategory).toBe("gift-request");
    const could = parseCallOut("could someone fix my leaking tap for free?", suburbs);
    expect(could).not.toBeNull();
    expect(could!.needCategory).toBe("gift-request");
  });

  it("giver-side 'for free' still classifies as a giveaway, never an ask", () => {
    const draft = parseCallOut("Giving away my old kayak for free, pickup in Gosford", suburbs);
    expect(draft).not.toBeNull();
    expect(draft!.needCategory).toBe("free-giveaway");
    expect(draft!.offerType).toBe("item");
  });

  it("giver phrasing around 'for free' stays a giveaway", () => {
    const draft = parseCallOut(
      "I need someone to take my old mattress for free, pickup in Terrigal",
      suburbs
    );
    expect(draft).not.toBeNull();
    expect(draft!.needCategory).toBe("free-giveaway");
    expect(draft!.offerType).toBe("item");
  });

  it("offering money means it's a request, not an ask", () => {
    const draft = parseCallOut("I need free help moving, offering $50", suburbs);
    expect(draft).not.toBeNull();
    expect(draft!.offerType).toBe("money");
    expect(draft!.offerValue).toBe("50");
    expect(draft!.needCategory).toBeUndefined();
  });

  it("'can't afford' small talk is not a call-out", () => {
    expect(parseCallOut("i can't afford to go out tonight", suburbs)).toBeNull();
    expect(parseCallOut("can't afford anything these days, sigh", suburbs)).toBeNull();
  });
});
