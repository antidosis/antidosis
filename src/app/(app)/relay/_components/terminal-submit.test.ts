import { describe, expect, it } from "vitest";

import { buildNeedSubmitBody, formatApiError, str } from "./terminal-submit";

describe("str", () => {
  it("coerces wizard values to strings", () => {
    expect(str("hello")).toBe("hello");
    expect(str(42)).toBe("42");
    expect(str(true)).toBe("");
    expect(str(undefined)).toBe("");
    expect(str(["a"])).toBe("");
  });
});

describe("buildNeedSubmitBody", () => {
  const baseData = {
    title: "Fix a leaking tap",
    description: "The tap under the sink has been dripping for a week.",
    offerType: "money",
    offerDescription: "$80 cash",
    offerValue: "80",
    locationName: "woy_woy_2256",
    requiresContract: true,
  };

  it("includes images, offerImages and postedAs on create", () => {
    const body = buildNeedSubmitBody("post", {
      ...baseData,
      images: ["https://x/1.png"],
      offerImages: ["https://x/2.png"],
      postedAs: "business",
    });
    expect(body.images).toEqual(["https://x/1.png"]);
    expect(body.offerImages).toEqual(["https://x/2.png"]);
    expect(body.postedAs).toBe("business");
  });

  it("defaults postedAs to personal and images to empty arrays on create", () => {
    const body = buildNeedSubmitBody("post", baseData);
    expect(body.postedAs).toBe("personal");
    expect(body.images).toEqual([]);
    expect(body.offerImages).toEqual([]);
  });

  it("omits images, offerImages, postedAs and postMode on edit", () => {
    const body = buildNeedSubmitBody("edit_need", {
      ...baseData,
      images: ["https://x/1.png"],
      offerImages: ["https://x/2.png"],
      postedAs: "business",
      postMode: "quick",
    });
    expect(body).not.toHaveProperty("images");
    expect(body).not.toHaveProperty("offerImages");
    expect(body).not.toHaveProperty("postedAs");
    expect(body).not.toHaveProperty("postMode");
  });

  it("includes destinationName when present (rideshare calls)", () => {
    const body = buildNeedSubmitBody("post", { ...baseData, destinationName: "Gosford" });
    expect(body.destinationName).toBe("Gosford");
  });

  it("omits destinationName when blank or missing", () => {
    expect(buildNeedSubmitBody("post", { ...baseData, destinationName: "  " })).not.toHaveProperty(
      "destinationName"
    );
    expect(buildNeedSubmitBody("edit_need", baseData)).not.toHaveProperty("destinationName");
  });

  it("converts offerValue to a number and drops it when empty", () => {
    expect(buildNeedSubmitBody("post", baseData).offerValue).toBe(80);
    expect(buildNeedSubmitBody("post", { ...baseData, offerValue: "" }).offerValue).toBeUndefined();
  });

  it("includes needValue and availableDays when the wizard collected them", () => {
    const body = buildNeedSubmitBody("post", {
      ...baseData,
      needValue: "240",
      availableDays: ["mon", "wed"],
    });
    expect(body.needValue).toBe(240);
    expect(body.availableDays).toEqual(["mon", "wed"]);
  });

  it("omits needValue and availableDays when unset or empty", () => {
    const body = buildNeedSubmitBody("post", { ...baseData, needValue: "", availableDays: [] });
    expect(body.needValue).toBeUndefined();
    expect(body).not.toHaveProperty("availableDays");
  });

  it("omits needValue and availableDays from an edit PATCH that never collected them", () => {
    const body = buildNeedSubmitBody("edit_need", baseData);
    expect(body).not.toHaveProperty("needValue");
    expect(body).not.toHaveProperty("availableDays");
  });

  it("normalises optional fields", () => {
    const body = buildNeedSubmitBody("post", { ...baseData, needCategory: "" });
    expect(body.needCategory).toBeNull();
    expect(body.deadline).toBeUndefined();
    expect(body.timeRange).toBeUndefined();
    expect(body.requiredSkills).toEqual([]);
    expect(body.requiresContract).toBe(true);
  });
});

describe("formatApiError", () => {
  it("surfaces Zod field and form errors from details", () => {
    const result = {
      error: "Invalid request",
      details: {
        formErrors: ["Add a destination for a rideshare request"],
        fieldErrors: { title: ["Title must be at least 3 characters"], offerValue: ["Too small"] },
      },
    };
    expect(formatApiError(result, "Failed")).toBe(
      "Invalid request — Add a destination for a rideshare request; title: Title must be at least 3 characters; offerValue: Too small"
    );
  });

  it("returns the plain error when no details are present", () => {
    expect(formatApiError({ error: "Too many posts." }, "Failed")).toBe("Too many posts.");
  });

  it("falls back when the payload is unusable", () => {
    expect(formatApiError(null, "Failed to post need.")).toBe("Failed to post need.");
    expect(formatApiError({}, "Failed to post need.")).toBe("Failed to post need.");
    expect(formatApiError({ details: { formErrors: [], fieldErrors: {} } }, "Fallback")).toBe(
      "Fallback"
    );
  });
});
