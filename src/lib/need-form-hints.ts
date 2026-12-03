import type { NeedTypeChoice } from "./categories";

/**
 * Contextual placeholder copy for the need post form. The suggestions a
 * member sees should match what they're actually posting — a giveaway asks
 * for pickup details, a community ask asks for context, a money request asks
 * for terms, and so on.
 */
export interface NeedFormHints {
  title: string;
  description: string;
  offer: string;
}

const TITLE_HINTS: Record<NeedTypeChoice, string> = {
  service: "e.g. Need a hand fixing a leaky tap",
  item: "e.g. Looking for a second-hand fridge",
  money: "e.g. Short $150 till Friday — happy to trade skills",
  nothing: "e.g. Free lemon tree — just come grab it",
};

const DESCRIPTION_HINTS: Record<NeedTypeChoice, string> = {
  service:
    "What's the job, where, and when? Anything a helper should know before they put their hand up?",
  item: "What exactly are you after — size, condition, new or second-hand? Where are you located?",
  money:
    "What do you need it for, and when can you make it right? Clear terms build trust — vague asks get skipped.",
  nothing:
    "What is it, what condition is it in, and where's pickup? The clearer the details, the faster it finds a home.",
};

const OFFER_HINTS: Record<string, string> = {
  service: "e.g. Two hours of gardening, a proper lawn mow, or a lift to the shops",
  item: "e.g. A Weber BBQ in great nick, or my old kayak",
  money: "e.g. $40 cash on completion",
};

const GIVEAWAY_OFFER_HINTS: Record<string, string> = {
  service: "e.g. A free haircut, or an hour of guitar lessons",
  item: "e.g. Free — four succulents, pickup only",
};

const DEFAULT_HINTS: NeedFormHints = {
  title: "e.g. Help move a sofa this weekend",
  description: "What happened, what needs doing, and anything a helper should know?",
  offer: "e.g. Two hours of gardening, or $40",
};

// Community asks (offering nothing in return) speak ask-flavoured copy no
// matter which need side the member picked.
const ASK_HINTS: NeedFormHints = {
  title: "e.g. Could someone help me move a couch this weekend?",
  description:
    "What do you need a hand with, and why? Genuine asks get genuine help — a little context goes a long way.",
  offer: "e.g. Nothing in return — just my thanks (and a good review)",
};

export function needFormHints(
  needType: NeedTypeChoice | null,
  offerType: string | undefined
): NeedFormHints {
  if (offerType === "nothing") return ASK_HINTS;
  if (!needType && !offerType) return DEFAULT_HINTS;
  return {
    title: needType ? TITLE_HINTS[needType] : DEFAULT_HINTS.title,
    description: needType ? DESCRIPTION_HINTS[needType] : DEFAULT_HINTS.description,
    offer:
      needType === "nothing"
        ? (offerType && GIVEAWAY_OFFER_HINTS[offerType]) || GIVEAWAY_OFFER_HINTS.item
        : (offerType && OFFER_HINTS[offerType]) || DEFAULT_HINTS.offer,
  };
}
