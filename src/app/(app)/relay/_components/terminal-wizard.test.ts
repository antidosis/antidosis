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
  ],
  INCOMPATIBLE_EXCHANGE_MODES: {} as Record<string, string[]>,
  getExchangeMode: ((v: string) =>
    ({ service: { label: "Service" }, item: { label: "Item" }, money: { label: "Money" } })[
      v as "service" | "item" | "money"
    ]) as unknown as (value: string | null | undefined) => { value: string; label: string } | null,
}));

vi.mock("@/lib/data/central-coast-suburbs", () => ({
  CENTRAL_COAST_SUBURBS: [
    { name: "Woy Woy", formatted: "Woy Woy, NSW 2256" },
    { name: "Terrigal", formatted: "Terrigal, NSW 2260" },
    { name: "Gosford", formatted: "Gosford, NSW 2250" },
  ],
}));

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
      const prompt = getPrompt("post", 15, { title: "Test" });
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
        "deadline",
        "needCategory",
        "requiredSkills",
        "requiresContract",
        "postedAs",
      ]) {
        expect(fields).toContain(field);
      }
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

    it("returns edit_need steps without image or creation-fixed fields", () => {
      const steps = getSteps("edit_need", {});
      const fields = steps.map((s) => s.field);
      expect(fields).not.toContain("images");
      expect(fields).not.toContain("offerImages");
      expect(fields).not.toContain("postMode");
      expect(fields).not.toContain("postedAs");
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
      expect(wizard.data.locationName).toBe("Gosford");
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
      // Step 3 is deadline (optional)
      const result = advanceWizard(wizard, "");
      expect(result.done).toBe(false);
      expect(result.state.step).toBe(4);
      expect(result.state.data.deadline).toBeUndefined();
    });

    it("validates invalid date format", () => {
      let wizard = createWizard("post");
      wizard = advanceWizard(wizard, "detailed").state;
      wizard = advanceWizard(wizard, "Fix roof").state;
      wizard = advanceWizard(wizard, "It's leaking").state;
      const result = advanceWizard(wizard, "not-a-date");
      expect(result.state.step).toBe(3);
      expect(result.state.prompt).toContain("YYYY-MM-DD");
    });

    it("accepts valid date", () => {
      let wizard = createWizard("post");
      wizard = advanceWizard(wizard, "detailed").state;
      wizard = advanceWizard(wizard, "Fix roof").state;
      wizard = advanceWizard(wizard, "It's leaking").state;
      const result = advanceWizard(wizard, "2026-06-01");
      expect(result.state.step).toBe(4);
      expect(result.state.data.deadline).toBe("2026-06-01");
    });

    it("validates offer type choice", () => {
      let wizard = createWizard("post");
      // Advance to offerType step (step 6)
      const inputs = ["detailed", "Fix roof", "It's leaking", "", "", "", "invalid"];
      for (const input of inputs) {
        const result = advanceWizard(wizard, input);
        wizard = result.state;
      }
      expect(wizard.step).toBe(6);
      expect(wizard.prompt).toContain("Please choose");
    });

    it("splits comma-separated required skills into a list", () => {
      const inputs = [...DETAILED_POST_INPUTS];
      inputs[11] = "plumbing, gas fitting ,,";
      const wizard = walkPost(inputs);
      expect(wizard.data.requiredSkills).toEqual(["plumbing", "gas fitting"]);
    });

    it("transforms yes/no to boolean for requiresContract", () => {
      const wizard = walkPost(DETAILED_POST_INPUTS);
      expect(wizard.data.requiresContract).toBe(true);
    });

    it("maps the postedAs choice for business and personal", () => {
      const business = walkPost(DETAILED_POST_INPUTS.map((v, i) => (i === 13 ? "2" : v)));
      expect(business.data.postedAs).toBe("business");
      const personal = walkPost(DETAILED_POST_INPUTS);
      expect(personal.data.postedAs).toBe("personal");
    });

    it("validates location", () => {
      const inputs = [...DETAILED_POST_INPUTS];
      inputs[14] = "NotAPlace";
      const wizard = walkPost(inputs);
      expect(wizard.step).toBe(14);
      expect(wizard.prompt).toContain("Not a valid Central Coast suburb");
    });

    it("accepts valid location", () => {
      const wizard = walkPost(DETAILED_POST_INPUTS);
      expect(wizard.step).toBe(15); // Review step
      expect(wizard.data.locationName).toBe("Woy Woy");
    });

    it("completes on /yes at review step", () => {
      const wizard = walkPost(DETAILED_POST_INPUTS);
      expect(wizard.step).toBe(15);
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
      expect(result.state.step).toBe(15);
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
  });

  describe("tutorial wizard", () => {
    it("advances on correct command", () => {
      const wizard = createWizard("tutorial");
      const result = advanceWizard(wizard, "/whoami");
      expect(result.done).toBe(false);
      expect(result.state.step).toBe(1);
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
    expect(ok.state.data.locationName).toBe("Gosford");
  });
});
