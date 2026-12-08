import { describe, it, expect } from "vitest";

import {
  AUTO_EXCHANGE_MODE,
  COMBO_MODE_BY_NEED,
  EXCHANGE_MODES,
  EXCHANGE_MODE_VALUES,
  compatibleExchangeModes,
  deriveNeedType,
  exchangeNeedSide,
  getExchangeMode,
  GIFT_REQUEST_EXPIRY_DAYS,
  giftRequestExpiry,
  GIVEAWAY_DEFAULT_EXPIRY_DAYS,
  GIVEAWAY_MAX_EXPIRY_DAYS,
  giveawayExpiry,
  INCOMPATIBLE_EXCHANGE_MODES,
  type NeedTypeChoice,
} from "./categories";

const DAY_MS = 24 * 60 * 60_000;

describe("generosity expiry", () => {
  it("community asks expire on a fixed server clock", () => {
    const expiry = giftRequestExpiry().getTime();
    expect(expiry).toBeGreaterThan(Date.now() + (GIFT_REQUEST_EXPIRY_DAYS - 1) * DAY_MS);
    expect(expiry).toBeLessThanOrEqual(Date.now() + GIFT_REQUEST_EXPIRY_DAYS * DAY_MS);
  });

  it("giveaways default to 30 days when no valid-until is given", () => {
    const expiry = giveawayExpiry(null).getTime();
    expect(expiry).toBeGreaterThan(Date.now() + (GIVEAWAY_DEFAULT_EXPIRY_DAYS - 1) * DAY_MS);
    expect(expiry).toBeLessThanOrEqual(Date.now() + GIVEAWAY_DEFAULT_EXPIRY_DAYS * DAY_MS);
  });

  it("giveaways keep a member-picked valid-until inside the window", () => {
    const inTenDays = new Date(Date.now() + 10 * DAY_MS);
    expect(giveawayExpiry(inTenDays.toISOString()).getTime()).toBe(inTenDays.getTime());
  });

  it("giveaway valid-until is clamped to the 90-day maximum", () => {
    const inTwoYears = new Date(Date.now() + 730 * DAY_MS);
    const expiry = giveawayExpiry(inTwoYears.toISOString()).getTime();
    expect(expiry).toBeLessThanOrEqual(Date.now() + GIVEAWAY_MAX_EXPIRY_DAYS * DAY_MS);
    expect(expiry).toBeGreaterThan(Date.now() + (GIVEAWAY_MAX_EXPIRY_DAYS - 1) * DAY_MS);
  });

  it("giveaway valid-until in the past snaps to tomorrow", () => {
    const expiry = giveawayExpiry("2020-01-01").getTime();
    expect(expiry).toBeGreaterThan(Date.now());
    expect(expiry).toBeLessThanOrEqual(Date.now() + DAY_MS);
  });

  it("an unparseable valid-until snaps to tomorrow", () => {
    const expiry = giveawayExpiry("not-a-date").getTime();
    expect(expiry).toBeGreaterThan(Date.now());
    expect(expiry).toBeLessThanOrEqual(Date.now() + DAY_MS);
  });
});

describe("EXCHANGE_MODES", () => {
  it("contains all expected categories", () => {
    const values = EXCHANGE_MODES.map((m) => m.value);
    expect(values).toContain("goods-swap");
    expect(values).toContain("skill-swap");
    expect(values).toContain("money-for-anything");
    expect(values).toContain("community-help");
    expect(values).toContain("creative");
    expect(values).toContain("eccentric");
    expect(values).toContain("promotion");
    expect(values).toContain("iou");
  });

  it("has unique values", () => {
    const values = EXCHANGE_MODES.map((m) => m.value);
    expect(new Set(values).size).toBe(values.length);
  });

  it("each mode has required fields", () => {
    for (const mode of EXCHANGE_MODES) {
      expect(mode.value).toBeTruthy();
      expect(mode.label).toBeTruthy();
      expect(mode.color).toMatch(/^(#|var\(--x-)/);
      expect(mode.twText).toContain("text-");
    }
  });
});

describe("EXCHANGE_MODE_VALUES", () => {
  it("matches EXCHANGE_MODES values", () => {
    expect(EXCHANGE_MODE_VALUES).toEqual(EXCHANGE_MODES.map((m) => m.value));
  });
});

describe("getExchangeMode", () => {
  it("returns matching mode", () => {
    const mode = getExchangeMode("goods-swap");
    expect(mode).not.toBeNull();
    expect(mode?.label).toBe("Goods ↔ Goods");
    expect(mode?.color).toBe("var(--x-35e87a)");
  });

  it("returns null for invalid value", () => {
    expect(getExchangeMode("invalid-mode")).toBeNull();
  });

  it("returns null for null/undefined", () => {
    expect(getExchangeMode(null)).toBeNull();
    expect(getExchangeMode(undefined)).toBeNull();
  });

  it("returns null for empty string", () => {
    expect(getExchangeMode("")).toBeNull();
  });
});

describe("INCOMPATIBLE_EXCHANGE_MODES", () => {
  it("has entries for service, item, money", () => {
    expect(INCOMPATIBLE_EXCHANGE_MODES).toHaveProperty("service");
    expect(INCOMPATIBLE_EXCHANGE_MODES).toHaveProperty("item");
    expect(INCOMPATIBLE_EXCHANGE_MODES).toHaveProperty("money");
  });

  it("service incompatibles include goods modes", () => {
    expect(INCOMPATIBLE_EXCHANGE_MODES.service).toContain("goods-swap");
    expect(INCOMPATIBLE_EXCHANGE_MODES.service).toContain("goods-for-service");
  });

  it("item incompatibles include skill modes", () => {
    expect(INCOMPATIBLE_EXCHANGE_MODES.item).toContain("skill-swap");
    expect(INCOMPATIBLE_EXCHANGE_MODES.item).toContain("service-for-goods");
  });

  it("money incompatibles include swap modes", () => {
    expect(INCOMPATIBLE_EXCHANGE_MODES.money).toContain("goods-swap");
    expect(INCOMPATIBLE_EXCHANGE_MODES.money).toContain("skill-swap");
  });

  it("promotion mode is available for every giving offer type", () => {
    for (const offerType of ["service", "item", "money"]) {
      expect(INCOMPATIBLE_EXCHANGE_MODES[offerType]).not.toContain("promotion");
    }
    // Offering nothing in return is the community-ask flow — promo is itself
    // an offer, so it can't be given for nothing.
    expect(INCOMPATIBLE_EXCHANGE_MODES.nothing).toContain("promotion");
  });

  it("iou is a money-side mode: hidden for service/item offers, kept for money", () => {
    expect(INCOMPATIBLE_EXCHANGE_MODES.service).toContain("iou");
    expect(INCOMPATIBLE_EXCHANGE_MODES.item).toContain("iou");
    expect(INCOMPATIBLE_EXCHANGE_MODES.money).not.toContain("iou");
    expect(exchangeNeedSide("iou")).toBe("money");
  });

  it("hire modes split by direction: offering hire keeps goods offers, seeking hire keeps money offers", () => {
    // Offering the use of your gear (hire-for-money) is a goods-side offer.
    expect(INCOMPATIBLE_EXCHANGE_MODES.item).not.toContain("hire-for-money");
    expect(INCOMPATIBLE_EXCHANGE_MODES.service).toContain("hire-for-money");
    expect(INCOMPATIBLE_EXCHANGE_MODES.money).toContain("hire-for-money");
    // Seeking to hire (money-for-hire) is a money-side offer.
    expect(INCOMPATIBLE_EXCHANGE_MODES.money).not.toContain("money-for-hire");
    expect(INCOMPATIBLE_EXCHANGE_MODES.service).toContain("money-for-hire");
    expect(INCOMPATIBLE_EXCHANGE_MODES.item).toContain("money-for-hire");
    expect(exchangeNeedSide("hire-for-money")).toBe("money");
    expect(exchangeNeedSide("money-for-hire")).toBe("goods");
  });

  it("hire modes surface alongside buy/sell on the goods↔money pairs", () => {
    const selling = compatibleExchangeModes("item", "money").map((m) => m.value);
    expect(selling).toContain("goods-for-money");
    expect(selling).toContain("hire-for-money");
    const hiring = compatibleExchangeModes("money", "item").map((m) => m.value);
    expect(hiring).toContain("money-for-goods");
    expect(hiring).toContain("money-for-hire");
  });

  it("all incompatible values are valid exchange modes", () => {
    for (const modes of Object.values(INCOMPATIBLE_EXCHANGE_MODES)) {
      for (const mode of modes) {
        expect(EXCHANGE_MODE_VALUES).toContain(mode);
      }
    }
  });
});

describe("cascade helpers", () => {
  it("classifies every exchange mode's need side", () => {
    for (const mode of EXCHANGE_MODES) {
      expect(["service", "goods", "money", "nothing", "open"]).toContain(
        exchangeNeedSide(mode.value)
      );
    }
    expect(exchangeNeedSide("goods-swap")).toBe("goods");
    expect(exchangeNeedSide("money-for-service")).toBe("service");
    expect(exchangeNeedSide("free-giveaway")).toBe("nothing");
    expect(exchangeNeedSide("eccentric")).toBe("open");
    expect(exchangeNeedSide("nonexistent")).toBe("open");
    expect(exchangeNeedSide(null)).toBe("open");
  });

  it("derives the need-type chip from an existing exchange mode", () => {
    expect(deriveNeedType("goods-swap")).toBe("item");
    expect(deriveNeedType("skill-swap")).toBe("service");
    expect(deriveNeedType("goods-for-money")).toBe("money");
    expect(deriveNeedType("free-giveaway")).toBe("nothing");
    expect(deriveNeedType("eccentric")).toBeNull();
    expect(deriveNeedType(undefined)).toBeNull();
  });

  it("narrows by both sides of the pair", () => {
    // Service for service: the skill swap must survive, goods-needing modes must not.
    const values = compatibleExchangeModes("service", "service").map((m) => m.value);
    expect(values).toContain("skill-swap");
    expect(values).not.toContain("service-for-goods");
    expect(values).not.toContain("service-for-money");
    // Social "open" modes are never hidden by the need side.
    expect(values).toContain("eccentric");
    expect(values).toContain("promotion");
  });

  it("need side alone filters when no offer constraint applies", () => {
    const values = compatibleExchangeModes("money", "item").map((m) => m.value);
    expect(values).toContain("money-for-goods");
    expect(values).not.toContain("money-for-service");
    expect(values).not.toContain("paid-work");
  });

  it("every auto-pair maps to a real mode compatible with that pair", () => {
    for (const [pair, mode] of Object.entries(AUTO_EXCHANGE_MODE)) {
      const [offer, need] = pair.split("+") as [string, NeedTypeChoice];
      expect(EXCHANGE_MODE_VALUES).toContain(mode);
      expect(compatibleExchangeModes(offer, need).map((m) => m.value)).toContain(mode);
    }
  });

  it("ambiguous pairs have no auto mode", () => {
    expect(AUTO_EXCHANGE_MODE["service+item"]).toBeUndefined();
    expect(AUTO_EXCHANGE_MODE["money+service"]).toBeUndefined();
  });

  it("money for money auto-selects the IOU / lending mode", () => {
    expect(AUTO_EXCHANGE_MODE["money+money"]).toBe("iou");
    expect(compatibleExchangeModes("money", "money").map((m) => m.value)).toContain("iou");
  });

  it("no need×offer pair is dead — every pair surfaces a specific (non-open) mode", () => {
    const OPEN = new Set([
      "money-for-anything",
      "free-giveaway",
      "creative",
      "experiences",
      "backpacker-life",
      "promotion",
      "eccentric",
    ]);
    for (const offer of ["service", "item", "money"]) {
      for (const need of ["service", "item", "money"] as NeedTypeChoice[]) {
        const specific = compatibleExchangeModes(offer, need).filter((m) => !OPEN.has(m.value));
        expect(specific.length, `${offer} offering, needing ${need}`).toBeGreaterThan(0);
      }
    }
  });

  it("every mode is reachable from at least one pair", () => {
    for (const mode of EXCHANGE_MODES) {
      if (mode.value.startsWith("combo-for-")) continue; // combos have their own test
      const reachable = ["service", "item", "money", "nothing"].some((offer) =>
        (["service", "item", "money", "nothing"] as NeedTypeChoice[]).some((need) =>
          compatibleExchangeModes(offer, need).some((m) => m.value === mode.value)
        )
      );
      expect(reachable, mode.value).toBe(true);
    }
  });

  it("community asks surface only when offering nothing", () => {
    for (const offer of ["service", "item", "money"]) {
      for (const need of ["service", "item", "money"] as NeedTypeChoice[]) {
        const values = compatibleExchangeModes(offer, need).map((m) => m.value);
        expect(values, `${offer}+${need}`).not.toContain("gift-request");
      }
    }
    // Offer nothing + need a service or goods = the ask flow.
    expect(compatibleExchangeModes("nothing", "service").map((m) => m.value)).toEqual([
      "gift-request",
    ]);
    expect(compatibleExchangeModes("nothing", "item").map((m) => m.value)).toEqual([
      "gift-request",
    ]);
  });

  it("borrow / lend never appears for goods or money offers", () => {
    for (const need of ["service", "item", "money", "nothing"] as NeedTypeChoice[]) {
      expect(compatibleExchangeModes("item", need).map((m) => m.value)).not.toContain(
        "borrow-lend"
      );
      expect(compatibleExchangeModes("money", need).map((m) => m.value)).not.toContain(
        "borrow-lend"
      );
    }
    // Need goods + offer a service is the borrow story: "lend me your ladder,
    // I'll mow your lawn."
    expect(compatibleExchangeModes("service", "item").map((m) => m.value)).toContain("borrow-lend");
  });

  it("the giveaway flow surfaces exactly one mode", () => {
    for (const offer of ["service", "item"]) {
      const values = compatibleExchangeModes(offer, "nothing").map((m) => m.value);
      expect(values).toEqual(["free-giveaway"]);
    }
  });

  it("free-giveaway never appears for a need side that wants something back", () => {
    for (const offer of ["service", "item", "money"]) {
      for (const need of ["service", "item", "money"] as NeedTypeChoice[]) {
        const values = compatibleExchangeModes(offer, need).map((m) => m.value);
        expect(values, `${offer}+${need}`).not.toContain("free-giveaway");
      }
    }
  });

  it("giveaway pairs auto-name themselves", () => {
    expect(AUTO_EXCHANGE_MODE["service+nothing"]).toBe("free-giveaway");
    expect(AUTO_EXCHANGE_MODE["item+nothing"]).toBe("free-giveaway");
  });
});

describe("combo (combination) modes", () => {
  it("never surface on the default single-offer cascade", () => {
    for (const offer of ["service", "item", "money"]) {
      for (const need of ["service", "item", "money"] as NeedTypeChoice[]) {
        const values = compatibleExchangeModes(offer, need).map((m) => m.value);
        expect(values, `${offer}+${need}`).not.toContain("combo-for-service");
        expect(values, `${offer}+${need}`).not.toContain("combo-for-goods");
        expect(values, `${offer}+${need}`).not.toContain("combo-for-money");
      }
    }
  });

  it("multi-offer posts offer ONLY the combo tag, matched to the need side", () => {
    expect(
      compatibleExchangeModes("service", "item", { multiOffer: true }).map((m) => m.value)
    ).toEqual(["combo-for-goods"]);
    expect(
      compatibleExchangeModes("money", "service", { multiOffer: true }).map((m) => m.value)
    ).toEqual(["combo-for-service"]);
    expect(
      compatibleExchangeModes("item", "money", { multiOffer: true }).map((m) => m.value)
    ).toEqual(["combo-for-money"]);
    // No need side picked yet: all three combos, nothing else.
    expect(
      compatibleExchangeModes("service", null, { multiOffer: true }).map((m) => m.value)
    ).toEqual(["combo-for-service", "combo-for-goods", "combo-for-money"]);
  });

  it("maps each need side to its combo mode", () => {
    expect(COMBO_MODE_BY_NEED.service).toBe("combo-for-service");
    expect(COMBO_MODE_BY_NEED.item).toBe("combo-for-goods");
    expect(COMBO_MODE_BY_NEED.money).toBe("combo-for-money");
  });
});
