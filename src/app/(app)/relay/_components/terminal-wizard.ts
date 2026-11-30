/**
 * Terminal Wizard Engine
 * ======================
 * Multi-step interactive flows that persist across reloads.
 * Validation tracks the API schemas (src/lib/schemas) the wizards submit to —
 * e.g. the needs wizard enforces createNeedSchema's limits and stores suburbs
 * in the `formatted` snake_case form the API accepts — but the flow itself is
 * terminal-native (quick/detailed modes, /edit jumps), not a copy of the web
 * forms.
 */

import type { ApiNeed } from "@/lib/api-types";
import { EXCHANGE_MODES, INCOMPATIBLE_EXCHANGE_MODES, getExchangeMode } from "@/lib/categories";
import { CENTRAL_COAST_SUBURBS, displayLocation } from "@/lib/data/central-coast-suburbs";
import {
  REGULATED_DECLARATION_TICK,
  credentialTypeLabel,
  detectRegulatedWork,
} from "@/lib/regulated-work";

import type { CallOutDraft } from "./terminal-agent";
import type { WizardChoice, WizardData, WizardState, WizardValue } from "./terminal-session";

// ─── Wizard Step Types ───────────────────────────────────────

type StepType =
  "text" | "number" | "choice" | "confirm" | "multiselect" | "date" | "file" | "review";

interface WizardStep {
  field: string;
  type: StepType;
  prompt: string;
  placeholder?: string;
  validate?: (value: string, data: WizardData) => string | null; // null = valid, string = error
  choices?: WizardChoice[];
  optional?: boolean;
  default?: (data: WizardData) => string | undefined;
  transform?: (value: string, data: WizardData) => WizardValue;
}

// ─── Shared Validators ───────────────────────────────────────

function minMaxValidator(min: number, max: number) {
  return (value: string) => {
    const len = value.trim().length;
    if (len < min) return `Too short. Minimum ${min} characters.`;
    if (len > max) return `Too long. Maximum ${max} characters.`;
    return null;
  };
}

function numberValidator(min?: number, max?: number) {
  return (value: string) => {
    if (!value.trim()) return null; // optional numbers handled by optional flag
    // Strict: Number() rejects trailing garbage ("80abc") that parseFloat
    // would silently accept and the API would then 400 on.
    const num = Number(value.trim());
    if (isNaN(num)) return "Please enter a valid number.";
    if (min !== undefined && num < min) return `Minimum value is ${min}.`;
    if (max !== undefined && num > max) return `Maximum value is ${max}.`;
    return null;
  };
}

function choiceValidator(choices: string[]) {
  return (value: string) => {
    const v = value.trim();
    const num = parseInt(v, 10);
    if (!isNaN(num) && num >= 1 && num <= choices.length) return null;
    if (choices.some((c) => c.toLowerCase() === v.toLowerCase())) return null;
    return `Please choose one of: ${choices.join(", ")}`;
  };
}

function dateValidator() {
  return (value: string) => {
    const v = value.trim();
    if (!v) return null; // optional dates handled by optional flag
    const regex = /^\d{4}-\d{2}-\d{2}$/;
    if (!regex.test(v)) return "Please enter a valid date in YYYY-MM-DD format.";
    const d = new Date(v);
    if (isNaN(d.getTime())) return "Invalid date.";
    return null;
  };
}

function urlValidator() {
  return (value: string) => {
    const v = value.trim();
    if (!v) return null; // optional URLs handled by optional flag
    try {
      const url = new URL(v);
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        return "URL must start with http:// or https://.";
      }
      return null;
    } catch {
      return "Please enter a valid URL.";
    }
  };
}

// ─── Post Need Wizard ────────────────────────────────────────
// Field constraints mirror createNeedSchema (src/lib/schemas/needs.ts);
// the step flow itself is terminal-native (quick/detailed, /edit jumps).

/** Exact-match a typed suburb (name or formatted form) against the pilot list. */
function findSuburbMatch(value: string) {
  const v = value.trim().toLowerCase();
  return CENTRAL_COAST_SUBURBS.find(
    (s) => s.name.toLowerCase() === v || s.formatted.toLowerCase() === v
  );
}

const SUBURB_ERROR = "Not a valid Central Coast suburb. Try: Woy Woy, Terrigal, Gosford...";

const OFFER_TYPE_CHOICES = [
  { value: "service", label: "A service (I'll do something for you)" },
  { value: "item", label: "An item (I'll give you something)" },
  { value: "money", label: "Money (I'll pay cash)" },
];

const CONTRACT_CHOICES = [
  { value: "yes", label: "Yes, require a formal contract" },
  { value: "no", label: "No, informal agreement is fine" },
];

const POST_MODE_CHOICES = [
  { value: "quick", label: "Quick post — just the essentials, on the board in a minute" },
  { value: "detailed", label: "Detailed post — deadline, skills, contract, every option" },
];

const POSTED_AS_CHOICES = [
  { value: "personal", label: "Personal — shows your public profile" },
  {
    value: "business",
    label: "Business — shows your directory listing (needs a live listing + ABN)",
  },
];

// Mirrors WEEKDAY_CODES in src/lib/schemas/needs.ts (kept local so this
// module stays free of schema imports the wizard tests mock around).
const WEEKDAY_CHOICES = [
  { value: "mon", label: "Monday" },
  { value: "tue", label: "Tuesday" },
  { value: "wed", label: "Wednesday" },
  { value: "thu", label: "Thursday" },
  { value: "fri", label: "Friday" },
  { value: "sat", label: "Saturday" },
  { value: "sun", label: "Sunday" },
];

const WEEKDAY_SHORT: Record<string, string> = {
  mon: "Mon",
  tue: "Tue",
  wed: "Wed",
  thu: "Thu",
  fri: "Fri",
  sat: "Sat",
  sun: "Sun",
};

/**
 * Parse a comma-separated weekday pick (numbers 1-7, codes, or full names)
 * into deduped weekday codes in week order. Null = invalid input.
 */
function parseWeekdayList(value: string): string[] | null {
  const tokens = value
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  if (tokens.length === 0) return null;
  const picked = new Set<string>();
  for (const token of tokens) {
    let code: string | undefined;
    if (/^\d+$/.test(token)) {
      const num = parseInt(token, 10);
      code = num >= 1 && num <= WEEKDAY_CHOICES.length ? WEEKDAY_CHOICES[num - 1].value : undefined;
    } else {
      code = WEEKDAY_CHOICES.find(
        (d) => d.value === token || d.label.toLowerCase() === token
      )?.value;
    }
    if (!code) return null;
    picked.add(code);
  }
  return WEEKDAY_CHOICES.map((d) => d.value).filter((code) => picked.has(code));
}

function numberedChoiceTransform(choices: { value: string }[]) {
  return (value: string) => {
    const v = value.trim().toLowerCase();
    const num = parseInt(v, 10);
    if (!isNaN(num) && num >= 1 && num <= choices.length) return choices[num - 1].value;
    return v;
  };
}

function getNeedCategoryChoices(offerType: string | undefined) {
  const incompatible = offerType ? INCOMPATIBLE_EXCHANGE_MODES[offerType] || [] : [];
  return EXCHANGE_MODES.filter((m) => !incompatible.includes(m.value)).map((m, i) => ({
    value: m.value,
    label: `${i + 1}. ${m.label}`,
  }));
}

const POST_WIZARD_STEPS: WizardStep[] = [
  {
    field: "postMode",
    type: "choice",
    prompt: "How do you want to post?",
    choices: POST_MODE_CHOICES,
    validate: choiceValidator(["1", "2", "quick", "detailed"]),
    transform: numberedChoiceTransform(POST_MODE_CHOICES),
  },
  {
    field: "title",
    type: "text",
    prompt: "What do you need? Keep it short and specific.",
    placeholder: "e.g. Fix a leaking kitchen tap",
    validate: minMaxValidator(3, 200),
  },
  {
    field: "description",
    type: "text",
    prompt: "Tell us more about it. What's the situation, timeline, and any requirements?",
    placeholder:
      "e.g. The tap under the sink has been dripping for a week. I have the replacement washer. Needs to be done by Saturday.",
    validate: minMaxValidator(10, 5000),
  },
  {
    field: "needValue",
    type: "number",
    prompt: "Rough dollar value of what you're asking for? (helps both sides judge fairness)",
    placeholder: "e.g. 80 (optional — press Enter to skip)",
    validate: numberValidator(0, 1000000),
    optional: true,
  },
  {
    field: "deadline",
    type: "date",
    prompt: "When does this need to be done by?",
    placeholder: "YYYY-MM-DD (optional — press Enter to skip)",
    validate: dateValidator(),
    optional: true,
  },
  {
    field: "timeRange",
    type: "text",
    prompt: "How long do you think this will take?",
    placeholder: "e.g. 2 hours, 1 weekend (optional — press Enter to skip)",
    validate: minMaxValidator(0, 100),
    optional: true,
  },
  {
    field: "availableDays",
    type: "multiselect",
    prompt: "Which days suit this need? Answer with numbers or names, comma-separated.",
    choices: WEEKDAY_CHOICES,
    validate: (value) =>
      parseWeekdayList(value)
        ? null
        : "Please pick days from the list — numbers or names, comma-separated (e.g. 1,3 or mon,wed).",
    transform: (value) => parseWeekdayList(value) ?? undefined,
    optional: true,
  },
  {
    field: "images",
    type: "text",
    prompt:
      "Got a photo of what you need? Click the 📎 paperclip below to attach up to 5 images, then press Enter.",
    validate: urlValidator(),
    // The API expects an array — a typed URL becomes a one-item list.
    transform: (value) => [value.trim()],
    optional: true,
  },
  {
    field: "offerType",
    type: "choice",
    prompt: "What are you offering in return?",
    choices: OFFER_TYPE_CHOICES,
    validate: choiceValidator(["1", "2", "3", "service", "item", "money"]),
    transform: (value) => {
      const v = value.trim().toLowerCase();
      const num = parseInt(v, 10);
      if (!isNaN(num) && num >= 1 && num <= OFFER_TYPE_CHOICES.length) {
        return OFFER_TYPE_CHOICES[num - 1].value;
      }
      return v;
    },
  },
  {
    field: "needCategory",
    type: "choice",
    prompt: "What kind of exchange is this? (filtered based on what you're offering)",
    choices: [],
    validate: (value, data) => {
      if (!value.trim()) return null;
      const choices = getNeedCategoryChoices(str(data.offerType) || undefined);
      const valid = choices.map((c) => c.value);
      const num = parseInt(value, 10);
      if (!isNaN(num) && num >= 1 && num <= choices.length) return null;
      if (valid.some((c) => c.toLowerCase() === value.trim().toLowerCase())) return null;
      return "Please choose a valid category number or value.";
    },
    transform: (value, data) => {
      const v = value.trim().toLowerCase();
      const choices = getNeedCategoryChoices(str(data.offerType) || undefined);
      const num = parseInt(v, 10);
      if (!isNaN(num) && num >= 1 && num <= choices.length) {
        return choices[num - 1].value;
      }
      return v;
    },
    optional: true,
  },
  {
    field: "offerDescription",
    type: "text",
    prompt: "Describe what you're offering. The more detail, the better your match rate.",
    placeholder: "e.g. $80 cash, or I can tutor your kid in maths for 2 hours",
    validate: minMaxValidator(3, 2000),
  },
  {
    field: "offerValue",
    type: "number",
    prompt: "Rough dollar value of what you're offering? (helps people gauge fairness)",
    placeholder: "e.g. 80 (optional — press Enter to skip)",
    validate: numberValidator(0),
    optional: true,
  },
  {
    field: "offerImages",
    type: "text",
    prompt:
      "Got a photo of what you're offering? Click the 📎 paperclip below to attach up to 5 images, then press Enter.",
    validate: urlValidator(),
    // The API expects an array — a typed URL becomes a one-item list.
    transform: (value) => [value.trim()],
    optional: true,
  },
  {
    field: "requiredSkills",
    type: "text",
    prompt: "Any skills the helper should have? Separate them with commas.",
    placeholder: "e.g. plumbing, gas fitting (optional — press Enter to skip)",
    optional: true,
    transform: (value) =>
      value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 10),
  },
  {
    field: "requiresContract",
    type: "choice",
    prompt: "Do you want a formal contract for this deal?",
    choices: CONTRACT_CHOICES,
    validate: choiceValidator(["1", "2", "yes", "no", "y", "n"]),
    transform: (value) => {
      const v = value.trim().toLowerCase();
      return v === "yes" || v === "y" || v === "1";
    },
  },
  {
    field: "postedAs",
    type: "choice",
    prompt: "Post as yourself or as your business?",
    choices: POSTED_AS_CHOICES,
    validate: choiceValidator(["1", "2", "personal", "business"]),
    transform: numberedChoiceTransform(POSTED_AS_CHOICES),
  },
  {
    field: "locationName",
    type: "text",
    prompt: "Where are you based? Central Coast NSW suburbs only during the pilot.",
    placeholder: "e.g. Woy Woy, Terrigal, Gosford",
    validate: (value) => (findSuburbMatch(value) ? null : SUBURB_ERROR),
    // Store the formatted snake_case form (woy_woy_2256) — the API rejects
    // anything else, same as LocationAutocomplete's onChange.
    transform: (value) => findSuburbMatch(value)?.formatted ?? value.trim(),
  },
  {
    field: "_review",
    type: "review",
    prompt: "",
  },
];

// Rideshare posts must name a destination (createNeedSchema superRefine).
// getSteps splices this in only when needCategory === "rideshare".
const DESTINATION_STEP: WizardStep = {
  field: "destinationName",
  type: "text",
  prompt: "Where is the ride to? Destination suburb, Central Coast NSW only during the pilot.",
  placeholder: "e.g. Gosford, Terrigal, Woy Woy",
  validate: (value) => {
    if (value.trim().length > 120) return "Destination must be under 120 characters.";
    return findSuburbMatch(value) ? null : SUBURB_ERROR;
  },
  transform: (value) => findSuburbMatch(value)?.formatted ?? value.trim(),
};

// ─── Review Wizard ───────────────────────────────────────────

const REVIEW_WIZARD_STEPS: WizardStep[] = [
  {
    field: "targetId",
    type: "choice",
    prompt: "Which completed deal do you want to review?",
    choices: [], // populated from user's completed contracts/acceptances
    validate: (value) => {
      const v = value.trim();
      if (!v) return "Please select a completed deal to review.";
      // Actual choices are injected at wizard creation time; this is a fallback
      return null;
    },
  },
  {
    field: "rating",
    type: "choice",
    prompt: "Rating (1-10):",
    choices: Array.from({ length: 10 }, (_, i) => ({ value: String(i + 1), label: `${i + 1}/10` })),
    validate: choiceValidator(Array.from({ length: 10 }, (_, i) => String(i + 1))),
    transform: (value) => parseInt(value, 10),
  },
  {
    field: "comment",
    type: "text",
    prompt: "Public comment (optional, max 2000 characters):",
    optional: true,
    validate: minMaxValidator(0, 2000),
  },
  {
    field: "privateFeedback",
    type: "text",
    prompt: "Private feedback for the platform (optional, max 2000 characters):",
    optional: true,
    validate: minMaxValidator(0, 2000),
  },
  {
    field: "_review",
    type: "review",
    prompt: "",
  },
];

// ─── Credential Wizard ───────────────────────────────────────

const CREDENTIAL_TYPE_CHOICES = [
  { value: "license", label: "License" },
  { value: "qualification", label: "Qualification" },
  { value: "certification", label: "Certification" },
  { value: "ticket", label: "Ticket" },
  { value: "resume", label: "Resume" },
  { value: "identification", label: "Identification" },
  { value: "insurance", label: "Insurance" },
  { value: "wwcc", label: "Working With Children Check" },
  { value: "criminal_history", label: "Criminal History Check" },
  { value: "business_registration", label: "Business Registration" },
  { value: "other", label: "Other" },
];

const CREDENTIAL_WIZARD_STEPS: WizardStep[] = [
  {
    field: "type",
    type: "choice",
    prompt: "Credential type:",
    choices: CREDENTIAL_TYPE_CHOICES,
    validate: choiceValidator(CREDENTIAL_TYPE_CHOICES.map((c) => c.value)),
    transform: numberedChoiceTransform(CREDENTIAL_TYPE_CHOICES),
  },
  {
    field: "title",
    type: "text",
    prompt: 'Title (e.g. "Working With Children Check"):',
    validate: minMaxValidator(1, 200),
  },
  {
    field: "subType",
    type: "text",
    prompt: 'Sub-type (optional, e.g. "Class 1"):',
    optional: true,
  },
  {
    field: "description",
    type: "text",
    prompt: "Description (optional, max 2000 chars):",
    optional: true,
    validate: minMaxValidator(0, 2000),
  },
  {
    field: "documentNumber",
    type: "text",
    prompt: "Document number (optional):",
    optional: true,
  },
  {
    field: "issuedBy",
    type: "text",
    prompt: "Issued by (optional):",
    optional: true,
  },
  {
    field: "issuedAt",
    type: "date",
    prompt: "Issue date (optional, YYYY-MM-DD):",
    validate: dateValidator(),
    optional: true,
  },
  {
    field: "expiresAt",
    type: "date",
    prompt: "Expiry date (optional, YYYY-MM-DD):",
    validate: dateValidator(),
    optional: true,
  },
  {
    field: "isPublic",
    type: "choice",
    prompt: "Make this credential publicly visible?",
    choices: [
      { value: "yes", label: "Yes, show on my public profile" },
      { value: "no", label: "No, keep private" },
    ],
    validate: choiceValidator(["1", "2", "yes", "no"]),
    transform: (value) => {
      const v = value.trim().toLowerCase();
      return v === "yes" || v === "y" || v === "1";
    },
  },
  {
    field: "_review",
    type: "review",
    prompt: "",
  },
];

// ─── Tutorial Wizard ─────────────────────────────────────────

const TUTORIAL_STEPS: { prompt: string; check?: string; hint?: string }[] = [
  {
    prompt:
      "👋 Welcome! I'm your Relay guide. Let's get you started.\n\nFirst, let's see who you are. Type /whoami and press Enter.",
    check: "whoami",
    hint: "Type /whoami and press Enter.",
  },
  {
    prompt:
      "Great! Now let's see what's happening on the platform. Type /needs to browse open needs.",
    check: "needs",
    hint: "Type /needs and press Enter.",
  },
  {
    prompt:
      "Nice! You can browse needs. Now let's say hello to someone. First, see who's online: type /who",
    check: "who",
    hint: "Type /who and press Enter.",
  },
  {
    prompt: "Perfect. Now let's check your inbox. Type /notifications",
    check: "notifications",
    hint: "Type /notifications and press Enter.",
  },
  {
    prompt: "Good! Let's explore your activity. Type /stats",
    check: "stats",
    hint: "Type /stats and press Enter.",
  },
  {
    prompt:
      "Excellent. You're getting the hang of this! One more thing — the help system. Type /help",
    check: "help",
    hint: "Type /help and press Enter.",
  },
  {
    prompt:
      "🎉 Tutorial complete! You're ready to use the Relay.\n\nPro tip: Type /tips anytime for random advice, and /help advanced when you want to see everything.\n\nWelcome to the community!",
  },
];

// ─── Wizard Engine ───────────────────────────────────────────

/** Friendly /edit names for fields whose step id isn't what users call them. */
const EDIT_FIELD_ALIASES: Record<string, string> = {
  category: "needCategory",
};

export function createWizard(type: WizardState["type"], initData?: WizardData): WizardState {
  return {
    type,
    step: 0,
    data: initData || {},
    prompt: getPrompt(type, 0, initData || {}),
  };
}

/**
 * Build a post wizard from a parsed call-out. A complete draft lands on the
 * review step (one /yes from the board); an incomplete one starts at the
 * first missing required field so the wizard asks only for what's missing.
 * Pre-filled values must pass the same validators as typed answers — anything
 * the API would reject is treated as missing — and passing values run through
 * the step transform so they store in API shape (e.g. formatted suburbs).
 */
export function createCallOutWizard(draft: CallOutDraft): {
  wizard: WizardState;
  complete: boolean;
} {
  const data: WizardData = {
    postMode: "quick",
    title: draft.title,
    description: draft.description,
    offerType: draft.offerType,
    offerDescription: draft.offerDescription,
    offerValue: draft.offerValue,
    locationName: draft.locationName,
    needCategory: draft.needCategory,
    destinationName: draft.destinationName,
  };
  for (const step of POST_WIZARD_STEPS) {
    const value = data[step.field];
    if (typeof value !== "string" || !value) continue;
    if (step.validate && step.validate(value, data)) {
      data[step.field] = undefined;
      continue;
    }
    if (step.transform) data[step.field] = step.transform(value, data);
  }
  // destinationName is spliced into the flow by getSteps, not part of
  // POST_WIZARD_STEPS, so the loop above never checks it — apply the same
  // validate/transform here. It only survives on a rideshare draft; a stale
  // destination on any other category is dropped, matching advanceWizard.
  if (typeof data.destinationName === "string" && data.destinationName) {
    if (
      str(data.needCategory) !== "rideshare" ||
      (DESTINATION_STEP.validate && DESTINATION_STEP.validate(data.destinationName, data))
    ) {
      data.destinationName = undefined;
    } else if (DESTINATION_STEP.transform) {
      data.destinationName = DESTINATION_STEP.transform(data.destinationName, data);
    }
  }
  const steps = getSteps("post", data);
  const requiredFields = ["title", "description", "offerType", "offerDescription", "locationName"];
  // The API rejects a rideshare post with no destination.
  if (str(data.needCategory) === "rideshare") requiredFields.push("destinationName");
  const firstMissing = steps.findIndex((s) => requiredFields.includes(s.field) && !data[s.field]);
  const reviewIdx = steps.findIndex((s) => s.type === "review");
  const stepIdx = firstMissing === -1 ? reviewIdx : firstMissing;
  const wizard = createWizard("post", data);
  wizard.step = stepIdx;
  wizard.prompt = getPrompt("post", stepIdx, data);
  return { wizard, complete: firstMissing === -1 };
}

export function getPrompt(type: WizardState["type"], step: number, data: WizardData): string {
  if (type === "tutorial") {
    const s = TUTORIAL_STEPS[step];
    if (!s) return "Tutorial complete! Type /exit or continue exploring.";
    return s.prompt;
  }

  const steps = getSteps(type, data);
  const s = steps[step];
  if (!s || s.type === "review") {
    if (type === "post") return buildPostReview(data);
    if (type === "review") return buildReviewReview(data);
    if (type === "credential") return buildCredentialReview(data);
    if (type === "edit_need") return buildEditNeedReview(data);
    return "Wizard complete. Type /yes to confirm, /back to edit, or /cancel to abort.";
  }

  // Dynamic category choices for post wizard
  if (type === "post" && s.field === "needCategory") {
    const choices = getNeedCategoryChoices(str(data.offerType) || undefined);
    const choiceText = choices.map((c) => `   ${c.label}`).join("\n");
    return `${s.prompt}\n${choiceText}\n\n> `;
  }

  // Review wizard: show the numbered deal list persisted in wizard data
  if (type === "review" && s.field === "targetId" && Array.isArray(data._dealChoices)) {
    const list = (data._dealChoices as WizardChoice[])
      .map((c, i) => `   ${i + 1}. ${c.label}`)
      .join("\n");
    return `🧙 ${getWizardTitle(type)} (Step ${step + 1}/${getTotalSteps(type, data)})\n\n${s.prompt}\n${list}\n\n> `;
  }

  let prompt = `🧙 ${getWizardTitle(type)} (Step ${step + 1}/${getTotalSteps(type, data)})\n\n${s.prompt}`;
  if (s.optional) prompt += " (optional, press Enter to skip)";
  if (s.placeholder) prompt += `\n[${s.placeholder}]`;
  if (s.choices && s.field !== "needCategory") {
    prompt += "\n" + s.choices.map((c, i) => `   ${i + 1}. ${c.label}`).join("\n");
  }
  prompt += "\n\n> ";
  return prompt;
}

function getWizardTitle(type: WizardState["type"]): string {
  const titles: Record<string, string> = {
    post: "Need Creator",
    review: "Review Writer",
    credential: "Credential Uploader",
    tutorial: "Tutorial",
    edit_need: "Need Editor",
  };
  return titles[type] || "Wizard";
}

/** Fields a quick post asks for — everything else gets a sensible default. */
const QUICK_POST_FIELDS = [
  "postMode",
  "title",
  "description",
  "offerType",
  "offerDescription",
  "locationName",
  "_review",
];

function insertBeforeReview(steps: WizardStep[], step: WizardStep): WizardStep[] {
  const reviewIdx = steps.findIndex((s) => s.type === "review");
  const at = reviewIdx === -1 ? steps.length : reviewIdx;
  return [...steps.slice(0, at), step, ...steps.slice(at)];
}

/** Rideshare posts gain a destination step, in quick and detailed modes alike. */
function withDestinationStep(steps: WizardStep[], data: WizardData): WizardStep[] {
  if (str(data.needCategory) !== "rideshare") return steps;
  if (steps.some((s) => s.field === "destinationName")) return steps;
  // Right after the category pick when it's in the flow, so answering
  // "rideshare" leads straight into the destination question.
  const catIdx = steps.findIndex((s) => s.field === "needCategory");
  if (catIdx !== -1) {
    return [...steps.slice(0, catIdx + 1), DESTINATION_STEP, ...steps.slice(catIdx + 1)];
  }
  return insertBeforeReview(steps, DESTINATION_STEP);
}

export function getSteps(type: WizardState["type"], data: WizardData): WizardStep[] {
  switch (type) {
    case "post": {
      // Quick post asks only the essentials; detailed asks for every option.
      let steps =
        str(data.postMode) === "quick"
          ? POST_WIZARD_STEPS.filter((s) => QUICK_POST_FIELDS.includes(s.field))
          : POST_WIZARD_STEPS;
      // A review-step /edit can target a field the current mode hides (e.g.
      // category on a quick post) — splice it in ahead of the review.
      const editField = str(data._editField);
      if (editField && !steps.some((s) => s.field === editField)) {
        const hidden = POST_WIZARD_STEPS.find((s) => s.field === editField && s.type !== "review");
        if (hidden) steps = insertBeforeReview(steps, hidden);
      }
      return withDestinationStep(steps, data);
    }
    case "review":
      return REVIEW_WIZARD_STEPS;
    case "credential":
      return CREDENTIAL_WIZARD_STEPS;
    case "edit_need":
      // Edit wizard uses same steps as post but skips attachments, the value
      // signals and the fields that are fixed at creation (post mode,
      // posted-as identity) — those never ship in a PATCH (see
      // buildNeedSubmitBody), same rule as images.
      return withDestinationStep(
        POST_WIZARD_STEPS.filter(
          (s) =>
            ![
              "postMode",
              "postedAs",
              "images",
              "offerImages",
              "needValue",
              "availableDays",
            ].includes(s.field)
        ),
        data
      );
    default:
      return [];
  }
}

function getTotalSteps(type: WizardState["type"], data: WizardData): number {
  if (type === "tutorial") return TUTORIAL_STEPS.length;
  return getSteps(type, data).length;
}

export function advanceWizard(
  state: WizardState,
  input: string
): { state: WizardState; done: boolean; cancelled: boolean; goBack: boolean } {
  const text = input.trim();

  if (text === "/cancel" || text === "/quit" || text === "/abort") {
    return {
      state: { ...state, step: -1, prompt: "Wizard cancelled." },
      done: true,
      cancelled: true,
      goBack: false,
    };
  }

  if (text === "/back" || text === "/prev") {
    const prevStep = Math.max(0, state.step - 1);
    return {
      state: { ...state, step: prevStep, prompt: getPrompt(state.type, prevStep, state.data) },
      done: false,
      cancelled: false,
      goBack: true,
    };
  }

  // Tutorial special handling
  if (state.type === "tutorial") {
    const step = TUTORIAL_STEPS[state.step];
    if (step?.check) {
      const cmd = text.replace(/^\//, "").trim().toLowerCase();
      if (cmd !== step.check.toLowerCase()) {
        return {
          state: { ...state, prompt: `Not quite. ${step.hint || "Try again."}` },
          done: false,
          cancelled: false,
          goBack: false,
        };
      }
    }
    const nextStep = state.step + 1;
    // The last entry is the completion message, not a question — when the
    // final checked step passes, finish immediately instead of waiting on a
    // phantom extra Enter.
    const done = nextStep >= TUTORIAL_STEPS.length || !TUTORIAL_STEPS[nextStep]?.check;
    return {
      state: { ...state, step: nextStep, prompt: getPrompt("tutorial", nextStep, state.data) },
      done,
      cancelled: false,
      goBack: false,
    };
  }

  const steps = getSteps(state.type, state.data);
  const currentStep = steps[state.step];

  if (!currentStep || currentStep.type === "review") {
    // Review/confirm step: only /yes submits, /edit jumps back, anything else
    // re-shows the hint — never store-and-submit arbitrary input.
    if (text === "/yes" || text === "/confirm" || text === "/submit") {
      return {
        state: { ...state, step: -1, prompt: "" },
        done: true,
        cancelled: false,
        goBack: false,
      };
    }
    // /edit <number> or /edit <fieldname>
    const editMatch = text.match(/^\/edit\s+(\d+|\w+)$/i);
    if (editMatch) {
      let target = editMatch[1];
      let targetStep = -1;
      let newData = state.data;
      if (/^\d+$/.test(target)) {
        targetStep = parseInt(target, 10) - 1;
      } else {
        target = EDIT_FIELD_ALIASES[target.toLowerCase()] ?? target;
        targetStep = steps.findIndex((s) => s.field === target);
        if (
          targetStep === -1 &&
          state.type === "post" &&
          POST_WIZARD_STEPS.some((s) => s.field === target && s.type !== "review")
        ) {
          // The field is hidden by the current post mode (e.g. category on a
          // quick post) — splice it into the flow so the edit lands somewhere.
          newData = { ...state.data, _editField: target };
          targetStep = getSteps("post", newData).findIndex((s) => s.field === target);
        }
      }
      if (targetStep >= 0 && targetStep < getSteps(state.type, newData).length) {
        return {
          state: {
            ...state,
            step: targetStep,
            data: newData,
            prompt: getPrompt(state.type, targetStep, newData),
          },
          done: false,
          cancelled: false,
          goBack: false,
        };
      }
      return {
        state: {
          ...state,
          prompt: `❌ Invalid step. ${getEditHint(steps)}\n\n${getPrompt(state.type, state.step, state.data)}`,
        },
        done: false,
        cancelled: false,
        goBack: false,
      };
    }
    return {
      state: {
        ...state,
        prompt: `Type /yes to confirm, /edit <number> to change a field, /back to go back, or /cancel to abort.`,
      },
      done: false,
      cancelled: false,
      goBack: false,
    };
  }

  // Review wizard: re-derive the deal choices persisted in wizard data so a
  // numeric pick maps to the deal's UUID (never a raw "1").
  let effectiveStep = currentStep;
  if (
    state.type === "review" &&
    currentStep &&
    currentStep.field === "targetId" &&
    Array.isArray(state.data._dealChoices)
  ) {
    const dealChoices = state.data._dealChoices as WizardChoice[];
    effectiveStep = {
      ...currentStep,
      choices: dealChoices,
      validate: (value: string) => {
        const v = value.trim();
        if (!v) return "Please select a completed deal to review.";
        const num = parseInt(v, 10);
        if (!isNaN(num) && num >= 1 && num <= dealChoices.length) return null;
        if (dealChoices.some((c) => c.value === v)) return null;
        return `Please choose a number between 1 and ${dealChoices.length}.`;
      },
      transform: (value: string) => {
        const v = value.trim();
        const num = parseInt(v, 10);
        if (!isNaN(num) && num >= 1 && num <= dealChoices.length) {
          return dealChoices[num - 1].value;
        }
        return v;
      },
    };
  }

  // Skip optional fields
  if (effectiveStep.optional && !text) {
    const nextStep = state.step + 1;
    const newData = { ...state.data };
    // Only clear field if it wasn't pre-populated (e.g. attachments captured by client)
    if (!(effectiveStep.field in newData)) {
      newData[effectiveStep.field] = undefined;
    }
    return {
      state: {
        ...state,
        step: nextStep,
        data: newData,
        prompt: getPrompt(state.type, nextStep, newData),
      },
      done: nextStep >= steps.length,
      cancelled: false,
      goBack: false,
    };
  }

  // Validation
  if (effectiveStep.validate) {
    const error = effectiveStep.validate(text, state.data);
    if (error) {
      return {
        state: {
          ...state,
          prompt: `❌ ${error}\n\n${getPrompt(state.type, state.step, state.data)}`,
        },
        done: false,
        cancelled: false,
        goBack: false,
      };
    }
  }

  // Transform and store
  const rawValue = text.trim();
  const value = effectiveStep.transform ? effectiveStep.transform(rawValue, state.data) : rawValue;
  const newData = { ...state.data, [effectiveStep.field]: value };
  // The destination only applies to rideshare — switching the category away
  // drops it so a stale value never reaches the API.
  if (effectiveStep.field === "needCategory" && value !== "rideshare") {
    delete newData.destinationName;
  }

  const nextStep = state.step + 1;
  return {
    state: {
      ...state,
      step: nextStep,
      data: newData,
      prompt: getPrompt(state.type, nextStep, newData),
    },
    done: nextStep >= steps.length,
    cancelled: false,
    goBack: false,
  };
}

/** Coerce a wizard value to its string form for display and validation. */
function str(value: WizardValue | undefined): string {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return "";
}

// ─── Review Builders ─────────────────────────────────────────

function getEditHint(steps: WizardStep[]): string {
  const editable = steps.map((s, i) => `    /edit ${i + 1}  → ${s.field}`).join("\n");
  return `Edit any field:\n${editable}`;
}

const POST_FIELD_LABELS: Record<string, string> = {
  postMode: "Post mode",
  title: "Title",
  description: "Description",
  needValue: "Ask Value",
  deadline: "Deadline",
  timeRange: "Time",
  availableDays: "Days",
  images: "Need Photos",
  offerType: "Offer Type",
  needCategory: "Category",
  offerDescription: "Offer Desc",
  offerValue: "Value",
  offerImages: "Offer Photos",
  requiredSkills: "Skills",
  requiresContract: "Contract",
  postedAs: "Post As",
  locationName: "Location",
  destinationName: "Destination",
};

function formatPostField(field: string, data: WizardData): string {
  switch (field) {
    case "postMode":
      return str(data.postMode) === "quick" ? "Quick" : "Detailed";
    case "images":
    case "offerImages": {
      const attached = Array.isArray(data[field]) ? (data[field] as string[]) : [];
      return attached.length > 0 ? `${attached.length} attached` : "None";
    }
    case "needCategory":
      return getExchangeMode(str(data.needCategory) || null)?.label || "—";
    case "locationName":
    case "destinationName": {
      // Stored formatted (woy_woy_2256) — render the human suburb + postcode.
      const v = str(data[field]);
      return v ? truncate(displayLocation(v), 40) : "—";
    }
    case "offerValue":
      return str(data.offerValue) ? `$${str(data.offerValue)}` : "—";
    case "needValue":
      return str(data.needValue) ? `$${str(data.needValue)}` : "—";
    case "availableDays": {
      const days = Array.isArray(data.availableDays) ? (data.availableDays as string[]) : [];
      return days.length > 0 ? days.map((d) => WEEKDAY_SHORT[d] ?? d).join(", ") : "—";
    }
    case "requiredSkills": {
      const skills = Array.isArray(data.requiredSkills) ? (data.requiredSkills as string[]) : [];
      return skills.length > 0 ? truncate(skills.join(", "), 40) : "—";
    }
    case "requiresContract":
      return data.requiresContract ? "Required" : "Not required";
    case "postedAs":
      return str(data.postedAs) === "business" ? "Business" : "Personal";
    default:
      return truncate(str(data[field]) || "—", 40);
  }
}

function buildPostReview(data: WizardData): string {
  // Built from the live step list so the /edit <number> indices always match
  // what the member sees — quick and detailed modes number differently.
  const steps = getSteps("post", data).filter((s) => s.type !== "review");
  const lines = steps.map(
    (s, i) =>
      `  │ ${String(i + 1).padStart(2)}. ${(POST_FIELD_LABELS[s.field] ?? s.field).padEnd(12)} ${formatPostField(s.field, data)}`
  );
  // Quick mode doesn't ask for an exchange category — when the call-out
  // parser inferred one, show it so nothing submits invisibly.
  if (data.needCategory && !steps.some((s) => s.field === "needCategory")) {
    const mode = getExchangeMode(str(data.needCategory) || null);
    if (mode) {
      lines.push(
        `  │  ·  ${"Exchange".padEnd(12)} ${mode.label} (inferred — /edit category to change)`
      );
    }
  }
  return (
    `🧙 Review — Ready to Post?\n\n` +
    `  ┌─────────────────────────────────────────────────────────┐\n` +
    lines.join("\n") +
    `\n  └─────────────────────────────────────────────────────────┘\n\n` +
    buildRegulatedDeclaration(data) +
    `  Post this need? /yes to confirm, /edit <number> to change, /cancel to abort.`
  );
}

// Mirrors the web post form's regulated-work declaration (same sentence, from
// regulated-work.ts): shown on the review step when the title or skills name
// regulated work, so /yes is an informed confirmation.
function buildRegulatedDeclaration(data: WizardData): string {
  const skills = Array.isArray(data.requiredSkills) ? (data.requiredSkills as string[]) : [];
  const match = detectRegulatedWork({ title: str(data.title), skills });
  if (!match) return "";
  const checks = match.requirement.credentialTypes.map(credentialTypeLabel).join(" or ");
  return (
    `  ⚠ Regulated work: this need involves work with ${match.requirement.audience}. A verified ${checks} is required to offer this service — posting without one is blocked.\n` +
    `  Declaration: ${REGULATED_DECLARATION_TICK}\n` +
    `  Typing /yes confirms this declaration.\n\n`
  );
}

function buildReviewReview(data: WizardData): string {
  const rating = Math.min(10, Math.max(0, Number(str(data.rating)) || 0));
  const stars = "★".repeat(rating) + "☆".repeat(10 - rating);
  return (
    `🧙 Review — Ready to Submit?\n\n` +
    `  Rating: ${stars} ${rating}/10\n` +
    `  Comment: ${str(data.comment) || "(no public comment)"}\n` +
    `  Private: ${str(data.privateFeedback) || "(no private feedback)"}\n\n` +
    `  Submit this review? /yes to confirm, /back to edit, /cancel to abort.`
  );
}

function buildCredentialReview(data: WizardData): string {
  return (
    `🧙 Review — Ready to Save?\n\n` +
    `  Type: ${str(data.type)}\n` +
    `  Title: ${str(data.title)}\n` +
    `  ${str(data.subType) ? `Sub-type: ${str(data.subType)}\n` : ""}` +
    `  ${str(data.description) ? `Description: ${truncate(str(data.description), 60)}\n` : ""}` +
    `  ${str(data.documentNumber) ? `Doc #: ${str(data.documentNumber)}\n` : ""}` +
    `  ${str(data.issuedBy) ? `Issued by: ${str(data.issuedBy)}\n` : ""}` +
    `  ${str(data.issuedAt) ? `Issued: ${str(data.issuedAt)}\n` : ""}` +
    `  ${str(data.expiresAt) ? `Expires: ${str(data.expiresAt)}\n` : ""}` +
    `  Public: ${data.isPublic ? "Yes" : "No"}\n\n` +
    `  Save this credential? /yes to confirm, /back to edit, /cancel to abort.`
  );
}

function buildEditNeedReview(data: WizardData): string {
  return (
    `🧙 Review — Save Changes?\n\n` +
    `  Title: ${str(data.title)}\n` +
    `  Description: ${truncate(str(data.description), 60)}\n` +
    `  Offer: ${truncate(str(data.offerDescription), 60)} (${str(data.offerType)})\n` +
    `  ${str(data.offerValue) ? `Value: $${str(data.offerValue)}\n` : ""}` +
    `  Location: ${str(data.locationName)}\n\n` +
    `  Save changes? /yes to confirm, /back to edit, /cancel to abort.`
  );
}

function truncate(text: string, max: number): string {
  if (!text || text.length <= max) return text || "";
  return text.slice(0, max - 1) + "…";
}

// ─── Edit Need Wizard Init ───────────────────────────────────

export function createEditNeedWizard(
  need: ApiNeed & {
    offerValue?: string | null;
    timeRange?: string | null;
    destinationName?: string | null;
    requiredSkills?: ({ name: string } | string)[];
    requiresContract?: boolean;
  }
): WizardState {
  const data: WizardData = {
    needId: need.id,
    title: need.title,
    description: need.description ?? "",
    needCategory: need.needCategory ?? "",
    offerType: need.offerType ?? "",
    offerDescription: need.offerDescription ?? "",
    offerValue: need.offerValue ?? "",
    locationName: need.locationName ?? "",
    destinationName: need.destinationName ?? "",
    deadline: need.deadline ? need.deadline.split("T")[0] : "",
    timeRange: need.timeRange || "",
    requiredSkills: need.requiredSkills?.map((s) => (typeof s === "string" ? s : s.name)) ?? [],
    requiresContract: need.requiresContract ?? false,
  };
  return createWizard("edit_need", data);
}

export function createReviewWizard(choices: { value: string; label: string }[]): WizardState {
  const validValues = choices.map((c) => c.value);
  const steps = REVIEW_WIZARD_STEPS.map((s) =>
    s.field === "targetId" ? { ...s, choices, validate: choiceValidator(validValues) } : s
  );
  const state: WizardState = {
    type: "review",
    step: 0,
    // Persisted (serializable) so advanceWizard can map numeric picks to UUIDs
    data: { _dealChoices: choices },
    prompt: getReviewPrompt(steps, 0, {}),
  };
  return state;
}

function getReviewPrompt(steps: WizardStep[], step: number, data: WizardData): string {
  const s = steps[step];
  if (!s) {
    const rating = Math.min(10, Math.max(0, Number(str(data.rating)) || 0));
    const stars = "★".repeat(rating) + "☆".repeat(10 - rating);
    return (
      `🧙 Review — Ready to Submit?\n\n` +
      `  Rating: ${stars} ${data.rating || "—"}/10\n` +
      `  Comment: ${data.comment || "(no public comment)"}\n` +
      `  Private: ${data.privateFeedback || "(no private feedback)"}\n\n` +
      `  Submit this review? /yes to confirm, /back to edit, /cancel to abort.`
    );
  }
  let prompt = `🧙 Review Writer (Step ${step + 1}/${steps.length})\n\n${s.prompt}`;
  if (s.optional) prompt += " (optional, press Enter to skip)";
  if (s.choices) {
    prompt += "\n" + s.choices.map((c, i) => `   ${i + 1}. ${c.label}`).join("\n");
  }
  prompt += "\n\n> ";
  return prompt;
}
