import { describe, expect, it, vi } from "vitest";

import type { WizardState } from "./terminal-session";
import {
  createCallOutWizard,
  createWizard,
  getPrompt,
  getSteps,
  advanceWizard,
  createEditNeedWizard,
  createReviewWizard,
} from "./terminal-wizard";

vi.mock("@/lib/categories", () => ({
  EXCHANGE_MODES: [
    { value: "service", label: "Service" },
    { value: "item", label: "Item" },
    { value: "money", label: "Money" },
    { value: "rideshare", label: "Rideshare / Lifts" },
    { value: "free-giveaway", label: "Free / Giveaway" },
    { value: "gift-request", label: "Community Ask" },
  ],
  INCOMPATIBLE_EXCHANGE_MODES: {} as Record<string, string[]>,
  getExchangeMode: ((v: string) =>
    (
      ({
        service: { label: "Service" },
        item: { label: "Item" },
        money: { label: "Money" },
        rideshare: { label: "Rideshare / Lifts" },
        "free-giveaway": { label: "Free / Giveaway" },
        "gift-request": { label: "Community Ask" },
      }) as Record<string, { label: string }>
    )[v]) as unknown as (
    value: string | null | undefined
  ) => { value: string; label: string } | null,
}));

// Mirrors the real CENTRAL_COAST_SUBURBS shape: formatted is snake_case with
// the postcode appended — that is the only location form the API accepts.
vi.mock("@/lib/data/central-coast-suburbs", () => {
  const suburbs = [
    { name: "Woy Woy", postcode: "2256", formatted: "woy_woy_2256" },
    { name: "Terrigal", postcode: "2260", formatted: "terrigal_2260" },
    { name: "Gosford", postcode: "2250", formatted: "gosford_2250" },
  ];
  return {
    CENTRAL_COAST_SUBURBS: suburbs,
    displayLocation: (value: string) => {
      const suburb = suburbs.find((s) => s.formatted === value);
      if (suburb) return `${suburb.name.toUpperCase()}, NSW, ${suburb.postcode}`;
      const cleaned = value.replace(/_/g, " ").trim();
      return cleaned ? cleaned.toUpperCase() : "";
    },
  };
});

describe("terminal-wizard", () => {
  describe("createWizard", () => {
    it("creates post wizard", () => {
      const wizard = createWizard("post");
      expect(wizard.type).toBe("post");
      expect(wizard.step).toBe(0);
      expect(wizard.data).toEqual({});
      expect(wizard.prompt).toContain("Need Creator");
    });

    it("creates review wizard", () => {
      const wizard = createWizard("review");
      expect(wizard.type).toBe("review");
      expect(wizard.prompt).toContain("Review Writer");
    });

    it("creates credential wizard", () => {
      const wizard = createWizard("credential");
      expect(wizard.type).toBe("credential");
      expect(wizard.prompt).toContain("Credential Uploader");
    });

    it("creates tutorial wizard", () => {
      const wizard = createWizard("tutorial");
      expect(wizard.type).toBe("tutorial");
      expect(wizard.prompt).toContain("Welcome");
    });

    it("creates edit_need wizard", () => {
      const wizard = createWizard("edit_need");
      expect(wizard.type).toBe("edit_need");
      expect(wizard.prompt).toContain("Need Editor");
    });

    it("accepts init data", () => {
      const wizard = createWizard("post", { title: "Test" });
      expect(wizard.data.title).toBe("Test");
    });
  });

  describe("getPrompt", () => {
    it("returns tutorial step 0 prompt", () => {
      const prompt = getPrompt("tutorial", 0, {});
      expect(prompt).toContain("Welcome");
      expect(prompt).toContain("whoami");
    });

    it("returns tutorial step 6 (final) prompt", () => {
      const prompt = getPrompt("tutorial", 6, {});
      expect(prompt).toContain("Tutorial complete");
    });

    it("returns completion message for past tutorial end", () => {
      const prompt = getPrompt("tutorial", 99, {});
      expect(prompt).toContain("Tutorial complete");
    });

    it("returns post wizard step 0 prompt", () => {
      const prompt = getPrompt("post", 0, {});
      expect(prompt).toContain("Need Creator");
      expect(prompt).toContain("How do you want to post?");
    });

    it("returns post wizard step with optional hint", () => {
      const prompt = getPrompt("post", 3, {});
      expect(prompt).toContain("optional");
    });

    it("returns post wizard review prompt at end", () => {
      const prompt = getPrompt("post", 17, { title: "Test" });
      expect(prompt).toContain("Review");
      expect(prompt).toContain("Test");
    });

    it("returns review wizard step 0 prompt", () => {
      const prompt = getPrompt("review", 0, {});
      expect(prompt).toContain("Review Writer");
    });

    it("returns credential wizard prompt", () => {
      const prompt = getPrompt("credential", 0, {});
      expect(prompt).toContain("Credential Uploader");
    });

    it("returns generic completion for unknown type", () => {
      const prompt = getPrompt("unknown" as unknown as WizardState["type"], 0, {});
      expect(prompt).toContain("Wizard complete");
    });
  });

  describe("getSteps", () => {
    it("returns post steps starting with the quick/detailed choice", () => {
      const steps = getSteps("post", {});
      expect(steps.length).toBeGreaterThan(0);
      expect(steps[0].field).toBe("postMode");
    });

    it("returns only the essential steps for a quick post", () => {
      const fields = getSteps("post", { postMode: "quick" }).map((s) => s.field);
      expect(fields).toEqual([
        "postMode",
        "title",
        "description",
        "offerType",
        "offerDescription",
        "locationName",
        "_review",
      ]);
    });

    it("returns every option for a detailed post", () => {
      const fields = getSteps("post", { postMode: "detailed" }).map((s) => s.field);
      for (const field of [
        "needValue",
        "deadline",
        "needCategory",
        "requiredSkills",
        "requiresContract",
        "postedAs",
      ]) {
        expect(fields).toContain(field);
      }
    });

    it("appends a destination step for a quick rideshare post", () => {
      const fields = getSteps("post", { postMode: "quick", needCategory: "rideshare" }).map(
        (s) => s.field
      );
      expect(fields).toEqual([
        "postMode",
        "title",
        "description",
        "offerType",
        "offerDescription",
        "locationName",
        "destinationName",
        "_review",
      ]);
    });

    it("inserts the destination step right after the category in a detailed post", () => {
      const fields = getSteps("post", { postMode: "detailed", needCategory: "rideshare" }).map(
        (s) => s.field
      );
      expect(fields[fields.indexOf("needCategory") + 1]).toBe("destinationName");
    });

    it("includes the destination step when editing a rideshare need", () => {
      const fields = getSteps("edit_need", { needCategory: "rideshare" }).map((s) => s.field);
      expect(fields).toContain("destinationName");
    });

    it("returns review steps", () => {
      const steps = getSteps("review", {});
      expect(steps.length).toBeGreaterThan(0);
      expect(steps[0].field).toBe("targetId");
    });

    it("returns credential steps", () => {
      const steps = getSteps("credential", {});
      expect(steps.length).toBeGreaterThan(0);
      expect(steps[0].field).toBe("type");
    });

    it("returns edit_need steps without image, value-signal or creation-fixed fields", () => {
      const steps = getSteps("edit_need", {});
      const fields = steps.map((s) => s.field);
      expect(fields).not.toContain("images");
      expect(fields).not.toContain("offerImages");
      expect(fields).not.toContain("postMode");
      expect(fields).not.toContain("postedAs");
      expect(fields).not.toContain("needValue");
      expect(fields).not.toContain("availableDays");
      expect(fields).toContain("title");
    });

    it("returns empty for tutorial", () => {
      const steps = getSteps("tutorial", {});
      expect(steps).toEqual([]);
    });

    it("returns empty for unknown type", () => {
      const steps = getSteps("unknown" as unknown as WizardState["type"], {});
      expect(steps).toEqual([]);
    });
  });

  describe("advanceWizard", () => {
    // Detailed-mode walkthrough: one answer per step, in step order.
    const DETAILED_POST_INPUTS = [
      "detailed", // postMode
      "Fix roof", // title
      "It's leaking", // description
      "", // needValue (optional)
      "", // deadline (optional)
      "", // timeRange (optional)
      "", // images (optional)
      "service", // offerType
      "1", // needCategory
      "$100", // offerDescription
      "", // offerValue (optional)
      "", // offerImages (optional)
      "", // requiredSkills (optional)
      "yes", // requiresContract
      "1", // postedAs -> personal
      "Woy Woy", // locationName
    ];

    function walkPost(inputs: string[]) {
      let wizard = createWizard("post");
      for (const input of inputs) {
        wizard = advanceWizard(wizard, input).state;
      }
      return wizard;
    }

    // Detailed rideshare walkthrough — the destination step appears right
    // after the category pick, shifting every later step by one.
    const RIDESHARE_POST_INPUTS = [
      "detailed", // postMode
      "Lift to Sydney", // title
      "Need a lift south on Tuesday", // description
      "", // needValue (optional)
      "", // deadline (optional)
      "", // timeRange (optional)
      "", // images (optional)
      "service", // offerType
      "rideshare", // needCategory
      "Gosford", // destinationName
      "$20 fuel money", // offerDescription
      "", // offerValue (optional)
      "", // offerImages (optional)
      "", // requiredSkills (optional)
      "no", // requiresContract
      "1", // postedAs -> personal
      "Woy Woy", // locationName
    ];

    it("cancels on /cancel", () => {
      const wizard = createWizard("post");
      const result = advanceWizard(wizard, "/cancel");
      expect(result.cancelled).toBe(true);
      expect(result.done).toBe(true);
      expect(result.state.prompt).toBe("Wizard cancelled.");
    });

    it("cancels on /quit", () => {
      const wizard = createWizard("post");
      const result = advanceWizard(wizard, "/quit");
      expect(result.cancelled).toBe(true);
    });

    it("cancels on /abort", () => {
      const wizard = createWizard("post");
      const result = advanceWizard(wizard, "/abort");
      expect(result.cancelled).toBe(true);
    });

    it("goes back on /back", () => {
      const wizard = createWizard("post");
      const advanced = advanceWizard(wizard, "detailed");
      const result = advanceWizard(advanced.state, "/back");
      expect(result.goBack).toBe(true);
      expect(result.state.step).toBe(0);
    });

    it("goes back on /prev", () => {
      const wizard = createWizard("post");
      const advanced = advanceWizard(wizard, "detailed");
      const result = advanceWizard(advanced.state, "/prev");
      expect(result.goBack).toBe(true);
    });

    it("asks quick-or-detailed first, then advances through the post wizard", () => {
      const wizard = createWizard("post");
      expect(wizard.step).toBe(0);
      expect(wizard.prompt).toContain("How do you want to post?");

      let result = advanceWizard(wizard, "detailed");
      expect(result.done).toBe(false);
      expect(result.state.step).toBe(1);
      expect(result.state.data.postMode).toBe("detailed");

      result = advanceWizard(result.state, "Fix my roof");
      expect(result.state.step).toBe(2);
      expect(result.state.data.title).toBe("Fix my roof");

      result = advanceWizard(result.state, "It's leaking");
      expect(result.state.step).toBe(3);
      expect(result.state.data.description).toBe("It's leaking");
    });

    it("quick mode asks only the essentials and reaches review", () => {
      const wizard = walkPost(["quick", "Fix roof", "It's leaking", "service", "$50", "Gosford"]);
      // quick steps: postMode, title, description, offerType, offerDescription, locationName, review
      expect(wizard.step).toBe(6);
      expect(wizard.prompt).toContain("Ready to Post?");
      expect(wizard.data.postMode).toBe("quick");
      expect(wizard.data.locationName).toBe("gosford_2250");
      // Untouched detailed-only fields stay unset so the API defaults apply.
      expect(wizard.data.requiresContract).toBeUndefined();
      expect(wizard.data.needCategory).toBeUndefined();
      const result = advanceWizard(wizard, "/yes");
      expect(result.done).toBe(true);
    });

    it("quick mode review numbers match its own step list for /edit", () => {
      const wizard = walkPost(["quick", "Fix roof", "It's leaking", "service", "$50", "Gosford"]);
      // 6 numbered fields in quick mode; /edit 6 targets locationName (step 5).
      expect(wizard.prompt).toContain("6. Location");
      const result = advanceWizard(wizard, "/edit 6");
      expect(result.state.step).toBe(5);
      expect(advanceWizard(wizard, "/edit 8").state.prompt).toContain("Invalid step");
    });

    it("validates the post mode choice", () => {
      const wizard = createWizard("post");
      const result = advanceWizard(wizard, "sometimes");
      expect(result.state.step).toBe(0);
      expect(result.state.prompt).toContain("Please choose");
    });

    it("validates title too short", () => {
      let wizard = createWizard("post");
      wizard = advanceWizard(wizard, "detailed").state;
      const result = advanceWizard(wizard, "ab");
      expect(result.state.step).toBe(1);
      expect(result.state.prompt).toContain("Too short");
    });

    it("validates title too long", () => {
      let wizard = createWizard("post");
      wizard = advanceWizard(wizard, "detailed").state;
      const result = advanceWizard(wizard, "x".repeat(201));
      expect(result.state.step).toBe(1);
      expect(result.state.prompt).toContain("Too long");
    });

    it("skips optional field with empty input", () => {
      let wizard = createWizard("post");
      wizard = advanceWizard(wizard, "detailed").state;
      wizard = advanceWizard(wizard, "Fix roof").state;
      wizard = advanceWizard(wizard, "It's leaking").state;
      // Step 3 is needValue (optional)
      const result = advanceWizard(wizard, "");
      expect(result.done).toBe(false);
      expect(result.state.step).toBe(4);
      expect(result.state.data.needValue).toBeUndefined();
    });

    it("validates invalid date format", () => {
      let wizard = createWizard("post");
      wizard = advanceWizard(wizard, "detailed").state;
      wizard = advanceWizard(wizard, "Fix roof").state;
      wizard = advanceWizard(wizard, "It's leaking").state;
      wizard = advanceWizard(wizard, "").state; // skip needValue
      const result = advanceWizard(wizard, "not-a-date");
      expect(result.state.step).toBe(4);
      expect(result.state.prompt).toContain("YYYY-MM-DD");
    });

    it("accepts valid date", () => {
      let wizard = createWizard("post");
      wizard = advanceWizard(wizard, "detailed").state;
      wizard = advanceWizard(wizard, "Fix roof").state;
      wizard = advanceWizard(wizard, "It's leaking").state;
      wizard = advanceWizard(wizard, "").state; // skip needValue
      const result = advanceWizard(wizard, "2026-06-01");
      expect(result.state.step).toBe(5);
      expect(result.state.data.deadline).toBe("2026-06-01");
    });

    it("validates offer type choice", () => {
      let wizard = createWizard("post");
      // Advance to offerType step (step 7)
      const inputs = ["detailed", "Fix roof", "It's leaking", "", "", "", "", "invalid"];
      for (const input of inputs) {
        const result = advanceWizard(wizard, input);
        wizard = result.state;
      }
      expect(wizard.step).toBe(7);
      expect(wizard.prompt).toContain("Please choose");
    });

    it("splits comma-separated required skills into a list", () => {
      const inputs = [...DETAILED_POST_INPUTS];
      inputs[12] = "plumbing, gas fitting ,,";
      const wizard = walkPost(inputs);
      expect(wizard.data.requiredSkills).toEqual(["plumbing", "gas fitting"]);
    });

    it("transforms yes/no to boolean for requiresContract", () => {
      const wizard = walkPost(DETAILED_POST_INPUTS);
      expect(wizard.data.requiresContract).toBe(true);
    });

    it("maps the postedAs choice for business and personal", () => {
      const business = walkPost(DETAILED_POST_INPUTS.map((v, i) => (i === 14 ? "2" : v)));
      expect(business.data.postedAs).toBe("business");
      const personal = walkPost(DETAILED_POST_INPUTS);
      expect(personal.data.postedAs).toBe("personal");
    });

    it("validates location", () => {
      const inputs = [...DETAILED_POST_INPUTS];
      inputs[15] = "NotAPlace";
      const wizard = walkPost(inputs);
      expect(wizard.step).toBe(15);
      expect(wizard.prompt).toContain("Not a valid Central Coast suburb");
    });

    it("accepts valid location", () => {
      const wizard = walkPost(DETAILED_POST_INPUTS);
      expect(wizard.step).toBe(16); // Review step
      expect(wizard.data.locationName).toBe("woy_woy_2256");
    });

    it("stores a typed suburb name in formatted snake_case form", () => {
      const wizard = walkPost(["quick", "Fix roof", "It's leaking", "service", "$50", "Woy Woy"]);
      expect(wizard.data.locationName).toBe("woy_woy_2256");
    });

    it("accepts an already-formatted suburb value", () => {
      const wizard = walkPost([
        "quick",
        "Fix roof",
        "It's leaking",
        "service",
        "$50",
        "woy_woy_2256",
      ]);
      expect(wizard.data.locationName).toBe("woy_woy_2256");
    });

    it("asks for the destination straight after picking rideshare", () => {
      let wizard = createWizard("post");
      const inputs = [
        "detailed",
        "Lift to Sydney",
        "Need a lift south on Tuesday",
        "",
        "",
        "",
        "",
        "",
        "service",
        "rideshare",
      ];
      for (const input of inputs) {
        wizard = advanceWizard(wizard, input).state;
      }
      expect(wizard.prompt).toContain("Where is the ride to?");
      const invalid = advanceWizard(wizard, "NotAPlace");
      expect(invalid.state.step).toBe(wizard.step);
      expect(invalid.state.prompt).toContain("Not a valid Central Coast suburb");
    });

    it("completes a detailed rideshare post with a formatted destination", () => {
      const wizard = walkPost(RIDESHARE_POST_INPUTS);
      expect(wizard.data.destinationName).toBe("gosford_2250");
      expect(wizard.prompt).toContain("Ready to Post?");
      expect(wizard.prompt).toContain("Destination");
      expect(wizard.prompt).toContain("GOSFORD, NSW, 2250");
    });

    it("drops the destination when the category changes away from rideshare", () => {
      const wizard = walkPost(RIDESHARE_POST_INPUTS);
      const edit = advanceWizard(wizard, "/edit category");
      const changed = advanceWizard(edit.state, "service");
      expect(changed.state.data.needCategory).toBe("service");
      expect(changed.state.data.destinationName).toBeUndefined();
      // /edit continues forward through the remaining steps
      let walk = changed.state;
      for (const input of ["$20 fuel money", "", "", "", "no", "1", "Woy Woy"]) {
        walk = advanceWizard(walk, input).state;
      }
      expect(walk.prompt).toContain("Ready to Post?");
      expect(walk.prompt).not.toContain("Destination");
    });

    it("wraps a typed image URL into an array", () => {
      let wizard = createWizard("post");
      for (const input of ["detailed", "Fix roof", "It's leaking", "", "", ""]) {
        wizard = advanceWizard(wizard, input).state;
      }
      const result = advanceWizard(wizard, "https://example.com/photo.jpg");
      expect(result.state.step).toBe(7);
      expect(result.state.data.images).toEqual(["https://example.com/photo.jpg"]);
    });

    it("rejects an invalid typed image URL", () => {
      let wizard = createWizard("post");
      for (const input of ["detailed", "Fix roof", "It's leaking", "", "", ""]) {
        wizard = advanceWizard(wizard, input).state;
      }
      const result = advanceWizard(wizard, "notaurl");
      expect(result.state.step).toBe(6);
      expect(result.state.prompt).toContain("valid URL");
    });

    it("rejects a time estimate over 100 characters", () => {
      let wizard = createWizard("post");
      for (const input of ["detailed", "Fix roof", "It's leaking", "", ""]) {
        wizard = advanceWizard(wizard, input).state;
      }
      const result = advanceWizard(wizard, "x".repeat(101));
      expect(result.state.step).toBe(5);
      expect(result.state.prompt).toContain("Too long");
    });

    it("rejects an offer value that is only parseFloat-numeric", () => {
      let wizard = createWizard("post");
      for (const input of [
        "detailed",
        "Fix roof",
        "It's leaking",
        "",
        "",
        "",
        "",
        "service",
        "1",
        "$100",
      ]) {
        wizard = advanceWizard(wizard, input).state;
      }
      const result = advanceWizard(wizard, "80abc");
      expect(result.state.step).toBe(10);
      expect(result.state.prompt).toContain("valid number");
    });

    it("accepts a strictly numeric offer value", () => {
      let wizard = createWizard("post");
      for (const input of [
        "detailed",
        "Fix roof",
        "It's leaking",
        "",
        "",
        "",
        "",
        "service",
        "1",
        "$100",
      ]) {
        wizard = advanceWizard(wizard, input).state;
      }
      const result = advanceWizard(wizard, "80");
      expect(result.state.step).toBe(11);
      expect(result.state.data.offerValue).toBe("80");
    });

    it("accepts choice input case-insensitively", () => {
      const wizard = walkPost([
        "Detailed", // postMode
        "Fix roof",
        "It's leaking",
        "",
        "",
        "",
        "",
        "",
        "Service", // offerType
        "1", // needCategory
        "$100",
        "",
        "",
        "",
        "YES", // requiresContract
        "Personal", // postedAs
        "Woy Woy",
      ]);
      expect(wizard.data.postMode).toBe("detailed");
      expect(wizard.data.offerType).toBe("service");
      expect(wizard.data.requiresContract).toBe(true);
      expect(wizard.data.postedAs).toBe("personal");
      expect(wizard.prompt).toContain("Ready to Post?");
    });

    it("/edit category works in quick mode by splicing in the category step", () => {
      const wizard = walkPost(["quick", "Fix roof", "It's leaking", "service", "$50", "Gosford"]);
      const edit = advanceWizard(wizard, "/edit category");
      expect(edit.state.prompt).toContain("What kind of exchange");
      const answered = advanceWizard(edit.state, "1");
      expect(answered.state.data.needCategory).toBe("service");
      expect(answered.state.prompt).toContain("Ready to Post?");
      // The spliced step joins the review numbering
      expect(answered.state.prompt).toContain("Category");
    });

    it("/edit category in quick mode can switch to rideshare and asks the destination", () => {
      const wizard = walkPost(["quick", "Fix roof", "It's leaking", "service", "$50", "Gosford"]);
      const edit = advanceWizard(wizard, "/edit category");
      const answered = advanceWizard(edit.state, "rideshare");
      expect(answered.state.data.needCategory).toBe("rideshare");
      expect(answered.state.prompt).toContain("Where is the ride to?");
      const dest = advanceWizard(answered.state, "Gosford");
      expect(dest.state.data.destinationName).toBe("gosford_2250");
      expect(dest.state.prompt).toContain("Ready to Post?");
    });

    it("completes on /yes at review step", () => {
      const wizard = walkPost(DETAILED_POST_INPUTS);
      expect(wizard.step).toBe(16);
      expect(wizard.prompt).toContain("Ready to Post?");
      // /yes at the review step completes immediately
      const result = advanceWizard(wizard, "/yes");
      expect(result.done).toBe(true);
      expect(result.state.step).toBe(-1);
    });

    it("does not submit arbitrary input at review step", () => {
      const wizard = walkPost(DETAILED_POST_INPUTS);
      const result = advanceWizard(wizard, "no wait typo");
      expect(result.done).toBe(false);
      expect(result.state.step).toBe(16);
      expect(result.state.prompt).toContain("/yes to confirm");
      expect(result.state.data._review).toBeUndefined();
    });

    it("maps numeric choices to their values", () => {
      const wizard = walkPost([
        "2", // postMode: second choice -> "detailed"
        "Fix roof",
        "It's leaking",
        "",
        "",
        "",
        "",
        "",
        "1", // offerType: first choice -> "service"
        "1", // needCategory: first compatible mode
        "$100",
        "",
        "",
        "",
        "1", // requiresContract: yes
        "1", // postedAs: personal
        "Woy Woy",
      ]);
      expect(wizard.data.postMode).toBe("detailed");
      expect(wizard.data.offerType).toBe("service");
      expect(typeof wizard.data.needCategory).toBe("string");
      expect(wizard.data.needCategory).not.toBe("1");
      expect(wizard.data.requiresContract).toBe(true);
      expect(wizard.data.postedAs).toBe("personal");
    });

    it("completes on /confirm at review step", () => {
      const wizard = walkPost(DETAILED_POST_INPUTS);
      const result = advanceWizard(wizard, "/confirm");
      expect(result.done).toBe(true);
      expect(result.state.step).toBe(-1);
    });

    it("allows /edit at review step", () => {
      const wizard = walkPost(DETAILED_POST_INPUTS);
      const result = advanceWizard(wizard, "/edit 1");
      expect(result.state.step).toBe(0);
    });

    it("allows /edit by field name at review step", () => {
      const wizard = walkPost(DETAILED_POST_INPUTS);
      const result = advanceWizard(wizard, "/edit title");
      expect(result.state.step).toBe(1);
    });

    it("shows error for invalid /edit", () => {
      const wizard = walkPost(DETAILED_POST_INPUTS);
      const result = advanceWizard(wizard, "/edit 99");
      expect(result.state.prompt).toContain("Invalid step");
    });

    it("shows instruction for unknown input at review step", () => {
      const wizard = walkPost(DETAILED_POST_INPUTS);
      const result = advanceWizard(wizard, "random text");
      expect(result.state.prompt).toContain("Type /yes to confirm");
    });

    it("validates needValue bounds and stores it", () => {
      const toNeedValue = () => {
        let wizard = createWizard("post");
        for (const input of ["detailed", "Fix roof", "It's leaking"]) {
          wizard = advanceWizard(wizard, input).state;
        }
        return wizard;
      };

      const tooBig = advanceWizard(toNeedValue(), "2000000");
      expect(tooBig.state.step).toBe(3);
      expect(tooBig.state.prompt).toContain("Maximum value is 1000000");

      const notNumber = advanceWizard(toNeedValue(), "lots");
      expect(notNumber.state.prompt).toContain("valid number");

      const ok = advanceWizard(toNeedValue(), "250");
      expect(ok.state.step).toBe(4);
      expect(ok.state.data.needValue).toBe("250");
    });

    it("shows the new fields on the detailed review", () => {
      const inputs = [...DETAILED_POST_INPUTS];
      inputs[3] = "250"; // needValue
      const wizard = walkPost(inputs);
      expect(wizard.prompt).toContain("Ready to Post?");
      expect(wizard.prompt).toContain("Ask Value");
      expect(wizard.prompt).toContain("$250");
    });

    it("quick mode never asks for needValue or availableDays", () => {
      const wizard = walkPost(["quick", "Fix roof", "It's leaking", "service", "$50", "Gosford"]);
      expect(wizard.prompt).toContain("Ready to Post?");
      expect(wizard.data.needValue).toBeUndefined();
      expect(wizard.data.availableDays).toBeUndefined();
    });
  });

  describe("tutorial wizard", () => {
    it("advances on correct command", () => {
      const wizard = createWizard("tutorial");
      const result = advanceWizard(wizard, "/whoami");
      expect(result.done).toBe(false);
      expect(result.state.step).toBe(1);
    });

    it("auto-completes when the last checked step passes", () => {
      let wizard = createWizard("tutorial");
      const checks = ["/whoami", "/needs", "/who", "/notifications", "/stats"];
      for (const cmd of checks) {
        wizard = advanceWizard(wizard, cmd).state;
      }
      // /help is the final checked step — no phantom extra Enter required
      const result = advanceWizard(wizard, "/help");
      expect(result.done).toBe(true);
      expect(result.state.prompt).toContain("Tutorial complete");
    });

    it("advances without check on final step", () => {
      let wizard = createWizard("tutorial");
      // Advance through all steps
      const checks = ["/whoami", "/needs", "/who", "/notifications", "/stats", "/help"];
      for (const cmd of checks) {
        wizard = advanceWizard(wizard, cmd).state;
      }
      const result = advanceWizard(wizard, "/help");
      expect(result.done).toBe(true);
      expect(result.state.prompt).toContain("Tutorial complete");
    });

    it("gives hint on incorrect command", () => {
      const wizard = createWizard("tutorial");
      const result = advanceWizard(wizard, "/wrong");
      expect(result.state.step).toBe(0);
      expect(result.state.prompt).toContain("Not quite");
    });

    it("handles case-insensitive check", () => {
      const wizard = createWizard("tutorial");
      const result = advanceWizard(wizard, "/WHOAMI");
      expect(result.state.step).toBe(1);
    });
  });

  describe("createEditNeedWizard", () => {
    it("creates wizard with need data", () => {
      const need = {
        id: "n1",
        status: "open",
        title: "Fix roof",
        description: "Leaky",
        needCategory: "service",
        offerType: "service",
        offerDescription: "$100",
        offerValue: "100",
        locationName: "Woy Woy",
        deadline: "2026-06-01T00:00:00Z",
        timeRange: "2 hours",
        requiredSkills: [{ name: "plumbing" }],
        requiresContract: true,
      };
      const wizard = createEditNeedWizard(need);
      expect(wizard.type).toBe("edit_need");
      expect(wizard.data.title).toBe("Fix roof");
      expect(wizard.data.deadline).toBe("2026-06-01");
      expect(wizard.data.requiredSkills).toEqual(["plumbing"]);
    });
  });

  describe("createReviewWizard", () => {
    it("creates wizard with choices", () => {
      const choices = [
        { value: "c1", label: "Contract: Fix roof" },
        { value: "a1", label: "Acceptance: Paint fence" },
      ];
      const wizard = createReviewWizard(choices);
      expect(wizard.type).toBe("review");
      expect(wizard.prompt).toContain("Contract: Fix roof");
      expect(wizard.prompt).toContain("Acceptance: Paint fence");
    });

    it("validates targetId from choices", () => {
      const choices = [{ value: "c1", label: "Contract: Fix roof" }];
      const wizard = createReviewWizard(choices);
      const result = advanceWizard(wizard, "c1");
      expect(result.state.step).toBe(1);
      expect(result.state.data.targetId).toBe("c1");
    });

    it("rejects invalid targetId", () => {
      const choices = [{ value: "c1", label: "Contract: Fix roof" }];
      const wizard = createReviewWizard(choices);
      const result = advanceWizard(wizard, "invalid");
      expect(result.state.step).toBe(0);
      expect(result.state.prompt).toContain("Please choose a number between 1 and 1");
      expect(result.state.data.targetId).toBeUndefined();
    });

    it("maps a numeric deal pick to the choice UUID", () => {
      const choices = [
        { value: "c1", label: "Contract: Fix roof" },
        { value: "a1", label: "Acceptance: Paint fence" },
      ];
      let wizard = createReviewWizard(choices);
      wizard = advanceWizard(wizard, "2").state;
      expect(wizard.data.targetId).toBe("a1");
      wizard = advanceWizard(wizard, "5").state;
      expect(wizard.data.rating).toBe(5);
    });
  });

  describe("credential wizard", () => {
    it("advances through credential steps", () => {
      const wizard = createWizard("credential");
      let result = advanceWizard(wizard, "license");
      expect(result.state.step).toBe(1);
      expect(result.state.data.type).toBe("license");

      result = advanceWizard(result.state, "Driver License");
      expect(result.state.step).toBe(2);
      expect(result.state.data.title).toBe("Driver License");
    });

    it("validates credential type", () => {
      const wizard = createWizard("credential");
      const result = advanceWizard(wizard, "invalid");
      expect(result.state.step).toBe(0);
      expect(result.state.prompt).toContain("Please choose");
    });

    it("maps a numeric credential type pick to its value", () => {
      const wizard = createWizard("credential");
      const result = advanceWizard(wizard, "1");
      expect(result.state.data.type).toBe("license");
    });

    it("accepts a credential type case-insensitively", () => {
      const wizard = createWizard("credential");
      const result = advanceWizard(wizard, "License");
      expect(result.state.data.type).toBe("license");
    });

    it("transforms isPublic to boolean", () => {
      let wizard = createWizard("credential");
      const inputs = ["license", "Title", "", "", "", "", "", "", "yes"];
      for (const input of inputs) {
        wizard = advanceWizard(wizard, input).state;
      }
      expect(wizard.data.isPublic).toBe(true);
    });

    it("skips optional fields", () => {
      let wizard = createWizard("credential");
      // subType is optional at step 2
      wizard = advanceWizard(wizard, "license").state;
      wizard = advanceWizard(wizard, "Title").state;
      const result = advanceWizard(wizard, "");
      expect(result.state.step).toBe(3);
    });
  });
});

describe("createCallOutWizard", () => {
  const completeDraft = {
    title: "Help moving a piano",
    description: "I need a hand moving a piano this Saturday, offering $120",
    offerType: "money" as const,
    offerDescription: "$120 cash",
    offerValue: "120",
    locationName: "gosford_2250",
  };

  it("lands a complete draft on the review step", () => {
    const { wizard, complete } = createCallOutWizard(completeDraft);
    expect(complete).toBe(true);
    const steps = getSteps("post", wizard.data);
    expect(steps[wizard.step].type).toBe("review");
    expect(wizard.prompt).toContain("Ready to Post?");
    expect(wizard.data.postMode).toBe("quick");
    // One /yes from the board
    expect(advanceWizard(wizard, "/yes").done).toBe(true);
  });

  it("starts an incomplete draft at the first missing field", () => {
    const { wizard, complete } = createCallOutWizard({
      ...completeDraft,
      locationName: undefined,
    });
    expect(complete).toBe(false);
    const steps = getSteps("post", wizard.data);
    expect(steps[wizard.step].field).toBe("locationName");
  });

  it("asks for the offer when the broadcast had none", () => {
    const { wizard, complete } = createCallOutWizard({
      title: "Help moving a couch",
      description: "I need help moving a couch this weekend",
      offerType: "money",
      locationName: "gosford_2250",
    });
    expect(complete).toBe(false);
    const steps = getSteps("post", wizard.data);
    expect(steps[wizard.step].field).toBe("offerDescription");
  });

  it("wizard validation still guards the fields it asks for", () => {
    const { wizard } = createCallOutWizard({ ...completeDraft, locationName: undefined });
    const result = advanceWizard(wizard, "NotAPlace");
    expect(result.state.prompt).toContain("Not a valid Central Coast suburb");
    const ok = advanceWizard(wizard, "Gosford");
    expect(ok.state.data.locationName).toBe("gosford_2250");
  });

  it("treats a too-short description as missing and asks for it", () => {
    const { wizard, complete } = createCallOutWizard({
      ...completeDraft,
      description: "too short",
    });
    expect(complete).toBe(false);
    const steps = getSteps("post", wizard.data);
    expect(steps[wizard.step].field).toBe("description");
  });

  it("treats a too-short title as missing and asks for it", () => {
    const { wizard, complete } = createCallOutWizard({ ...completeDraft, title: "Hi" });
    expect(complete).toBe(false);
    const steps = getSteps("post", wizard.data);
    expect(steps[wizard.step].field).toBe("title");
  });

  it("treats a too-short offer as missing and asks for it", () => {
    const { wizard, complete } = createCallOutWizard({ ...completeDraft, offerDescription: "hi" });
    expect(complete).toBe(false);
    const steps = getSteps("post", wizard.data);
    expect(steps[wizard.step].field).toBe("offerDescription");
  });

  it("drops an invalid pre-filled offer value instead of submitting it", () => {
    const { wizard, complete } = createCallOutWizard({ ...completeDraft, offerValue: "80abc" });
    // offerValue is optional — the draft still completes, minus the bad value
    expect(complete).toBe(true);
    expect(wizard.data.offerValue).toBeUndefined();
  });

  it("normalizes a pre-filled suburb name to its formatted form", () => {
    const { wizard, complete } = createCallOutWizard({ ...completeDraft, locationName: "Gosford" });
    expect(complete).toBe(true);
    expect(wizard.data.locationName).toBe("gosford_2250");
  });

  it("asks for a destination when the draft is a rideshare", () => {
    const { wizard, complete } = createCallOutWizard({
      ...completeDraft,
      needCategory: "rideshare",
    });
    expect(complete).toBe(false);
    const steps = getSteps("post", wizard.data);
    expect(steps[wizard.step].field).toBe("destinationName");
  });

  it("shows the destination in the review once answered", () => {
    const { wizard } = createCallOutWizard({ ...completeDraft, needCategory: "rideshare" });
    const answered = advanceWizard(wizard, "Gosford");
    expect(answered.state.data.destinationName).toBe("gosford_2250");
    expect(answered.state.prompt).toContain("Ready to Post?");
    expect(answered.state.prompt).toContain("Destination");
    expect(answered.state.prompt).toContain("GOSFORD, NSW, 2250");
  });
});

describe("giveaway drafts", () => {
  const giveawayDraft = {
    title: "Couch, free pickup",
    description: "Giving away a couch, free pickup in Gosford",
    offerType: "item" as const,
    offerDescription: "A decent two-seater couch",
    locationName: "gosford_2250",
    needCategory: "free-giveaway",
  };

  it("lands a complete giveaway draft on a review that names the giveaway", () => {
    const { wizard, complete } = createCallOutWizard(giveawayDraft);
    expect(complete).toBe(true);
    expect(wizard.prompt).toContain("Ready to Post?");
    expect(wizard.prompt).toContain("Free / Giveaway");
    expect(wizard.prompt).toContain("Free — nothing in return, no contract");
    expect(wizard.prompt).toContain("runs until the valid-until date (default 30 days)");
    expect(wizard.prompt).not.toContain("Contract");
  });

  it("coerces a money offer off a giveaway draft instead of rejecting it", () => {
    const { wizard, complete } = createCallOutWizard({
      ...giveawayDraft,
      offerType: "money" as const,
      offerValue: "50",
    });
    expect(complete).toBe(true);
    expect(wizard.data.offerType).toBe("item");
    expect(wizard.data.offerValue).toBeUndefined();
    expect(wizard.data.requiresContract).toBe(false);
  });

  it("never asks the contract or dollar-value questions, even in detailed mode", () => {
    const fields = getSteps("post", {
      postMode: "detailed",
      needCategory: "free-giveaway",
    }).map((s) => s.field);
    expect(fields).not.toContain("requiresContract");
    expect(fields).not.toContain("offerValue");
    expect(fields).not.toContain("needValue");
    expect(fields).toContain("offerType");
  });

  it("drops the need-photos step but keeps the valid-until and offer-photos steps", () => {
    const fields = getSteps("post", {
      postMode: "detailed",
      needCategory: "free-giveaway",
    }).map((s) => s.field);
    // The need side of a giveaway is "nothing" — no need-photos question.
    expect(fields).not.toContain("images");
    // The member-picked valid-until date and photos of the thing given away stay.
    expect(fields).toContain("deadline");
    expect(fields).toContain("offerImages");
  });

  it("rewords the deadline and offer-photos prompts for a giveaway", () => {
    const steps = getSteps("post", { postMode: "detailed", needCategory: "free-giveaway" });
    expect(steps.find((s) => s.field === "deadline")?.prompt).toBe(
      "When should this giveaway come down? (optional — blank means it runs for 30 days)"
    );
    expect(steps.find((s) => s.field === "offerImages")?.prompt).toContain(
      "Photos of what you're giving away"
    );
  });

  it("asks the valid-until question with the giveaway wording mid-wizard", () => {
    let wizard = createWizard("post", { needCategory: "free-giveaway" });
    wizard = advanceWizard(wizard, "detailed").state;
    wizard = advanceWizard(wizard, "Free couch").state;
    wizard = advanceWizard(wizard, "A decent couch, free to a good home").state;
    // needValue and images are dropped for giveaways — the next question is
    // the valid-until date, in giveaway wording.
    expect(wizard.prompt).toContain(
      "When should this giveaway come down? (optional — blank means it runs for 30 days)"
    );
  });

  it("keeps a member-picked valid-until date on a giveaway draft", () => {
    let wizard = createWizard("post", { needCategory: "free-giveaway" });
    const inputs = [
      "detailed",
      "Free couch",
      "A decent couch, free to a good home",
      "2026-12-01", // deadline (valid until)
      "", // timeRange
      "item", // offerType
      "", // needCategory — pre-answered, Enter keeps it
      "", // offerImages
      "", // requiredSkills
      "1", // postedAs -> personal
      "Gosford", // locationName
    ];
    for (const input of inputs) {
      wizard = advanceWizard(wizard, input).state;
    }
    expect(wizard.data.deadline).toBe("2026-12-01");
    expect(wizard.prompt).toContain("Ready to Post?");
    // The review row labels the date as the giveaway's valid-until.
    expect(wizard.prompt).toContain("Valid until");
    expect(wizard.prompt).toContain("2026-12-01");
    // The Offer row shows the line derived from the title.
    expect(wizard.prompt).toContain("Free couch");
    expect(wizard.prompt).toContain("auto-filled from title");
  });

  it("never asks what you're offering — the offer line derives from the title", () => {
    for (const postMode of ["quick", "detailed"]) {
      const fields = getSteps("post", { postMode, needCategory: "free-giveaway" }).map(
        (s) => s.field
      );
      expect(fields).not.toContain("offerDescription");
      // Urgency contradicts the valid-until date — no such step for giveaways.
      expect(fields).not.toContain("urgency");
    }
    const editFields = getSteps("edit_need", { needCategory: "free-giveaway" }).map((s) => s.field);
    expect(editFields).not.toContain("offerDescription");
    expect(editFields).not.toContain("urgency");
  });

  it("clears an urgency value carried into the giveaway category pick", () => {
    let wizard = createWizard("post", { urgency: 5 });
    const inputs = [
      "detailed",
      "Free couch",
      "A decent couch, free to a good home",
      "", // needValue
      "", // deadline
      "", // timeRange
      "", // images
      "item", // offerType
      "free-giveaway", // needCategory
    ];
    for (const input of inputs) {
      wizard = advanceWizard(wizard, input).state;
    }
    expect(wizard.data.needCategory).toBe("free-giveaway");
    expect(wizard.data.urgency).toBeUndefined();
  });

  it("derives the offer line from the title when a giveaway draft has none", () => {
    const { wizard, complete } = createCallOutWizard({
      title: "Couch, free pickup",
      description: "Giving away a couch, free pickup in Gosford",
      offerType: "item" as const,
      locationName: "gosford_2250",
      needCategory: "free-giveaway",
    });
    // No offerDescription in the draft — the derived line completes it.
    expect(complete).toBe(true);
    expect(wizard.data.offerDescription).toBe("Couch, free pickup");
    expect(wizard.prompt).toContain("Couch, free pickup");
  });

  it("never asks the contract question when editing a giveaway need", () => {
    const fields = getSteps("edit_need", { needCategory: "free-giveaway" }).map((s) => s.field);
    expect(fields).not.toContain("requiresContract");
    expect(fields).not.toContain("offerValue");
    // The valid-until date stays editable on a giveaway.
    expect(fields).toContain("deadline");
  });

  it("drops money from the offer-type choices for a giveaway", () => {
    let wizard = createWizard("post", { needCategory: "free-giveaway" });
    wizard = advanceWizard(wizard, "quick").state;
    wizard = advanceWizard(wizard, "Free couch").state;
    wizard = advanceWizard(wizard, "A decent couch, free to a good home").state;
    expect(wizard.prompt).toContain("What are you giving away?");
    expect(wizard.prompt).toContain("A service");
    expect(wizard.prompt).toContain("An item");
    expect(wizard.prompt).not.toContain("Money (I'll pay cash)");
  });

  it("rejects a money offer typed into a giveaway", () => {
    let wizard = createWizard("post", { needCategory: "free-giveaway" });
    wizard = advanceWizard(wizard, "quick").state;
    wizard = advanceWizard(wizard, "Free couch").state;
    wizard = advanceWizard(wizard, "A decent couch, free to a good home").state;
    const result = advanceWizard(wizard, "money");
    expect(result.state.prompt).toContain("Please choose one of: service, item");
    expect(result.state.data.offerType).toBeUndefined();
  });

  it("snaps a money offer to goods when the giveaway category is picked mid-wizard", () => {
    let wizard = createWizard("post");
    const inputs = [
      "detailed",
      "Free couch",
      "A decent couch, free to a good home",
      "", // needValue
      "", // deadline
      "", // timeRange
      "https://cdn.example.com/couch.jpg", // images — answered before the category pick
      "money", // offerType
      "free-giveaway", // needCategory
    ];
    for (const input of inputs) {
      wizard = advanceWizard(wizard, input).state;
    }
    expect(wizard.data.offerType).toBe("item");
    expect(wizard.data.requiresContract).toBe(false);
    // The need side of a giveaway is "nothing" — need-photos answered before
    // the category pick are dropped from the draft.
    expect(wizard.data.images).toBeUndefined();
    // The offer line derives from the title — the offer-description question
    // is gone, along with the dollar-value and contract steps. The very next
    // question is the offer photos.
    expect(wizard.data.offerDescription).toBe("Free couch");
    expect(wizard.prompt).toContain("Photos of what you're giving away");
    for (const input of ["", "", "1", "Gosford"]) {
      wizard = advanceWizard(wizard, input).state;
    }
    expect(wizard.prompt).toContain("Ready to Post?");
    expect(wizard.prompt).toContain("Free — nothing in return, no contract");
    expect(wizard.prompt).toContain("Free couch");
    expect(wizard.prompt).not.toContain("Contract");
  });

  it("keeps money on offer for ordinary needs", () => {
    let wizard = createWizard("post");
    wizard = advanceWizard(wizard, "quick").state;
    wizard = advanceWizard(wizard, "Fix my fence").state;
    wizard = advanceWizard(wizard, "The fence palings are falling off").state;
    expect(wizard.prompt).toContain("What are you offering in return?");
    expect(wizard.prompt).toContain("Money (I'll pay cash)");
  });
});

describe("community ask drafts", () => {
  const askDraft = {
    title: "Free help moving",
    description: "I need free help moving a couch this weekend",
    offerType: "nothing" as const,
    offerDescription: "Nothing in return — asking for a hand from the community",
    locationName: "gosford_2250",
    needCategory: "gift-request",
  };

  it("lands a complete ask draft on a review that names the community ask", () => {
    const { wizard, complete } = createCallOutWizard(askDraft);
    expect(complete).toBe(true);
    expect(wizard.prompt).toContain("Ready to Post?");
    expect(wizard.prompt).toContain("Community ask — nothing offered in return, no contract");
    expect(wizard.prompt).toContain("expires in 14 days");
    expect(wizard.prompt).not.toContain("Contract");
  });

  it("coerces a money-offering ask draft to nothing instead of rejecting it", () => {
    const { wizard, complete } = createCallOutWizard({
      ...askDraft,
      offerType: "money" as const,
      offerValue: "50",
    });
    expect(complete).toBe(true);
    expect(wizard.data.offerType).toBe("nothing");
    expect(wizard.data.offerValue).toBeUndefined();
    expect(wizard.data.requiresContract).toBe(false);
  });

  it("never asks the contract or dollar-value questions, even in detailed mode", () => {
    const fields = getSteps("post", {
      postMode: "detailed",
      needCategory: "gift-request",
    }).map((s) => s.field);
    expect(fields).not.toContain("requiresContract");
    expect(fields).not.toContain("offerValue");
    expect(fields).not.toContain("needValue");
    expect(fields).toContain("offerType");
  });

  it("never asks deadline, time estimate or offer photos — asks expire on a fixed 14-day clock", () => {
    const fields = getSteps("post", {
      postMode: "detailed",
      needCategory: "gift-request",
    }).map((s) => s.field);
    expect(fields).not.toContain("deadline");
    expect(fields).not.toContain("timeRange");
    // Nothing is offered, so there are no offer photos…
    expect(fields).not.toContain("offerImages");
    // …but photos of what they need help with stay.
    expect(fields).toContain("images");
  });

  it("never asks the contract, deadline or time-estimate questions when editing an ask", () => {
    const fields = getSteps("edit_need", { needCategory: "gift-request" }).map((s) => s.field);
    expect(fields).not.toContain("requiresContract");
    expect(fields).not.toContain("offerValue");
    expect(fields).not.toContain("deadline");
    expect(fields).not.toContain("timeRange");
  });

  it("drops a deadline answered before the ask category was picked", () => {
    let wizard = createWizard("post");
    const inputs = [
      "detailed",
      "Free help moving",
      "I need free help moving a couch this weekend",
      "", // needValue
      "2026-12-01", // deadline — answered before the category is known
      "2 hours", // timeRange — same
      "", // images
      "nothing", // offerType -> snaps the draft into the ask flow
    ];
    for (const input of inputs) {
      wizard = advanceWizard(wizard, input).state;
    }
    expect(wizard.data.needCategory).toBe("gift-request");
    // The fixed 14-day server clock means the answered date/estimate must
    // never reach the API.
    expect(wizard.data.deadline).toBeUndefined();
    expect(wizard.data.timeRange).toBeUndefined();
  });

  it("drops a deadline from an ask edit so the PATCH never resubmits it", () => {
    const wizard = createEditNeedWizard({
      id: "n1",
      status: "open",
      title: "Free help moving",
      description: "I need free help moving a couch",
      needCategory: "gift-request",
      offerType: "nothing",
      offerDescription: "Nothing in return",
      locationName: "Woy Woy",
      deadline: "2026-06-01T00:00:00Z",
      timeRange: "2 hours",
      requiredSkills: [],
      requiresContract: false,
    });
    expect(wizard.data.deadline).toBeUndefined();
    expect(wizard.data.timeRange).toBeUndefined();
  });

  it("pins the offer type to nothing with an explaining prompt", () => {
    let wizard = createWizard("post", { needCategory: "gift-request" });
    wizard = advanceWizard(wizard, "quick").state;
    wizard = advanceWizard(wizard, "Free help moving").state;
    wizard = advanceWizard(wizard, "I need free help moving a couch").state;
    expect(wizard.prompt).toContain(
      "A community ask offers nothing in return — helpers earn Giving back credit, not stars."
    );
    expect(wizard.prompt).toContain("Nothing — I'm asking for a hand");
    expect(wizard.prompt).not.toContain("A service");
    expect(wizard.prompt).not.toContain("An item");
    expect(wizard.prompt).not.toContain("Money (I'll pay cash)");
  });

  it("rejects a service or money offer typed into an ask", () => {
    let wizard = createWizard("post", { needCategory: "gift-request" });
    wizard = advanceWizard(wizard, "quick").state;
    wizard = advanceWizard(wizard, "Free help moving").state;
    wizard = advanceWizard(wizard, "I need free help moving a couch").state;
    const result = advanceWizard(wizard, "money");
    expect(result.state.prompt).toContain("Please choose one of: nothing");
    expect(result.state.data.offerType).toBeUndefined();
  });

  it("accepting the pinned choice stores offerType nothing", () => {
    let wizard = createWizard("post", { needCategory: "gift-request" });
    wizard = advanceWizard(wizard, "quick").state;
    wizard = advanceWizard(wizard, "Free help moving").state;
    wizard = advanceWizard(wizard, "I need free help moving a couch").state;
    const ok = advanceWizard(wizard, "nothing");
    expect(ok.state.data.offerType).toBe("nothing");
    // The contract and dollar-value questions are gone from the flow.
    expect(ok.state.prompt).toContain("Describe what you're offering");
  });

  it("picking 'nothing' as the offer type snaps the draft into the ask flow", () => {
    let wizard = createWizard("post");
    const inputs = [
      "detailed",
      "Free help moving",
      "I need free help moving a couch this weekend",
      "", // needValue
      "", // deadline
      "", // timeRange
      "", // images
      "nothing", // offerType
    ];
    for (const input of inputs) {
      wizard = advanceWizard(wizard, input).state;
    }
    expect(wizard.data.needCategory).toBe("gift-request");
    expect(wizard.data.requiresContract).toBe(false);
    // The category comes pre-answered — Enter keeps it and moves on.
    expect(wizard.prompt).toContain("What kind of exchange");
    wizard = advanceWizard(wizard, "").state;
    expect(wizard.data.needCategory).toBe("gift-request");
    expect(wizard.prompt).toContain("Describe what you're offering");
    for (const input of [
      "Nothing in return — asking for a hand from the community",
      "", // requiredSkills (offer photos are gone for asks)
      "1", // postedAs -> personal
      "Gosford", // locationName
    ]) {
      wizard = advanceWizard(wizard, input).state;
    }
    expect(wizard.prompt).toContain("Ready to Post?");
    expect(wizard.prompt).toContain("Community ask — nothing offered in return, no contract");
    expect(wizard.prompt).toContain("expires in 14 days");
    expect(wizard.prompt).not.toContain("Contract");
    expect(wizard.data.offerType).toBe("nothing");
    expect(wizard.data.deadline).toBeUndefined();
    expect(wizard.data.timeRange).toBeUndefined();
  });
});
