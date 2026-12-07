/**
 * Offers v2 — a need can carry up to three typed offer lines ("SEO work,
 * a pentest, or $20") instead of a single offer. The first line is the
 * primary offer: it drives the exchange-type cascade and is mirrored into
 * the legacy offerType/offerDescription/offerValue columns so mobile builds,
 * list filters and SERR exports keep working unchanged.
 */

export const MAX_OFFER_LINES = 3;

export interface NeedOfferLine {
  type: "service" | "item" | "money";
  description: string;
  valueLow?: number | null;
  valueHigh?: number | null;
}

export interface LegacyOffer {
  offerType: string;
  offerDescription: string;
  offerValue: number | null;
}

/** Coerce stored JSON back into typed offer lines. Never throws — anything
 *  malformed yields the legacy single-offer fallback so readers always have
 *  something sane to show. */
export function deriveNeedOffers(raw: unknown, legacy: LegacyOffer): NeedOfferLine[] {
  // An empty array is meaningful (a community ask pins "nothing") — only a
  // null/undefined column falls back to the legacy single-offer fields.
  if (Array.isArray(raw)) {
    return raw
      .filter(
        (entry): entry is Record<string, unknown> =>
          !!entry &&
          typeof entry === "object" &&
          typeof (entry as { description?: unknown }).description === "string"
      )
      .slice(0, MAX_OFFER_LINES)
      .map((entry) => {
        const type = entry.type;
        const valueLow = typeof entry.valueLow === "number" ? entry.valueLow : null;
        const valueHigh = typeof entry.valueHigh === "number" ? entry.valueHigh : null;
        return {
          type: type === "service" || type === "item" || type === "money" ? type : "service",
          description: String(entry.description),
          valueLow,
          valueHigh: valueHigh !== null && valueHigh > (valueLow ?? 0) ? valueHigh : null,
        } satisfies NeedOfferLine;
      });
  }
  return [
    {
      type:
        legacy.offerType === "service" ||
        legacy.offerType === "item" ||
        legacy.offerType === "money"
          ? legacy.offerType
          : "service",
      description: legacy.offerDescription,
      valueLow: legacy.offerValue,
      valueHigh: null,
    },
  ];
}

/** The primary (first) offer line, mirrored into the legacy columns. */
export function primaryOfferFields(lines: NeedOfferLine[] | null | undefined): {
  offerType: string;
  offerDescription: string;
  offerValue: number | null;
} | null {
  if (!lines || lines.length === 0) return null;
  const [primary] = lines;
  return {
    offerType: primary.type,
    offerDescription: primary.description,
    offerValue: primary.valueLow ?? null,
  };
}

/** Format a line's value for display: "≈$150", "$150–300", or "". */
export function formatOfferValue(line: NeedOfferLine): string {
  if (line.valueLow == null) return "";
  if (line.valueHigh != null && line.valueHigh > line.valueLow) {
    return `$${line.valueLow}–${line.valueHigh}`;
  }
  return `≈$${line.valueLow}`;
}

/** Strip dollar values from every line — giveaways and community asks carry
 *  no consideration, and stale values would pollute the SERR export. */
export function stripOfferValues(lines: NeedOfferLine[]): NeedOfferLine[] {
  return lines.map((line) => ({ ...line, valueLow: null, valueHigh: null }));
}
