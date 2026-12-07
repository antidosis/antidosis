import { describe, it, expect } from "vitest";

import { moderationFlagValue, rejectionMessage, screenContent } from "./content-screen";

describe("screenContent", () => {
  it("denies explicit solicitation phrases", () => {
    const hit = screenContent("Offering escort services in Gosford area");
    expect(hit).not.toBeNull();
    expect(hit!.tier).toBe("deny");
    expect(hit!.category).toBe("adult");
  });

  it("denies sex-work phrasing in need descriptions", () => {
    expect(screenContent("Looking for sex work near Terrigal")!.tier).toBe("deny");
    expect(screenContent("anyone into sexwork?")!.term).toBe("sexwork");
  });

  it("denies weapons with word boundaries, not substrings", () => {
    expect(screenContent("Selling my rifle, comes with ammo box")!.category).toBe("weapons");
    // "trifled" must NOT match "rifle".
    expect(screenContent("I trifled with the idea of a new shelf")).toBeNull();
  });

  it("denies drug terms but not innocent uses of covered words", () => {
    expect(screenContent("weed for sale, $50 a bag")!.category).toBe("drugs");
    // "Ice" alone is frozen water; only phrases and named substances fire.
    expect(screenContent("Need help chipping ice off my freezer")).toBeNull();
  });

  it("flags ambiguous adult phrasing instead of denying", () => {
    const hit = screenContent("Relaxing full service massage available");
    expect(hit).not.toBeNull();
    expect(hit!.tier).toBe("flag");
    expect(hit!.term).toBe("full service");
  });

  it("scans across multiple fields together", () => {
    const hit = screenContent("Friendly company for events", "companionship offered", null);
    expect(hit).not.toBeNull();
    expect(hit!.tier).toBe("flag");
  });

  it("returns null for ordinary community posts", () => {
    expect(
      screenContent(
        "Need help moving a sofa this weekend",
        "Two hours of gardening or $40 in return",
        "Lawn mower in good condition"
      )
    ).toBeNull();
  });

  it("deny wins over flag when both appear", () => {
    const hit = screenContent("companionship and escort services");
    expect(hit!.tier).toBe("deny");
  });

  it("ignores empty and null fields", () => {
    expect(screenContent("", null, undefined)).toBeNull();
  });
});

describe("messages", () => {
  it("rejectionMessage names the category and points at the Terms", () => {
    const msg = rejectionMessage({ category: "weapons", tier: "deny", term: "rifle" });
    expect(msg).toContain("weapons");
    expect(msg).toContain("Prohibited content and items");
  });

  it("moderationFlagValue encodes category and term", () => {
    expect(moderationFlagValue({ category: "adult", tier: "flag", term: "full service" })).toBe(
      "adult:full service"
    );
  });
});
