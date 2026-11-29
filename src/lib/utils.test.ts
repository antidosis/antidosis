import { describe, expect, it } from "vitest";

import { cn, formatRating, initials } from "./utils";

describe("cn", () => {
  it("merges tailwind classes without conflicts", () => {
    expect(cn("px-2 py-1", "px-4")).toBe("py-1 px-4");
  });

  it("handles conditional classes", () => {
    expect(cn("base", true && "active", false && "hidden")).toBe("base active");
  });

  it("handles arrays of classes", () => {
    expect(cn(["a", "b"], "c")).toBe("a b c");
  });

  it("filters out falsy values", () => {
    expect(cn("a", null, undefined, false, "", "b")).toBe("a b");
  });

  it("merges complex tailwind utilities", () => {
    expect(cn("text-sm text-gray-500", "text-lg text-red-500")).toBe("text-lg text-red-500");
  });
});

describe("formatRating", () => {
  it("always renders one decimal place", () => {
    expect(formatRating(5)).toBe("5.0");
    expect(formatRating(4.25)).toBe("4.3");
    expect(formatRating(0)).toBe("0.0");
    expect(formatRating(10)).toBe("10.0");
  });
});

describe("initials", () => {
  it("takes the first letter of the first two words", () => {
    expect(initials("Martin Khoury")).toBe("MK");
    expect(initials("Jane Citizen Smith")).toBe("JC");
  });

  it("uppercases the result", () => {
    expect(initials("martin khoury")).toBe("MK");
  });

  it("handles single names", () => {
    expect(initials("Madonna")).toBe("M");
  });

  it("falls back to ? for missing names", () => {
    expect(initials(null)).toBe("?");
    expect(initials(undefined)).toBe("?");
    expect(initials("")).toBe("?");
  });

  it("survives irregular whitespace without crashing", () => {
    expect(initials("Martin  Khoury")).toBe("MK");
    expect(initials("  leadingspace")).toBe("L");
  });
});
