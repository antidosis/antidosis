/**
 * Wizard + parser round-trip simulation
 * =====================================
 * End-to-end walks of every Relay wizard and a parser→schema battery of
 * realistic call-outs, asserting the FINAL assembled request bodies safeParse
 * against the real Zod schemas the API routes validate with
 * (src/lib/schemas). No mocks of categories/suburbs — the point is to prove
 * the terminal flow and the API contract agree. Everything is in-memory:
 * no fetch, no DB, no storage (cleared after each test).
 */

import { afterEach, describe, expect, it } from "vitest";

import { EXCHANGE_MODE_VALUES, INCOMPATIBLE_EXCHANGE_MODES } from "@/lib/categories";
import { CENTRAL_COAST_SUBURBS } from "@/lib/data/central-coast-suburbs";
import { createCredentialSchema } from "@/lib/schemas/credentials";
import { createNeedSchema, updateNeedSchema } from "@/lib/schemas/needs";
import { createReviewSchema } from "@/lib/schemas/reviews";

import { isSaleListing, parseCallOut, type CallOutDraft } from "./terminal-agent";
import type { WizardState } from "./terminal-session";
import { buildNeedSubmitBody } from "./terminal-submit";
import {
  advanceWizard,
  createCallOutWizard,
  createEditNeedWizard,
  createReviewWizard,
  createWizard,
  getSteps,
} from "./terminal-wizard";

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

// ─── Walk helpers ────────────────────────────────────────────

function walk(wizard: WizardState, inputs: string[]): WizardState {
  let w = wizard;
  for (const input of inputs) {
    w = advanceWizard(w, input).state;
  }
  return w;
}

/** Inputs the auto-driver gives each field when a draft leaves it missing. */
const AUTO_ANSWERS: Record<string, string> = {
  postMode: "quick",
  title: "Simulated need title",
  description: "A simulated description that is comfortably long enough.",
  needValue: "",
  deadline: "",
  timeRange: "",
  images: "",
  offerType: "money",
  needCategory: "",
  offerDescription: "$50 cash on completion",
  offerValue: "",
  offerImages: "",
  requiredSkills: "",
  requiresContract: "no",
  postedAs: "1",
  locationName: "Woy Woy",
  destinationName: "Gosford",
};

/** Answer every remaining step with sensible inputs until the review step. */
function driveToReview(start: WizardState): WizardState {
  let w = start;
  for (let i = 0; i < 40; i++) {
    const steps = getSteps(w.type, w.data);
    const step = steps[w.step];
    if (!step || step.type === "review") return w;
    w = advanceWizard(w, AUTO_ANSWERS[step.field] ?? "").state;
  }
  throw new Error(`wizard ${start.type} never reached its review step`);
}

function expectSafeParse<T>(result: { success: boolean; error?: { issues: unknown } }, label: T) {
  if (!result.success) {
    throw new Error(`schema rejected ${String(label)}: ${JSON.stringify(result.error?.issues)}`);
  }
}

/** The exchange-mode invariants the API relies on must hold for any body. */
function assertCompatiblePair(body: Record<string, unknown>) {
  const category = body.needCategory;
  if (typeof category !== "string" || !category) return;
  expect(EXCHANGE_MODE_VALUES).toContain(category);
  const incompatible = INCOMPATIBLE_EXCHANGE_MODES[String(body.offerType)] ?? [];
  expect(incompatible).not.toContain(category);
}

const FORMATTED_SUBURB = /^[a-z0-9]+(?:_[a-z0-9]+)*_\d{4}$/;

// ─── 1. Full wizard walks ────────────────────────────────────

describe("quick post wizard — full walk", () => {
  const QUICK_INPUTS = [
    "quick", // postMode
    "Fix the garden gate", // title
    "The gate hinge is broken and the latch doesn't catch anymore.", // description
    "money", // offerType
    "$60 cash", // offerDescription
    "Terrigal", // locationName
  ];

  it("asks exactly the essential steps in order, then reviews", () => {
    let w = createWizard("post");
    expect(w.prompt).toContain("How do you want to post?");

    w = advanceWizard(w, "quick").state;
    expect(w.prompt).toContain("What do you need?");

    w = advanceWizard(w, "Fix the garden gate").state;
    expect(w.prompt).toContain("Tell us more");

    w = advanceWizard(w, "The gate hinge is broken and the latch doesn't catch anymore.").state;
    expect(w.prompt).toContain("What are you offering in return?");

    w = advanceWizard(w, "money").state;
    expect(w.prompt).toContain("Describe what you're offering");

    w = advanceWizard(w, "$60 cash").state;
    expect(w.prompt).toContain("Where are you based?");

    w = advanceWizard(w, "Terrigal").state;
    expect(w.prompt).toContain("Ready to Post?");
    expect(w.prompt).toContain("TERRIGAL, NSW, 2260");

    const result = advanceWizard(w, "/yes");
    expect(result.done).toBe(true);
    expect(result.cancelled).toBe(false);
  });

  it("final body safeParses createNeedSchema", () => {
    const w = walk(createWizard("post"), QUICK_INPUTS);
    const body = buildNeedSubmitBody("post", w.data);
    expect(body.locationName).toBe("terrigal_2260");
    expect(body.offerType).toBe("money");
    expect(body.images).toEqual([]);
    expect(body.offerImages).toEqual([]);
    expect(body.postedAs).toBe("personal");
    expectSafeParse(createNeedSchema.safeParse(body), "quick post body");
    assertCompatiblePair(body);
  });

  it("/back steps to the previous prompt without losing data", () => {
    const w = walk(createWizard("post"), QUICK_INPUTS.slice(0, 5));
    expect(w.prompt).toContain("Where are you based?");
    const back = advanceWizard(w, "/back");
    expect(back.goBack).toBe(true);
    expect(back.state.prompt).toContain("Describe what you're offering");
    expect(back.state.data.offerDescription).toBe("$60 cash");
    expect(back.state.data.title).toBe("Fix the garden gate");
  });

  it("/cancel aborts mid-walk from any step", () => {
    for (const prefix of [0, 2, 4]) {
      const w = walk(createWizard("post"), QUICK_INPUTS.slice(0, prefix));
      const result = advanceWizard(w, "/cancel");
      expect(result.cancelled).toBe(true);
      expect(result.done).toBe(true);
    }
  });

  it("validation errors keep the member on the same step", () => {
    let w = advanceWizard(createWizard("post"), "quick").state;
    const short = advanceWizard(w, "hi");
    expect(short.state.step).toBe(1);
    expect(short.state.prompt).toContain("Too short");
    w = advanceWizard(short.state, "Fix the garden gate").state;
    const thin = advanceWizard(w, "broken");
    expect(thin.state.step).toBe(2);
    expect(thin.state.prompt).toContain("Too short");
  });

  it("rejects a non-pilot suburb and accepts its formatted form", () => {
    const w = walk(createWizard("post"), QUICK_INPUTS.slice(0, 5));
    const bad = advanceWizard(w, "Sydney");
    expect(bad.state.step).toBe(5);
    expect(bad.state.prompt).toContain("Not a valid Central Coast suburb");
    const good = advanceWizard(bad.state, "terrigal_2260");
    expect(good.state.data.locationName).toBe("terrigal_2260");
  });
});

describe("detailed post wizard — every field", () => {
  const DETAILED_INPUTS = [
    "detailed", // postMode
    "Fix the leaky kitchen tap", // title
    "The tap under the kitchen sink has been dripping for a week straight.", // description
    "120", // needValue
    "2026-07-01", // deadline
    "2 hours", // timeRange
    "https://example.com/tap.jpg", // images
    "money", // offerType
    "paid-work", // needCategory
    "$80 cash on completion", // offerDescription
    "80", // offerValue
    "https://example.com/cash.jpg", // offerImages
    "plumbing, handyman", // requiredSkills
    "yes", // requiresContract
    "2", // postedAs → business
    "Gosford", // locationName
  ];

  it("walks every field and reviews with all values", () => {
    const w = walk(createWizard("post"), DETAILED_INPUTS);
    expect(w.prompt).toContain("Ready to Post?");
    for (const fragment of [
      "Ask Value",
      "$120",
      "Deadline",
      "2026-07-01",
      "Need Photos",
      "1 attached",
      "Paid",
      "$80 cash on completion",
      "$80",
      "Offer Photos",
      "plumbing, handyman",
      "Required",
      "Business",
      "GOSFORD, NSW, 2250",
    ]) {
      expect(w.prompt).toContain(fragment);
    }
    expect(advanceWizard(w, "/yes").done).toBe(true);
  });

  it("final body safeParses createNeedSchema with every field populated", () => {
    const w = walk(createWizard("post"), DETAILED_INPUTS);
    const body = buildNeedSubmitBody("post", w.data);
    expect(body).toMatchObject({
      title: "Fix the leaky kitchen tap",
      needCategory: "paid-work",
      offerType: "money",
      offerValue: 80,
      needValue: 120,
      locationName: "gosford_2250",
      deadline: "2026-07-01",
      timeRange: "2 hours",
      images: ["https://example.com/tap.jpg"],
      offerImages: ["https://example.com/cash.jpg"],
      requiredSkills: ["plumbing", "handyman"],
      requiresContract: true,
      postedAs: "business",
    });
    expectSafeParse(createNeedSchema.safeParse(body), "detailed post body");
    assertCompatiblePair(body);
  });

  it("/edit <number> and /edit <field> jump back and resume forward", () => {
    const w = walk(createWizard("post"), DETAILED_INPUTS);
    const byNumber = advanceWizard(w, "/edit 2");
    expect(byNumber.state.step).toBe(1);
    expect(byNumber.state.prompt).toContain("What do you need?");

    const byName = advanceWizard(w, "/edit deadline");
    expect(byName.state.prompt).toContain("When does this need to be done by?");
    const changed = advanceWizard(byName.state, "2026-08-15");
    expect(changed.state.data.deadline).toBe("2026-08-15");
    // /edit resumes forward through the remaining steps — re-answer them
    const rest = walk(changed.state, [
      "2 hours",
      "1,3",
      "https://example.com/tap.jpg",
      "money",
      "paid-work",
      "$80 cash on completion",
      "80",
      "https://example.com/cash.jpg",
      "plumbing, handyman",
      "yes",
      "2",
      "Gosford",
    ]);
    expect(rest.prompt).toContain("Ready to Post?");
    expect(rest.data.deadline).toBe("2026-08-15");
  });

  it("rejects an out-of-range /edit target and re-shows the review", () => {
    const w = walk(createWizard("post"), DETAILED_INPUTS);
    const result = advanceWizard(w, "/edit 99");
    expect(result.state.prompt).toContain("Invalid step");
    expect(result.state.prompt).toContain("Ready to Post?");
  });

  it("rejects a deadline in the wrong format and an over-max offer value", () => {
    const w = walk(createWizard("post"), DETAILED_INPUTS.slice(0, 4));
    const badDate = advanceWizard(w, "01/07/2026");
    expect(badDate.state.step).toBe(4);
    expect(badDate.state.prompt).toContain("YYYY-MM-DD");

    const atValue = walk(createWizard("post"), DETAILED_INPUTS.slice(0, 10));
    const badValue = advanceWizard(atValue, "-5");
    expect(badValue.state.step).toBe(10);
    expect(badValue.state.prompt).toContain("Minimum value is 0");
  });

  it("rejects an over-max need value", () => {
    const atNeedValue = walk(createWizard("post"), DETAILED_INPUTS.slice(0, 3));
    const badValue = advanceWizard(atNeedValue, "99999999");
    expect(badValue.state.step).toBe(3);
    expect(badValue.state.prompt).toContain("Maximum value is 1000000");
  });
});

describe("rideshare post wizard", () => {
  const RIDE_INPUTS = [
    "detailed", // postMode
    "Lift to Gosford on Tuesday", // title
    "Need a lift into Gosford for a morning appointment.", // description
    "", // needValue
    "", // deadline
    "", // timeRange
    "", // images
    "money", // offerType
    "rideshare", // needCategory
  ];

  it("inserts the destination step right after the category pick", () => {
    const w = walk(createWizard("post"), RIDE_INPUTS);
    expect(w.prompt).toContain("Where is the ride to?");
  });

  it("validates the destination as a Central Coast suburb", () => {
    const w = walk(createWizard("post"), RIDE_INPUTS);
    const bad = advanceWizard(w, "Newcastle");
    expect(bad.state.prompt).toContain("Not a valid Central Coast suburb");
    const good = advanceWizard(bad.state, "Gosford");
    expect(good.state.data.destinationName).toBe("gosford_2250");
  });

  it("stores origin and destination formatted and safeParses", () => {
    const w = walk(createWizard("post"), [
      ...RIDE_INPUTS,
      "Gosford", // destinationName
      "$25 petrol money", // offerDescription
      "25", // offerValue
      "", // offerImages
      "", // requiredSkills
      "no", // requiresContract
      "1", // postedAs
      "Woy Woy", // locationName
    ]);
    const body = buildNeedSubmitBody("post", w.data);
    expect(body.locationName).toBe("woy_woy_2256");
    expect(body.destinationName).toBe("gosford_2250");
    expectSafeParse(createNeedSchema.safeParse(body), "rideshare body");
    assertCompatiblePair(body);
  });

  it("proves the schema rejects a rideshare with no destination", () => {
    const w = walk(createWizard("post"), [
      ...RIDE_INPUTS,
      "Gosford",
      "$25 petrol money",
      "25",
      "",
      "",
      "no",
      "1",
      "Woy Woy",
    ]);
    const body = buildNeedSubmitBody("post", w.data);
    const without = { ...body };
    delete without.destinationName;
    const result = createNeedSchema.safeParse(without);
    expect(result.success).toBe(false);
  });

  it("quick mode asks the destination before the review", () => {
    const w = walk(createWizard("post"), [
      "quick",
      "Lift to Gosford",
      "Need a lift into Gosford on Tuesday morning.",
      "money",
      "$25 petrol money",
      "Woy Woy",
    ]);
    // Category isn't asked in quick mode — set it via /edit on the review.
    const edit = advanceWizard(w, "/edit category");
    const answered = advanceWizard(edit.state, "rideshare");
    expect(answered.state.prompt).toContain("Where is the ride to?");
    const done = advanceWizard(answered.state, "Gosford");
    expect(done.state.prompt).toContain("Ready to Post?");
    expect(done.state.prompt).toContain("Destination");
  });

  it("switching the category away from rideshare drops the destination", () => {
    const w = walk(createWizard("post"), [
      ...RIDE_INPUTS,
      "Gosford",
      "$25 petrol money",
      "25",
      "",
      "",
      "no",
      "1",
      "Woy Woy",
    ]);
    const edit = advanceWizard(w, "/edit category");
    const changed = advanceWizard(edit.state, "paid-work");
    expect(changed.state.data.destinationName).toBeUndefined();
  });
});

describe("edit need wizard", () => {
  const existingNeed = {
    id: "n1",
    status: "open",
    title: "Lift to Gosford",
    description: "Need a lift to Gosford on Tuesday morning",
    needCategory: "rideshare",
    offerType: "money",
    offerDescription: "$25 petrol money",
    offerValue: "25",
    locationName: "woy_woy_2256",
    destinationName: "gosford_2250",
    deadline: "2026-07-01T00:00:00.000Z",
    timeRange: "1 hour",
    requiredSkills: ["driving"],
    requiresContract: false,
  };

  function makeEditWizard() {
    return createEditNeedWizard(
      existingNeed as unknown as Parameters<typeof createEditNeedWizard>[0]
    );
  }

  it("excludes creation-only fields from the step list", () => {
    const fields = getSteps("edit_need", makeEditWizard().data).map((s) => s.field);
    for (const excluded of ["postMode", "postedAs", "images", "offerImages"]) {
      expect(fields).not.toContain(excluded);
    }
    expect(fields).toEqual([
      "title",
      "description",
      "deadline",
      "timeRange",
      "offerType",
      "needCategory",
      "destinationName",
      "offerDescription",
      "offerValue",
      "requiredSkills",
      "requiresContract",
      "locationName",
      "_review",
    ]);
  });

  it("walks every step, keeping pre-populated values on optional skips", () => {
    const w = walk(makeEditWizard(), [
      "Lift to Gosford hospital", // title
      "Need a lift to Gosford hospital on Tuesday morning", // description
      "", // deadline — optional skip keeps the pre-populated value
      "", // timeRange — same
      "money", // offerType
      "rideshare", // needCategory
      "Gosford", // destinationName
      "$30 petrol money", // offerDescription
      "30", // offerValue
      "driving, navigation", // requiredSkills
      "no", // requiresContract
      "Woy Woy", // locationName
    ]);
    expect(w.prompt).toContain("Save Changes?");
    expect(w.data.deadline).toBe("2026-07-01");
    expect(w.data.timeRange).toBe("1 hour");

    const body = buildNeedSubmitBody("edit_need", w.data);
    // Creation-only fields must never ship in a PATCH — they'd wipe photos
    // and flip a business post back to personal.
    expect(body).not.toHaveProperty("images");
    expect(body).not.toHaveProperty("offerImages");
    expect(body).not.toHaveProperty("postedAs");
    expect(body).not.toHaveProperty("postMode");
    expect(body).toMatchObject({
      title: "Lift to Gosford hospital",
      destinationName: "gosford_2250",
      locationName: "woy_woy_2256",
      requiredSkills: ["driving", "navigation"],
      deadline: "2026-07-01",
    });
    expectSafeParse(updateNeedSchema.safeParse(body), "edit need body");
    assertCompatiblePair(body);
  });

  it("/yes confirms the edit and /cancel aborts it", () => {
    const w = walk(makeEditWizard(), [
      "Lift to Gosford hospital",
      "Need a lift to Gosford hospital on Tuesday morning",
      "",
      "",
      "money",
      "rideshare",
      "Gosford",
      "$30 petrol money",
      "30",
      "driving",
      "no",
      "Woy Woy",
    ]);
    expect(advanceWizard(w, "/yes").done).toBe(true);

    const midway = walk(makeEditWizard(), ["New title here"]);
    const cancelled = advanceWizard(midway, "/cancel");
    expect(cancelled.cancelled).toBe(true);
  });

  it("validates edits against the same rules as posting", () => {
    const w = walk(makeEditWizard(), ["Hi"]);
    expect(w.step).toBe(0);
    expect(w.prompt).toContain("Too short");
  });
});

describe("review wizard", () => {
  const DEALS = [
    { value: "3fa85f64-5717-4562-b3fc-2c963f66afa6", label: "Contract: Fix roof" },
    { value: "9b2f1c3e-1234-4cde-9f01-abcdef012345", label: "Acceptance: Paint fence" },
  ];
  const RECEIVER_ID = "5c1a2b3d-4e5f-4a6b-8c9d-0e1f2a3b4c5d";

  it("lists the completed deals and maps a numeric pick to the deal id", () => {
    let w = createReviewWizard(DEALS);
    expect(w.prompt).toContain("Contract: Fix roof");
    expect(w.prompt).toContain("Acceptance: Paint fence");
    w = advanceWizard(w, "2").state;
    expect(w.data.targetId).toBe("9b2f1c3e-1234-4cde-9f01-abcdef012345");
  });

  it("rejects an out-of-range deal pick", () => {
    const w = createReviewWizard(DEALS);
    const result = advanceWizard(w, "7");
    expect(result.state.step).toBe(0);
    expect(result.state.prompt).toContain("Please choose a number between 1 and 2");
  });

  it("enforces the 1-10 rating bounds", () => {
    let w = advanceWizard(createReviewWizard(DEALS), "1").state;
    for (const bad of ["0", "11", "eleven"]) {
      const result = advanceWizard(w, bad);
      expect(result.state.step).toBe(1);
      expect(result.state.prompt).toContain("Please choose");
    }
    w = advanceWizard(w, "7").state;
    expect(w.data.rating).toBe(7);
  });

  it("/back from the comment step returns to the rating", () => {
    let w = advanceWizard(createReviewWizard(DEALS), "1").state;
    w = advanceWizard(w, "9").state;
    expect(w.prompt).toContain("Public comment");
    const back = advanceWizard(w, "/back");
    expect(back.state.prompt).toContain("Rating (1-10)");
  });

  it("full walk produces a body that safeParses createReviewSchema", () => {
    let w = createReviewWizard(DEALS);
    w = advanceWizard(w, "1").state; // deal pick
    w = advanceWizard(w, "9").state; // rating
    w = advanceWizard(w, "Fixed the roof quickly and tidied up after.").state; // comment
    w = advanceWizard(w, "Turned up late on day two.").state; // privateFeedback
    expect(w.prompt).toContain("Ready to Submit?");
    expect(w.prompt).toContain("9/10");
    expect(advanceWizard(w, "/yes").done).toBe(true);

    // Mirror submitWizard's payload construction (terminal-client.tsx)
    const body = {
      rating: w.data.rating,
      comment: w.data.comment || undefined,
      privateFeedback: w.data.privateFeedback || undefined,
      contractId: DEALS[0].value,
      receiverId: RECEIVER_ID,
    };
    const parsed = createReviewSchema.safeParse(body);
    expectSafeParse(parsed, "review body");
    if (parsed.success) {
      expect(parsed.data.rating).toBe(9);
      expect(parsed.data.contractId).toBe(DEALS[0].value);
    }
  });

  it("skipping both optional texts still safeParses", () => {
    let w = createReviewWizard(DEALS);
    w = advanceWizard(w, "1").state;
    w = advanceWizard(w, "10").state;
    w = advanceWizard(w, "").state; // comment skipped
    w = advanceWizard(w, "").state; // privateFeedback skipped
    const body = {
      rating: w.data.rating,
      comment: w.data.comment || undefined,
      privateFeedback: w.data.privateFeedback || undefined,
      contractId: DEALS[0].value,
      receiverId: RECEIVER_ID,
    };
    expectSafeParse(createReviewSchema.safeParse(body), "bare review body");
  });

  it("/cancel aborts the review", () => {
    const w = advanceWizard(createReviewWizard(DEALS), "1").state;
    expect(advanceWizard(w, "/cancel").cancelled).toBe(true);
  });
});

describe("credential wizard", () => {
  const FULL_INPUTS = [
    "wwcc", // type
    "Working With Children Check", // title
    "Volunteer", // subType
    "NSW WWCC for volunteer work with children.", // description
    "WWC1234567E", // documentNumber
    "NSW Office of the Children's Guardian", // issuedBy
    "2026-01-15", // issuedAt
    "2031-01-14", // expiresAt
    "yes", // isPublic
  ];

  it("walks every step and reviews", () => {
    const w = walk(createWizard("credential"), FULL_INPUTS);
    expect(w.prompt).toContain("Ready to Save?");
    expect(w.prompt).toContain("Working With Children Check");
    expect(w.prompt).toContain("Public: Yes");
    expect(advanceWizard(w, "/yes").done).toBe(true);
  });

  it("maps a numeric type pick to its credential value", () => {
    const w = advanceWizard(createWizard("credential"), "8");
    expect(w.state.data.type).toBe("wwcc");
  });

  it("/back from the title returns to the type pick", () => {
    const w = advanceWizard(createWizard("credential"), "license").state;
    const back = advanceWizard(w, "/back");
    expect(back.state.prompt).toContain("Credential type:");
  });

  it("full walk body safeParses createCredentialSchema", () => {
    const w = walk(createWizard("credential"), FULL_INPUTS);
    // Mirror submitWizard's credential body construction
    const body = {
      type: w.data.type,
      title: w.data.title,
      subType: w.data.subType || undefined,
      description: w.data.description || undefined,
      documentNumber: w.data.documentNumber || undefined,
      issuedBy: w.data.issuedBy || undefined,
      issuedAt: w.data.issuedAt || undefined,
      expiresAt: w.data.expiresAt || undefined,
      isPublic: !!w.data.isPublic,
    };
    const parsed = createCredentialSchema.safeParse(body);
    expectSafeParse(parsed, "credential body");
    if (parsed.success) {
      expect(parsed.data.type).toBe("wwcc");
      expect(parsed.data.isPublic).toBe(true);
    }
  });

  it("skipping every optional still safeParses", () => {
    const w = walk(createWizard("credential"), [
      "license",
      "Driver License",
      "",
      "",
      "",
      "",
      "",
      "no",
    ]);
    const body = {
      type: w.data.type,
      title: w.data.title,
      subType: w.data.subType || undefined,
      description: w.data.description || undefined,
      documentNumber: w.data.documentNumber || undefined,
      issuedBy: w.data.issuedBy || undefined,
      issuedAt: w.data.issuedAt || undefined,
      expiresAt: w.data.expiresAt || undefined,
      isPublic: !!w.data.isPublic,
    };
    const parsed = createCredentialSchema.safeParse(body);
    expectSafeParse(parsed, "bare credential body");
    if (parsed.success) expect(parsed.data.isPublic).toBe(false);
  });

  it("rejects a bad type and a bad issue date", () => {
    const badType = advanceWizard(createWizard("credential"), "passport");
    expect(badType.state.step).toBe(0);
    expect(badType.state.prompt).toContain("Please choose");

    const w = walk(createWizard("credential"), ["license", "Driver License", "", "", "", ""]);
    const badDate = advanceWizard(w, "15/01/2026");
    expect(badDate.state.step).toBe(6);
    expect(badDate.state.prompt).toContain("YYYY-MM-DD");
  });

  it("/cancel aborts the credential", () => {
    const w = advanceWizard(createWizard("credential"), "license").state;
    expect(advanceWizard(w, "/cancel").cancelled).toBe(true);
  });
});

// ─── 2. Parser → schema round-trip battery ───────────────────

interface CallOutCase {
  text: string;
  /** Expected draft fragments (undefined = field must be absent). */
  expect?: Partial<CallOutDraft>;
  /** Expected completeness before auto-answering missing fields. */
  complete?: boolean;
}

const CALLOUT_BATTERY: CallOutCase[] = [
  {
    text: "I need a plumber in Gosford, offering $80",
    expect: {
      offerType: "money",
      offerValue: "80",
      locationName: "gosford_2250",
      title: "Plumber",
    },
    complete: true,
  },
  {
    text: "Looking for a babysitter for 3 kids in Terrigal, in exchange for $25 an hour",
    expect: {
      offerType: "money",
      offerValue: "25",
      locationName: "terrigal_2260",
      needCategory: "care-support",
      title: "Babysitter for 3 kids",
    },
    complete: true,
  },
  {
    // Origin AND destination in one broadcast — both must pre-fill.
    text: "I need a lift to Gosford, I'm in Woy Woy offering $20 for fuel",
    expect: {
      offerType: "money",
      offerValue: "20",
      needCategory: "rideshare",
      locationName: "woy_woy_2256",
      destinationName: "gosford_2250",
    },
    // Complete only when the parsed destination pre-fill survives into the
    // wizard (regression: createCallOutWizard used to drop draft.destinationName,
    // forcing the member to re-type it).
    complete: true,
  },
  {
    text: "Looking for a shout out to my 5k followers in exchange for a professional photo shoot",
    expect: { offerType: "service", needCategory: "promotion" },
  },
  {
    // "for Alison" must not pin the need to Alison, NSW.
    text: "I need help picking a gift for Alison, offering $30",
    expect: { offerType: "money", offerValue: "30", locationName: undefined },
    complete: false,
  },
  {
    text: "anyone have a trailer I could borrow this weekend, offering $20",
    expect: { offerType: "money", offerValue: "20", needCategory: "money-for-hire" },
    complete: false,
  },
  {
    text: "I need to borrow a ladder, offering $20 cash",
    expect: { offerType: "money", needCategory: "money-for-hire" },
    complete: false,
  },
  {
    // Voice-style rambling: filler words, no punctuation discipline.
    text: "i need someone to fix my leaky kitchen tap um its been dripping for like a week now in woy woy and yeah i can pay 80 bucks or so",
    expect: { offerType: "money", offerValue: "80", locationName: "woy_woy_2256" },
    complete: true,
  },
  {
    text: "does anyone have a kayak trailer I can borrow for the weekend offering $15",
    expect: { offerType: "money", offerValue: "15", needCategory: "money-for-hire" },
    complete: false,
  },
  {
    text: "I need my lawn mowed in Bateau Bay, offering to teach you guitar",
    expect: { offerType: "service", locationName: "bateau_bay_2261" },
    complete: true,
  },
  {
    text: "I need a hand moving a piano this Saturday, offering $120 cash",
    expect: { offerType: "money", offerValue: "120" },
    complete: false, // no location in the broadcast
  },
  {
    text: "can someone help me assemble flat pack furniture in Erina offering $60",
    expect: { offerType: "money", offerValue: "60", locationName: "erina_2250" },
    complete: true,
  },
  {
    text: "I want someone to walk my dog in Terrigal while im away, in exchange for house sitting your place",
    expect: { offerType: "service", locationName: "terrigal_2260" },
    complete: true,
  },
  {
    text: "I need a ride to Gosford hospital on Tuesday offering $25 petrol money",
    expect: {
      offerType: "money",
      offerValue: "25",
      needCategory: "rideshare",
      destinationName: "gosford_2250",
    },
    complete: false, // no origin suburb — wizard asks for it
  },
  {
    text: "i need a web designer to build my small business site offering $500",
    expect: { offerType: "money", offerValue: "500", needCategory: "creative" },
    complete: false,
  },
  {
    text: "after a babysitter for friday night in Narara, i'll pay $30",
    expect: {
      offerType: "money",
      offerValue: "30",
      needCategory: "care-support",
      locationName: "narara_2250",
    },
    complete: true,
  },
  {
    text: "ISO a handyman in Terrigal to hang a door, offering $90",
    expect: { offerType: "money", offerValue: "90", locationName: "terrigal_2260" },
    complete: true,
  },
  {
    // Giveaway broadcast with its own opening — no "I need" required.
    text: "Giving away a couch, free pickup in Gosford",
    expect: {
      offerType: "item",
      needCategory: "free-giveaway",
      offerValue: undefined,
      locationName: "gosford_2250",
    },
    complete: true,
  },
  {
    text: "I need this old fridge gone — free to a good home, in Woy Woy",
    expect: { offerType: "item", needCategory: "free-giveaway", locationName: "woy_woy_2256" },
    complete: true,
  },
  {
    // "for free" mid-broadcast still makes the poster the giver.
    text: "I need someone to take my old mattress for free, pickup in Terrigal",
    expect: { offerType: "item", needCategory: "free-giveaway", locationName: "terrigal_2260" },
    complete: true,
  },
  {
    // Asking for free help is a request, not a giveaway — money offer intact.
    text: "I need free help moving a couch, offering $50",
    expect: { offerType: "money", offerValue: "50", needCategory: undefined },
    complete: false,
  },
  {
    // Community ask: need-side free phrasing, nothing offered in return.
    text: "I need free help moving a couch",
    expect: {
      offerType: "nothing",
      needCategory: "gift-request",
      offerValue: undefined,
    },
    complete: false, // no location in the broadcast
  },
  {
    // "can't afford" opens a call-out in its own right — no "I need".
    text: "can't afford a plumber in Gosford",
    expect: {
      offerType: "nothing",
      needCategory: "gift-request",
      locationName: "gosford_2250",
    },
    complete: true,
  },
  {
    text: "looking for someone to fix my fence for free in Terrigal",
    expect: {
      offerType: "nothing",
      needCategory: "gift-request",
      locationName: "terrigal_2260",
    },
    complete: true,
  },
  {
    // Giver-side "for free" still wins — a giveaway, never an ask.
    text: "Giving away my old kayak for free, pickup in Gosford",
    expect: {
      offerType: "item",
      needCategory: "free-giveaway",
      locationName: "gosford_2250",
    },
    complete: true,
  },
];

describe("parser → wizard → schema round-trip battery", () => {
  for (const { text, expect: expected, complete } of CALLOUT_BATTERY) {
    it(`round-trips: "${text.slice(0, 60)}${text.length > 60 ? "…" : ""}"`, () => {
      const draft = parseCallOut(text, CENTRAL_COAST_SUBURBS);
      expect(draft, "call-out should parse into a draft").not.toBeNull();
      if (!draft) return;
      if (expected) {
        for (const [key, value] of Object.entries(expected)) {
          expect(draft[key as keyof CallOutDraft], `draft.${key}`).toBe(value);
        }
      }

      const { wizard, complete: isComplete } = createCallOutWizard(draft);
      if (complete !== undefined) expect(isComplete, "draft completeness").toBe(complete);

      const atReview = driveToReview(wizard);
      expect(getSteps("post", atReview.data)[atReview.step].type).toBe("review");
      expect(advanceWizard(atReview, "/yes").done).toBe(true);

      const body = buildNeedSubmitBody("post", atReview.data);
      const parsed = createNeedSchema.safeParse(body);
      expectSafeParse(parsed, `body for "${text}"`);
      assertCompatiblePair(body);

      // Suburbs always ship in the formatted snake_case form.
      if (typeof body.locationName === "string" && body.locationName) {
        expect(body.locationName).toMatch(FORMATTED_SUBURB);
      }
      if (typeof body.destinationName === "string" && body.destinationName) {
        expect(body.destinationName).toMatch(FORMATTED_SUBURB);
      }
      // A rideshare body always carries its destination.
      if (body.needCategory === "rideshare") {
        expect(typeof body.destinationName).toBe("string");
      }
      // The description keeps the original broadcast.
      expect(body.description).toBe(text.trim());
    });
  }

  it("the incompatible category/offerType pairs never survive the round-trip", () => {
    // Force the worst case: drafts whose inferred category clashes with the
    // offer type must have the category dropped by parser or wizard.
    const clash: CallOutDraft = {
      title: "Buy a used trailer",
      description: "Looking to buy a used trailer for weekend trips",
      offerType: "service",
      offerDescription: "I'll fix your fence in return",
      needCategory: "money-for-goods", // incompatible with offerType=service
      locationName: "gosford_2250",
    };
    const { wizard } = createCallOutWizard(clash);
    expect(wizard.data.needCategory).toBeUndefined();
    const atReview = driveToReview(wizard);
    const body = buildNeedSubmitBody("post", atReview.data);
    expectSafeParse(createNeedSchema.safeParse(body), "clash body");
    assertCompatiblePair(body);
  });
});

describe("giveaway round-trip", () => {
  it("a giveaway broadcast posts free-form: no money, no contract question", () => {
    const draft = parseCallOut(
      "Giving away a couch, free pickup in Gosford",
      CENTRAL_COAST_SUBURBS
    );
    expect(draft, "giveaway broadcast should parse into a draft").not.toBeNull();
    if (!draft) return;
    const { wizard, complete } = createCallOutWizard(draft);
    expect(complete).toBe(true);

    // The flow never contains the contract or dollar-value steps.
    const fields = getSteps("post", wizard.data).map((s) => s.field);
    expect(fields).not.toContain("requiresContract");
    expect(fields).not.toContain("offerValue");
    expect(fields).not.toContain("needValue");
    // A giveaway's need side is "nothing" — no need-photos step — but the
    // member-picked valid-until date and offer photos stay (checked in
    // detailed mode, which asks every option).
    const detailedFields = getSteps("post", { ...wizard.data, postMode: "detailed" }).map(
      (s) => s.field
    );
    expect(detailedFields).not.toContain("images");
    expect(detailedFields).toContain("deadline");
    expect(detailedFields).toContain("offerImages");
    // The review names the giveaway instead of showing a contract question.
    expect(wizard.prompt).toContain("Free — nothing in return, no contract");
    expect(wizard.prompt).toContain("runs until the valid-until date (default 30 days)");
    expect(advanceWizard(wizard, "/yes").done).toBe(true);

    const body = buildNeedSubmitBody("post", wizard.data);
    expect(body.needCategory).toBe("free-giveaway");
    expect(body.offerType).toBe("item");
    expect(body.requiresContract).toBe(false);
    expect(body.offerValue).toBeUndefined();
    expectSafeParse(createNeedSchema.safeParse(body), "giveaway body");
    assertCompatiblePair(body);
  });

  it("picking the giveaway category mid-wizard skips the contract question", () => {
    let w = createWizard("post");
    for (const input of [
      "detailed",
      "Free couch",
      "A decent couch, free to a good home",
      "", // needValue
      "2026-12-01", // deadline — answered before the category is known; a
      // giveaway keeps it as the member-picked valid-until date
      "", // timeRange
      "", // images
      "item", // offerType
      "free-giveaway", // needCategory
    ]) {
      w = advanceWizard(w, input).state;
    }
    expect(w.data.requiresContract).toBe(false);
    // The offer line derives from the title — the offer-description question
    // is gone, along with the dollar-value and contract steps. The very next
    // question is the offer photos.
    expect(w.data.offerDescription).toBe("Free couch");
    expect(w.prompt).toContain("Photos of what you're giving away");

    const atReview = driveToReview(w);
    expect(getSteps("post", atReview.data)[atReview.step].type).toBe("review");
    expect(atReview.prompt).toContain("Free — nothing in return, no contract");

    const body = buildNeedSubmitBody("post", atReview.data);
    expect(body.needCategory).toBe("free-giveaway");
    expect(body.requiresContract).toBe(false);
    // Giveaways keep the member-picked valid-until date (server clamps/defaults).
    expect(body.deadline).toBe("2026-12-01");
    // The derived offer line ships in the body.
    expect(body.offerDescription).toBe("Free couch");
    expectSafeParse(createNeedSchema.safeParse(body), "mid-wizard giveaway body");
    assertCompatiblePair(body);
  });

  it("a giveaway draft with no offer line submits one derived from the title", () => {
    const { wizard, complete } = createCallOutWizard({
      title: "Couch, free pickup",
      description: "Giving away a couch, free pickup in Gosford",
      offerType: "item",
      locationName: "gosford_2250",
      needCategory: "free-giveaway",
    });
    expect(complete).toBe(true);
    // The offer-description step is never asked for a giveaway.
    const fields = getSteps("post", { ...wizard.data, postMode: "detailed" }).map((s) => s.field);
    expect(fields).not.toContain("offerDescription");
    expect(fields).not.toContain("urgency");
    // The review still shows the derived Offer row.
    expect(wizard.prompt).toContain("Offer");
    expect(wizard.prompt).toContain("Couch, free pickup");

    const body = buildNeedSubmitBody("post", wizard.data);
    expect(body.offerDescription).toBe("Couch, free pickup");
    expectSafeParse(createNeedSchema.safeParse(body), "derived-offer giveaway body");
    assertCompatiblePair(body);
  });
});

describe("community ask round-trip", () => {
  it("an ask broadcast posts free-form: nothing offered, no contract question", () => {
    const draft = parseCallOut("I can't afford a plumber in Gosford", CENTRAL_COAST_SUBURBS);
    expect(draft, "ask broadcast should parse into a draft").not.toBeNull();
    if (!draft) return;
    const { wizard, complete } = createCallOutWizard(draft);
    expect(complete).toBe(true);

    // The flow never contains the contract or dollar-value steps.
    const fields = getSteps("post", wizard.data).map((s) => s.field);
    expect(fields).not.toContain("requiresContract");
    expect(fields).not.toContain("offerValue");
    expect(fields).not.toContain("needValue");
    // Asks expire on a fixed 14-day server clock — no deadline or time
    // estimate — and nothing is offered, so no offer photos. Photos of what
    // they need help with stay (checked in detailed mode, which asks every
    // option).
    const detailedFields = getSteps("post", { ...wizard.data, postMode: "detailed" }).map(
      (s) => s.field
    );
    expect(detailedFields).not.toContain("deadline");
    expect(detailedFields).not.toContain("timeRange");
    expect(detailedFields).not.toContain("offerImages");
    expect(detailedFields).toContain("images");
    // The review names the ask instead of showing a contract question.
    expect(wizard.prompt).toContain("Community ask — nothing offered in return, no contract");
    expect(wizard.prompt).toContain("expires in 14 days");
    expect(advanceWizard(wizard, "/yes").done).toBe(true);

    const body = buildNeedSubmitBody("post", wizard.data);
    expect(body.needCategory).toBe("gift-request");
    expect(body.offerType).toBe("nothing");
    expect(body.requiresContract).toBe(false);
    expect(body.offerValue).toBeUndefined();
    expect(body.needValue).toBeUndefined();
    expect(body.deadline).toBeUndefined();
    expect(body.timeRange).toBeUndefined();
    expectSafeParse(createNeedSchema.safeParse(body), "community ask body");
    assertCompatiblePair(body);
  });

  it("picking 'nothing' as the offer type mid-wizard skips the contract question", () => {
    let w = createWizard("post");
    for (const input of [
      "detailed",
      "Free help moving",
      "I need free help moving a couch this weekend",
      "", // needValue
      "2026-12-01", // deadline — answered before the category is known; an
      // ask must never submit it (fixed 14-day server clock)
      "2 hours", // timeRange — same
      "", // images
      "nothing", // offerType
    ]) {
      w = advanceWizard(w, input).state;
    }
    expect(w.data.needCategory).toBe("gift-request");
    expect(w.data.requiresContract).toBe(false);
    // The answered date and estimate were dropped with the category snap.
    expect(w.data.deadline).toBeUndefined();
    expect(w.data.timeRange).toBeUndefined();

    const atReview = driveToReview(w);
    expect(getSteps("post", atReview.data)[atReview.step].type).toBe("review");
    expect(atReview.prompt).toContain("Community ask — nothing offered in return, no contract");
    expect(atReview.prompt).toContain("expires in 14 days");

    const body = buildNeedSubmitBody("post", atReview.data);
    expect(body.needCategory).toBe("gift-request");
    expect(body.offerType).toBe("nothing");
    expect(body.requiresContract).toBe(false);
    expect(body.deadline).toBeUndefined();
    expect(body.timeRange).toBeUndefined();
    expectSafeParse(createNeedSchema.safeParse(body), "mid-wizard ask body");
    assertCompatiblePair(body);
  });
});

describe("createCallOutWizard destination pre-fill", () => {
  const rideDraft: CallOutDraft = {
    title: "Lift to Gosford",
    description: "I need a lift to Gosford on Tuesday, offering $20 for fuel",
    offerType: "money",
    offerDescription: "$20 for fuel",
    offerValue: "20",
    locationName: "woy_woy_2256",
    needCategory: "rideshare",
    destinationName: "gosford_2250",
  };

  it("keeps a valid pre-filled destination and lands on the review", () => {
    const { wizard, complete } = createCallOutWizard(rideDraft);
    expect(complete).toBe(true);
    expect(wizard.data.destinationName).toBe("gosford_2250");
    expect(getSteps("post", wizard.data)[wizard.step].type).toBe("review");
    expect(wizard.prompt).toContain("Destination");
  });

  it("treats an invalid pre-filled destination as missing and asks for it", () => {
    const { wizard, complete } = createCallOutWizard({
      ...rideDraft,
      destinationName: "Newcastle",
    });
    expect(complete).toBe(false);
    expect(wizard.data.destinationName).toBeUndefined();
    expect(getSteps("post", wizard.data)[wizard.step].field).toBe("destinationName");
  });

  it("drops the destination when the draft is not a rideshare", () => {
    const { wizard } = createCallOutWizard({
      ...rideDraft,
      needCategory: "paid-work",
    });
    expect(wizard.data.destinationName).toBeUndefined();
    const body = buildNeedSubmitBody("post", driveToReview(wizard).data);
    expect(body).not.toHaveProperty("destinationName");
    expectSafeParse(createNeedSchema.safeParse(body), "non-rideshare body");
  });
});

describe("broadcasts that must NOT draft", () => {
  it("selling your own kayak is a listing, not a need", () => {
    const text = "I want to sell my kayak for $200";
    expect(isSaleListing(text)).toBe(true);
    expect(parseCallOut(text, CENTRAL_COAST_SUBURBS)).toBeNull();
  });

  it("renting out your own trailer is a listing, not a need", () => {
    const text = "I want to rent out my trailer for $40 a day";
    expect(isSaleListing(text)).toBe(true);
    expect(parseCallOut(text, CENTRAL_COAST_SUBURBS)).toBeNull();
  });

  it("platform chat that opens like a call-out stays chat", () => {
    expect(parseCallOut("I need to check my notifications", CENTRAL_COAST_SUBURBS)).toBeNull();
    expect(parseCallOut("I want to update my profile photo", CENTRAL_COAST_SUBURBS)).toBeNull();
  });

  it("ordinary chat never drafts", () => {
    expect(parseCallOut("hello everyone, good morning", CENTRAL_COAST_SUBURBS)).toBeNull();
    expect(parseCallOut("thanks for the help yesterday!", CENTRAL_COAST_SUBURBS)).toBeNull();
  });
});
