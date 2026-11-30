import { describe, expect, it } from "vitest";

import { createNeedSchema, parseAvailableDays, updateNeedSchema } from "./needs";

describe("createNeedSchema", () => {
  const valid = {
    title: "Need a plumber",
    description: "My kitchen sink is leaking and I need someone to fix it ASAP.",
    offerType: "service" as const,
    offerDescription: "I can help with garden work",
  };

  it("accepts a minimal valid need", () => {
    const result = createNeedSchema.safeParse(valid);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.isLocal).toBe(true);
      expect(result.data.requiredSkills).toEqual([]);
    }
  });

  it("rejects a title under 3 chars", () => {
    const result = createNeedSchema.safeParse({ ...valid, title: "ab" });
    expect(result.success).toBe(false);
  });

  it("rejects a title over 200 chars", () => {
    const result = createNeedSchema.safeParse({ ...valid, title: "a".repeat(201) });
    expect(result.success).toBe(false);
  });

  it("rejects a description under 10 chars", () => {
    const result = createNeedSchema.safeParse({ ...valid, description: "short" });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid offerType", () => {
    const result = createNeedSchema.safeParse({ ...valid, offerType: "cash" });
    expect(result.success).toBe(false);
  });

  it("accepts optional fields", () => {
    const result = createNeedSchema.safeParse({
      ...valid,
      offerValue: 50,
      locationName: "Terrigal",
      latitude: -33.45,
      longitude: 151.45,
      requiredSkills: ["plumbing"],
      images: ["https://example.com/img.jpg"],
    });
    expect(result.success).toBe(true);
  });

  it("defaults to flexible urgency and no public phone contact", () => {
    const result = createNeedSchema.safeParse(valid);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.urgency).toBe(0);
      expect(result.data.allowUrgentContact).toBe(false);
    }
  });

  it("defaults postedAs to personal and accepts business", () => {
    const personal = createNeedSchema.safeParse(valid);
    expect(personal.success).toBe(true);
    if (personal.success) expect(personal.data.postedAs).toBe("personal");

    const business = createNeedSchema.safeParse({ ...valid, postedAs: "business" });
    expect(business.success).toBe(true);
    if (business.success) expect(business.data.postedAs).toBe("business");
  });

  it("rejects an unknown postedAs value", () => {
    const result = createNeedSchema.safeParse({ ...valid, postedAs: "anonymous" });
    expect(result.success).toBe(false);
  });

  it("accepts urgent contact only at urgency 7 or above", () => {
    expect(
      createNeedSchema.safeParse({ ...valid, urgency: 7, allowUrgentContact: true }).success
    ).toBe(true);
    expect(
      createNeedSchema.safeParse({ ...valid, urgency: 6, allowUrgentContact: true }).success
    ).toBe(false);
  });

  it("rejects urgency outside the 0–9 scale", () => {
    expect(createNeedSchema.safeParse({ ...valid, urgency: -1 }).success).toBe(false);
    expect(createNeedSchema.safeParse({ ...valid, urgency: 10 }).success).toBe(false);
  });

  it("requires a destination for rideshare posts", () => {
    expect(createNeedSchema.safeParse({ ...valid, needCategory: "rideshare" }).success).toBe(false);
    expect(
      createNeedSchema.safeParse({
        ...valid,
        needCategory: "rideshare",
        destinationName: "Sydney Central, NSW",
      }).success
    ).toBe(true);
  });

  it("rejects negative offerValue", () => {
    const result = createNeedSchema.safeParse({ ...valid, offerValue: -1 });
    expect(result.success).toBe(false);
  });

  it("treats NaN offerValue (empty number input) as unset", () => {
    // RHF valueAsNumber yields NaN for an empty Estimated Value field —
    // posting a need without a value must not fail validation.
    const result = createNeedSchema.safeParse({ ...valid, offerValue: NaN });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.offerValue == null).toBe(true);
    }
    const upd = updateNeedSchema.safeParse({ offerValue: NaN });
    expect(upd.success).toBe(true);
  });

  it("accepts a needValue within bounds and rejects values outside them", () => {
    const ok = createNeedSchema.safeParse({ ...valid, needValue: 250 });
    expect(ok.success).toBe(true);
    if (ok.success) expect(ok.data.needValue).toBe(250);

    expect(createNeedSchema.safeParse({ ...valid, needValue: 0 }).success).toBe(true);
    expect(createNeedSchema.safeParse({ ...valid, needValue: -1 }).success).toBe(false);
    expect(createNeedSchema.safeParse({ ...valid, needValue: 1_000_001 }).success).toBe(false);
    expect(createNeedSchema.safeParse({ ...valid, needValue: 1_000_000 }).success).toBe(true);
  });

  it("treats NaN needValue (empty number input) as unset", () => {
    const result = createNeedSchema.safeParse({ ...valid, needValue: NaN });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.needValue == null).toBe(true);
    }
    const upd = updateNeedSchema.safeParse({ needValue: NaN });
    expect(upd.success).toBe(true);
  });

  it("serialises availableDays to a deduped JSON string for storage", () => {
    const result = createNeedSchema.safeParse({
      ...valid,
      availableDays: ["mon", "wed", "mon", "sat"],
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.availableDays).toBe('["mon","wed","sat"]');
      expect(parseAvailableDays(result.data.availableDays)).toEqual(["mon", "wed", "sat"]);
    }
  });

  it("stores an empty availableDays selection as null", () => {
    const result = createNeedSchema.safeParse({ ...valid, availableDays: [] });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.availableDays).toBeNull();
  });

  it("rejects unknown weekday codes and lists longer than 7", () => {
    expect(createNeedSchema.safeParse({ ...valid, availableDays: ["mon", "funday"] }).success).toBe(
      false
    );
    expect(
      createNeedSchema.safeParse({
        ...valid,
        availableDays: ["mon", "mon", "mon", "mon", "mon", "mon", "mon", "mon"],
      }).success
    ).toBe(false);
  });

  it("updateNeedSchema accepts needValue and availableDays with the same rules", () => {
    const ok = updateNeedSchema.safeParse({ needValue: 120, availableDays: ["fri", "sun"] });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.needValue).toBe(120);
      expect(ok.data.availableDays).toBe('["fri","sun"]');
    }
    expect(updateNeedSchema.safeParse({ needValue: 2_000_000 }).success).toBe(false);
    expect(updateNeedSchema.safeParse({ availableDays: ["noday"] }).success).toBe(false);
    // Explicit null clears a stored value
    const clear = updateNeedSchema.safeParse({ needValue: null, availableDays: null });
    expect(clear.success).toBe(true);
    if (clear.success) {
      expect(clear.data.needValue).toBeNull();
      expect(clear.data.availableDays).toBeNull();
    }
  });
});

describe("parseAvailableDays", () => {
  it("round-trips a stored JSON list", () => {
    expect(parseAvailableDays('["mon","wed","sat"]')).toEqual(["mon", "wed", "sat"]);
  });

  it("returns an empty list for missing or malformed values", () => {
    expect(parseAvailableDays(null)).toEqual([]);
    expect(parseAvailableDays(undefined)).toEqual([]);
    expect(parseAvailableDays("")).toEqual([]);
    expect(parseAvailableDays("not json")).toEqual([]);
    expect(parseAvailableDays('{"mon":true}')).toEqual([]);
  });

  it("drops entries that are not weekday codes", () => {
    expect(parseAvailableDays('["mon","funday",3,"sun"]')).toEqual(["mon", "sun"]);
  });
});

describe("updateNeedSchema", () => {
  it("accepts empty update", () => {
    const result = updateNeedSchema.safeParse({});
    expect(result.success).toBe(true);
  });

  it("accepts partial update", () => {
    const result = updateNeedSchema.safeParse({ title: "Updated title" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.title).toBe("Updated title");
    }
  });

  it("accepts status change", () => {
    const result = updateNeedSchema.safeParse({ status: "archived" });
    expect(result.success).toBe(true);
  });

  it("rejects invalid status", () => {
    const result = updateNeedSchema.safeParse({ status: "deleted" });
    expect(result.success).toBe(false);
  });
});
