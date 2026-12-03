/**
 * Wizard submission helpers — pure functions extracted from terminal-client
 * so the request bodies and error formatting can be unit-tested.
 */

import type { WizardData, WizardValue } from "./terminal-session";
import { deriveGiveawayOfferDescription } from "./terminal-wizard";

/** Coerce a wizard value to its string form. */
export function str(value: WizardValue | undefined): string {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return "";
}

/**
 * Build the create/update need request body from wizard data.
 *
 * The edit wizard never collects images, offerImages, needValue,
 * availableDays, postedAs or postMode — including them in a PATCH would wipe
 * photos, reset value signals and flip a business post back to personal, so
 * they only ship when the wizard actually collected them (i.e. on create).
 */
export function buildNeedSubmitBody(
  type: "post" | "edit_need",
  data: WizardData
): Record<string, unknown> {
  // A giveaway never asks "what are you offering" — the offer line derives
  // from the title so the body always satisfies the schema's minimum.
  const offerDescription =
    str(data.offerDescription).trim() || str(data.needCategory) !== "free-giveaway"
      ? data.offerDescription
      : deriveGiveawayOfferDescription(data);
  const body: Record<string, unknown> = {
    title: data.title,
    description: data.description,
    needCategory: data.needCategory || null,
    offerType: data.offerType,
    offerDescription,
    offerValue: data.offerValue ? Number(data.offerValue) : undefined,
    locationName: data.locationName,
    deadline: data.deadline || undefined,
    timeRange: data.timeRange || undefined,
    requiredSkills: data.requiredSkills || [],
    requiresContract: !!data.requiresContract,
  };
  // Optional value/availability signals — only when the wizard collected them.
  if (data.needValue) body.needValue = Number(data.needValue);
  if (Array.isArray(data.availableDays) && data.availableDays.length > 0) {
    body.availableDays = data.availableDays;
  }
  // Rideshare calls carry a destination (required by the schema for that category).
  if (typeof data.destinationName === "string" && data.destinationName.trim()) {
    body.destinationName = data.destinationName;
  }
  if (type === "post") {
    body.images = Array.isArray(data.images) ? data.images : [];
    body.offerImages = Array.isArray(data.offerImages) ? data.offerImages : [];
    body.postedAs = data.postedAs === "business" ? "business" : "personal";
  }
  return body;
}

/**
 * Render an API error payload for the net. Zod rejections arrive as
 * `{ error: "Invalid request", details: { formErrors, fieldErrors } }` —
 * surface the field messages, not just the generic headline.
 */
export function formatApiError(result: unknown, fallback: string): string {
  if (!result || typeof result !== "object") return fallback;
  const r = result as { error?: unknown; details?: unknown };
  const base = typeof r.error === "string" && r.error ? r.error : fallback;
  const details = r.details;
  if (!details || typeof details !== "object") return base;
  const d = details as { formErrors?: unknown; fieldErrors?: unknown };
  const parts: string[] = [];
  if (Array.isArray(d.formErrors)) {
    parts.push(...d.formErrors.filter((m): m is string => typeof m === "string"));
  }
  if (d.fieldErrors && typeof d.fieldErrors === "object") {
    for (const [field, msgs] of Object.entries(d.fieldErrors as Record<string, unknown>)) {
      if (!Array.isArray(msgs)) continue;
      for (const m of msgs) {
        if (typeof m === "string") parts.push(`${field}: ${m}`);
      }
    }
  }
  return parts.length > 0 ? `${base} — ${parts.join("; ")}` : base;
}
