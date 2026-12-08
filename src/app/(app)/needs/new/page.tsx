"use client";

import { useEffect, useRef, useState } from "react";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  Building2,
  Calendar,
  CircleDollarSign,
  Gift,
  HandHeart,
  Handshake,
  Info,
  Package,
  Phone,
  Shield,
  SlidersHorizontal,
  User,
  Wrench,
  Zap,
} from "lucide-react";
import { Controller, useFieldArray, useForm, type Resolver } from "react-hook-form";
import { type z } from "zod";

import { UrgencyField } from "@/components/needs/urgency-field";
import { ActionProgress } from "@/components/ui/action-progress";
import { Button } from "@/components/ui/button";
import { ImageGallery } from "@/components/ui/image-gallery";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LocationAutocomplete } from "@/components/ui/location-autocomplete";
import { SkillAutocomplete } from "@/components/ui/skill-autocomplete";
import { Textarea } from "@/components/ui/textarea";
import {
  AUTO_EXCHANGE_MODE,
  COMBO_MODE_BY_NEED,
  GIFT_REQUEST_OPEN_LIMIT,
  compatibleExchangeModes,
  getExchangeMode,
  type NeedTypeChoice,
} from "@/lib/categories";
import { needFormHints } from "@/lib/need-form-hints";
import { MAX_OFFER_LINES, type NeedOfferLine } from "@/lib/need-offers";
import { detectRegulatedTrade } from "@/lib/regulated-trades";
import { detectRegulatedWork } from "@/lib/regulated-work";
import { createNeedSchema } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/client";
import { URGENT_CONTACT_MIN } from "@/lib/urgency";
import { cn } from "@/lib/utils";

import { RegulatedDeclaration } from "./_components/regulated-declaration";

// offers is non-nullable in the form so useFieldArray can manage the lines;
// the schema itself still accepts null/undefined (giveaways and asks send none).
type FormData = Omit<z.input<typeof createNeedSchema>, "offers"> & {
  offers: NeedOfferLine[];
};
type PostMode = "quick" | "detailed";

export default function CreateNeedPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [supabase] = useState(() => createClient());
  const [mode, setMode] = useState<PostMode>("quick");
  const [profile, setProfile] = useState<{
    mobileVerified: boolean;
    mobile: string | null;
    businessPostingEligible?: boolean;
    businessPostingName?: string | null;
    businessPostingReason?: string | null;
  } | null>(null);

  const {
    register,
    handleSubmit,
    control,
    watch,
    setValue,
    getValues,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(createNeedSchema, undefined, { raw: true }) as Resolver<FormData>,
    defaultValues: {
      offerType: "service",
      isLocal: true,
      urgency: 0,
      allowUrgentContact: false,
      requiredSkills: [],
      images: [],
      offerImages: [],
      availableDays: [],
      requiresContract: false,
      postedAs: "personal",
      offers: [],
      offerSelection: "pick_one",
    },
  });

  // Offers v2: the selected offer chips each own one line here, in selection
  // order — the first line is the primary offer mirrored into the legacy
  // offerType/offerDescription/offerValue columns on submit.
  const {
    fields: offerFields,
    append: appendOffer,
    remove: removeOffer,
    replace: replaceOffers,
  } = useFieldArray({ control, name: "offers" });
  const atOfferMax = offerFields.length >= MAX_OFFER_LINES;
  // 2+ offer lines = a "Combination" exchange — the combo tag appears and
  // auto-selects for the current need side.
  const multiOffer = offerFields.length > 1;

  function toggleOfferType(type: NeedOfferLine["type"]) {
    const index = offerFields.findIndex((field) => field.type === type);
    if (index >= 0) {
      const [removed] = offerFields.slice(index, index + 1);
      removeOffer(index);
      if (offerFields.length === 1) {
        // Last line removed — hand the text back to the single legacy input.
        setValue("offerDescription", removed?.description ?? "");
        setValue("offerValue", removed?.valueLow ?? Number.NaN);
      }
      return;
    }
    if (atOfferMax) return;
    appendOffer({
      type,
      description: offerFields.length === 0 ? (getValues("offerDescription") ?? "") : "",
      valueLow: undefined,
      valueHigh: undefined,
    });
  }

  const offerType = watch("offerType");
  const exchangeMode = watch("needCategory");
  const urgency = watch("urgency") ?? 0;
  const postedAs = watch("postedAs") ?? "personal";
  const watchedTitle = watch("title") ?? "";
  const watchedSkills = watch("requiredSkills") ?? [];
  const regulatedTrade = detectRegulatedTrade({ title: watchedTitle, skills: watchedSkills });
  const regulatedWork = detectRegulatedWork({ title: watchedTitle, skills: watchedSkills });
  const mobileGate = profile ? !profile.mobileVerified : false;

  // Informed-consent tick for regulated work — resets whenever the detected
  // profession changes so a stale declaration never carries over.
  const [regulatedDeclared, setRegulatedDeclared] = useState(false);
  useEffect(() => {
    setRegulatedDeclared(false);
  }, [regulatedWork?.profession]);
  const regulatedGate = !!regulatedWork && !regulatedDeclared;

  // What the poster is asking FOR — pairs with offerType to cascade the
  // exchange-type list. UI-level only; the chosen exchange mode is what saves.
  const [needType, setNeedType] = useState<NeedTypeChoice | null>(null);
  const isGiveaway = needType === "nothing";
  const isCommunityAsk = offerType === "nothing";
  // Required skills describe what it takes to fulfil the NEED — only a
  // service (or an ask for help) carries a skill requirement. Goods and
  // money needs have none, so offering the field there is pure confusion.
  const showRequiredSkills = needType === "service" || isCommunityAsk;
  const hints = needFormHints(needType, offerType);
  const lastAutoModeRef = useRef<string | null>(null);

  // Skills picked while the need side was a service would linger invisibly
  // after switching to goods or money — clear them when they no longer apply.
  useEffect(() => {
    if (!showRequiredSkills) setValue("requiredSkills", []);
  }, [showRequiredSkills, setValue]);

  // A money ask is an exact amount — a range would contradict the
  // "amount you post is the amount you stick to" rule.
  useEffect(() => {
    if (needType === "money") setValue("needValueHigh", undefined);
  }, [needType, setValue]);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem("antidosis-need-draft");
      if (saved) {
        const draft = JSON.parse(saved);
        reset(draft.values);
        if (draft.mode === "detailed") setMode("detailed");
        if (
          draft.needType === "service" ||
          draft.needType === "item" ||
          draft.needType === "money" ||
          draft.needType === "nothing"
        ) {
          setNeedType(draft.needType);
        }
      }
    } catch {
      sessionStorage.removeItem("antidosis-need-draft");
    }
  }, [reset]);

  // Deep-link prefill (e.g. the home-page quick composer). Runs after the
  // draft restore so an explicit link wins over a stale draft; the params
  // survive the login redirect via ?next=, so logged-out visitors land here
  // with their words intact.
  useEffect(() => {
    const title = searchParams.get("title");
    const offer = searchParams.get("offerType");
    if (title) setValue("title", title.slice(0, 120), { shouldDirty: true });
    if (offer === "service" || offer === "item" || offer === "money") {
      const lines = getValues("offers") ?? [];
      if (lines.some((line) => line.type === offer)) return;
      if (lines.length > 0) {
        setValue("offers.0.type", offer, { shouldDirty: true });
      } else {
        appendOffer({ type: offer, description: "", valueLow: undefined, valueHigh: undefined });
      }
    }
  }, [searchParams, setValue, getValues, appendOffer]);

  useEffect(() => {
    fetch("/api/v1/profiles/me")
      .then((response) => (response.ok ? response.json() : null))
      .then(setProfile)
      .catch(() => {});
  }, []);

  // Clear the exchange type when either chip selection makes it incompatible.
  useEffect(() => {
    if (
      exchangeMode &&
      !compatibleExchangeModes(offerType, needType, { multiOffer }).some(
        (mode) => mode.value === exchangeMode
      )
    ) {
      setValue("needCategory", undefined);
    }
  }, [offerType, needType, multiOffer, exchangeMode, setValue]);

  // Unambiguous pairs name themselves — pick the tag for the member unless
  // they've chosen one by hand. Multi-offer posts name themselves "Combo".
  useEffect(() => {
    if (!needType) return;
    const auto =
      offerFields.length > 1
        ? COMBO_MODE_BY_NEED[needType]
        : AUTO_EXCHANGE_MODE[`${offerType}+${needType}`];
    if (!auto) return;
    const userHasOwnPick = exchangeMode && exchangeMode !== lastAutoModeRef.current;
    if (userHasOwnPick) return;
    lastAutoModeRef.current = auto;
    if (exchangeMode !== auto) setValue("needCategory", auto);
  }, [offerType, needType, offerFields.length, exchangeMode, setValue]);

  useEffect(() => {
    if (exchangeMode !== "rideshare") setValue("destinationName", undefined);
  }, [exchangeMode, setValue]);

  useEffect(() => {
    if (urgency < URGENT_CONTACT_MIN) setValue("allowUrgentContact", false);
  }, [urgency, setValue]);

  // The primary (first) offer line drives the exchange-type cascade — keep
  // the legacy offerType column mirrored to it while lines exist. With no
  // lines the legacy chip selection is the truth (as before multi-offer).
  useEffect(() => {
    if (isGiveaway || isCommunityAsk) return;
    const primary = offerFields[0];
    if (primary && primary.type !== offerType) setValue("offerType", primary.type);
  }, [offerType, offerFields, isGiveaway, isCommunityAsk, setValue]);

  function saveDraft() {
    sessionStorage.setItem(
      "antidosis-need-draft",
      JSON.stringify({ mode, needType, values: getValues() })
    );
  }

  async function onSubmit(data: FormData) {
    if (regulatedWork && !regulatedDeclared) {
      setError("root", {
        message: "Please tick the regulated-work declaration before posting.",
      });
      return;
    }
    // Belt-and-braces: neither lane of generosity goes out with the
    // written-contract flow.
    if (
      isGiveaway ||
      isCommunityAsk ||
      data.offerType === "nothing" ||
      data.needCategory === "free-giveaway" ||
      data.needCategory === "gift-request"
    ) {
      data.requiresContract = false;
    }
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      router.push("/login?next=/needs/new");
      return;
    }

    try {
      const response = await fetch("/api/v1/needs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message =
          typeof json.error === "string"
            ? json.error
            : json.details?.fieldErrors
              ? Object.values(json.details.fieldErrors).flat().join(" ")
              : "Could not post your need";
        setError("root", { message });
        if (json.code === "MOBILE_NOT_VERIFIED")
          setProfile((current) =>
            current ? { ...current, mobileVerified: false, mobile: null } : current
          );
        return;
      }
      sessionStorage.removeItem("antidosis-need-draft");
      router.push(`/needs/${json.need.id}`);
      router.refresh();
    } catch {
      setError("root", { message: "Network error. Your details are still here—please try again." });
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 pb-16 md:px-8">
      <div className="py-6">
        <Link href="/needs" className="inline-flex items-center text-sm text-ash hover:text-gold">
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to needs
        </Link>
      </div>

      <header className="mb-6">
        <p className="mb-2 font-mono text-xs uppercase tracking-[0.18em] text-mercury">
          Exchange / New need
        </p>
        <h1 className="heading-display text-3xl text-gold md:text-4xl">Post a need</h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-ash">
          Start with the essentials. Add detail only when it helps someone say yes.
        </p>
      </header>

      {/* Giveaways have no detailed mode — everything they need lives in the
          giveaway section itself, so the toggle would be a dead switch. */}
      {!isGiveaway && (
        <div className="mb-6 grid grid-cols-2 gap-2 rounded-lg border border-line bg-surface/40 p-2">
          <button
            type="button"
            aria-pressed={mode === "quick"}
            onClick={() => setMode("quick")}
            className={cn(
              "flex min-h-16 items-center justify-center gap-2 rounded-md border px-3 py-2 text-left sm:justify-start sm:px-4",
              mode === "quick" ? "border-sun/40 bg-sun/[0.08]" : "border-transparent hover:bg-raise"
            )}
          >
            <Zap className={cn("h-5 w-5 shrink-0", mode === "quick" ? "text-sun" : "text-ash")} />
            <span>
              <span className="block text-sm font-medium text-gold">Quick post</span>
              <span className="hidden text-xs text-ash sm:block">Just the essentials</span>
            </span>
          </button>
          <button
            type="button"
            aria-pressed={mode === "detailed"}
            onClick={() => setMode("detailed")}
            className={cn(
              "flex min-h-16 items-center justify-center gap-2 rounded-md border px-3 py-2 text-left sm:justify-start sm:px-4",
              mode === "detailed"
                ? "border-mercury/40 bg-mercury/[0.08]"
                : "border-transparent hover:bg-raise"
            )}
          >
            <SlidersHorizontal
              className={cn("h-5 w-5 shrink-0", mode === "detailed" ? "text-mercury" : "text-ash")}
            />
            <span className="min-w-0">
              <span className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-gold">
                Detailed post
                <span className="rounded-full border border-sun/40 bg-sun/10 px-2 py-0.5 text-[11px] font-semibold text-sun">
                  More responses
                </span>
              </span>
              <span className="hidden text-xs text-ash sm:block">
                Days, timing, photos, skills and terms
              </span>
            </span>
          </button>
        </div>
      )}

      {profile?.businessPostingEligible && (
        <div className="mb-6 rounded-lg border border-line bg-surface/40 p-4">
          <p className="mb-3 font-mono text-xs uppercase tracking-[0.18em] text-mercury">
            Posting as
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              aria-pressed={postedAs === "personal"}
              onClick={() => setValue("postedAs", "personal")}
              className={cn(
                "flex min-h-14 items-center gap-3 rounded-md border px-3 py-2 text-left sm:px-4",
                postedAs === "personal"
                  ? "border-sun/40 bg-sun/[0.08]"
                  : "border-transparent hover:bg-raise"
              )}
            >
              <User
                className={cn(
                  "h-5 w-5 shrink-0",
                  postedAs === "personal" ? "text-sun" : "text-ash"
                )}
              />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-gold">You</span>
                <span className="block text-xs text-ash">Personal profile</span>
              </span>
            </button>
            <button
              type="button"
              aria-pressed={postedAs === "business"}
              onClick={() => setValue("postedAs", "business")}
              className={cn(
                "flex min-h-14 items-center gap-3 rounded-md border px-3 py-2 text-left sm:px-4",
                postedAs === "business"
                  ? "border-sun/40 bg-sun/[0.08]"
                  : "border-transparent hover:bg-raise"
              )}
            >
              <Building2
                className={cn(
                  "h-5 w-5 shrink-0",
                  postedAs === "business" ? "text-sun" : "text-ash"
                )}
              />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-gold">
                  {profile.businessPostingName ?? "Your business"}
                </span>
                <span className="block text-xs text-ash">Business listing</span>
              </span>
            </button>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-ash">
            {postedAs === "business"
              ? "Shows your business name and ABN, links to your directory listing, and reviews count toward your business rating."
              : "Posted under your personal profile. Switch to your business to build its directory reputation."}
          </p>
        </div>
      )}

      {mobileGate && (
        <div className="mb-6 rounded-lg border border-alert/30 bg-alert/[0.06] p-4">
          <div className="flex items-start gap-3">
            <Shield className="mt-0.5 h-5 w-5 shrink-0 text-alert" />
            <div>
              <p className="text-sm font-medium text-gold">Verify your mobile before posting</p>
              <p className="mt-1 text-sm leading-relaxed text-ash">
                This anti-scam step is required once.{" "}
                <Link
                  onClick={saveDraft}
                  href="/verify-mobile?next=/needs/new"
                  className="text-sun hover:underline"
                >
                  Verify now →
                </Link>
              </p>
            </div>
          </div>
        </div>
      )}

      <form
        onSubmit={(e) => {
          // Asks may leave the offer blank — fill the honest default before
          // the schema (min 3 chars) validates.
          if (isCommunityAsk && !getValues("offerDescription")?.trim()) {
            setValue(
              "offerDescription",
              "Nothing in return — asking for a hand from the community"
            );
          }
          // A giveaway has no separate offer box — its title already says
          // what's being given away, so the offer derives from it.
          if (isGiveaway && !getValues("offerDescription")?.trim()) {
            const title = getValues("title")?.trim();
            if (title) setValue("offerDescription", title);
          }
          // Regular trades with offer lines: the legacy single-offer columns
          // mirror the primary (first) line so mobile builds, list filters
          // and SERR exports keep working unchanged.
          const lines = getValues("offers") ?? [];
          if (!isGiveaway && !isCommunityAsk && lines.length > 0) {
            setValue("offerType", lines[0].type);
            setValue("offerDescription", lines[0].description);
            setValue("offerValue", lines[0].valueLow ?? Number.NaN);
          }
          handleSubmit(onSubmit)(e);
        }}
        className="space-y-5"
      >
        <input type="hidden" {...register("postedAs")} />
        <section className="vessel-need rounded-lg p-5 sm:p-6">
          <div className="mb-5">
            <h2 className="text-lg font-medium text-gold">What do you need?</h2>
            <p className="mt-1 text-sm text-ash">
              Be specific enough for the right person to respond.
            </p>
          </div>
          <div className="space-y-5">
            <div className="space-y-2">
              <Label>I&apos;m looking for</Label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(
                  [
                    { value: "service", label: "A service", icon: Wrench },
                    { value: "item", label: "Goods", icon: Package },
                    { value: "money", label: "Money", icon: CircleDollarSign },
                    { value: "nothing", label: "Nothing — giveaway", icon: Gift },
                  ] as const
                ).map(({ value, label, icon: Icon }) => (
                  <Button
                    key={value}
                    type="button"
                    variant="outline"
                    onClick={() => {
                      const next = needType === value ? null : value;
                      setNeedType(next);
                      if (next === "nothing") {
                        // Giveaways never use the written-contract flow, can't
                        // offer money in return, and run on a valid-until date
                        // instead of the urgency meter — keep the pair coherent.
                        setValue("requiresContract", false);
                        setValue("urgency", 0);
                        setValue("allowUrgentContact", false);
                        if (getValues("offerType") === "money") {
                          setValue("offerType", "item", { shouldDirty: true });
                        }
                        // A giveaway offers one free thing — the legacy
                        // single-offer path, never typed lines.
                        if (offerFields.length > 0) replaceOffers([]);
                      }
                      if (
                        next !== "service" &&
                        next !== "item" &&
                        getValues("offerType") === "nothing"
                      ) {
                        // The nothing-offer chip only exists for service/goods
                        // needs — a money need can't beg for free help, and
                        // "nothing" is the giveaway flow. Snap back to goods.
                        setValue("offerType", "item", { shouldDirty: true });
                      }
                    }}
                    aria-pressed={needType === value}
                    className={cn(
                      "h-auto flex-col gap-2 px-2 py-3",
                      needType === value && "border-sun bg-sun/5 text-gold"
                    )}
                  >
                    <Icon className="h-5 w-5" />
                    <span className="text-sm font-medium">{label}</span>
                  </Button>
                ))}
              </div>
              <p className="text-xs text-ash">
                {needType === "nothing"
                  ? "A giveaway — you're offering something for free, nothing in return."
                  : "Optional — pick both sides and the exchange type names itself below."}
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="need-title">Title</Label>
              <Input
                id="need-title"
                placeholder={hints.title}
                className="text-base"
                {...register("title")}
              />
              {errors.title && <p className="text-sm text-bad">{errors.title.message}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="need-description">Description</Label>
              <Textarea
                id="need-description"
                placeholder={hints.description}
                rows={mode === "quick" ? 4 : 6}
                className="text-base"
                {...register("description")}
              />
              {errors.description && (
                <p className="text-sm text-bad">{errors.description.message}</p>
              )}
            </div>
            {mode === "detailed" && !isGiveaway && !isCommunityAsk && (
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <div className={cn(needType !== "money" && "sm:max-w-md")}>
                    <Label htmlFor="need-value">
                      {needType === "money"
                        ? "Amount you're seeking ($) — optional"
                        : "What's your ask worth? ($) — optional"}
                    </Label>
                    <div className="mt-2 flex items-center gap-2">
                      <Input
                        id="need-value"
                        type="number"
                        min="0"
                        placeholder="0.00"
                        className="text-base"
                        {...register("needValue", { valueAsNumber: true })}
                      />
                      {needType !== "money" && (
                        <>
                          <span className="shrink-0 text-xs text-ash">to</span>
                          <Input
                            id="need-value-high"
                            type="number"
                            min="0"
                            placeholder="up to"
                            aria-label="Up to ($) — optional"
                            className="text-base"
                            {...register("needValueHigh", { valueAsNumber: true })}
                          />
                        </>
                      )}
                    </div>
                    {errors.needValue && (
                      <p className="mt-2 text-sm text-bad">{errors.needValue.message}</p>
                    )}
                    {errors.needValueHigh && (
                      <p className="mt-2 text-sm text-bad">{errors.needValueHigh.message}</p>
                    )}
                  </div>
                  <p className="text-xs text-ash">
                    {needType === "money"
                      ? "Be exact and upfront — the amount you post is the amount you stick to. Adding extras or changing your mind later erodes trust and can get a post reported."
                      : needType === "item"
                        ? "A rough dollar figure for the item — it anchors a fair swap and keeps both sides honest."
                        : "Your honest estimate of what this job is worth — it anchors a fair exchange for both sides."}
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="need-deadline" className="inline-flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-ash" /> Deadline
                  </Label>
                  <Input id="need-deadline" type="date" {...register("deadline")} />
                  <p className="text-xs text-ash">Optional — when you need this by.</p>
                </div>
              </div>
            )}
            {!isGiveaway && (
              <Controller
                name="urgency"
                control={control}
                render={({ field }) => (
                  <UrgencyField value={field.value ?? 0} onChange={field.onChange} />
                )}
              />
            )}
            {!isGiveaway && urgency >= URGENT_CONTACT_MIN && (
              <div className="rounded-lg border border-alert/30 bg-alert/[0.04] p-4">
                <div className="flex items-start gap-3">
                  <Phone className="mt-0.5 h-5 w-5 shrink-0 text-alert" />
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-medium text-gold">Optional direct phone contact</h3>
                    <p className="mt-1 text-sm leading-relaxed text-ash">
                      Let verified members reveal your verified mobile after clicking a protected
                      contact button. It never appears in the public post data.
                    </p>
                    {profile?.mobileVerified && profile.mobile ? (
                      <label className="mt-3 flex min-h-11 cursor-pointer items-start gap-3 rounded border border-line bg-surface/60 p-3">
                        <input
                          type="checkbox"
                          className="mt-1 h-4 w-4 accent-[var(--c-sun)]"
                          {...register("allowUrgentContact")}
                        />
                        <span className="text-sm text-parchment">
                          Allow calls to {profile.mobile} for this urgent need
                        </span>
                      </label>
                    ) : (
                      <p className="mt-3 text-sm text-alert">
                        Add and verify your mobile first.{" "}
                        <Link
                          onClick={saveDraft}
                          href="/verify-mobile?next=/needs/new"
                          className="underline"
                        >
                          Open mobile verification
                        </Link>
                      </p>
                    )}
                    <p className="mt-3 text-xs text-ash">
                      Antidosis is not an emergency service. Call 000 for immediate danger.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="vessel-offer rounded-lg p-5 sm:p-6">
          <div className="mb-5">
            <h2 className="text-lg font-medium text-gold">
              {isGiveaway ? "What are you giving away?" : "What can you offer?"}
            </h2>
            <p className="mt-1 text-sm text-ash">
              {isGiveaway
                ? "Goods or a service — the title and description above do the talking."
                : "A service, goods, cash, or a simple thank-you."}
            </p>
          </div>
          <div
            className={cn(
              "grid gap-2",
              isGiveaway
                ? "grid-cols-2"
                : needType === "service" || needType === "item"
                  ? "grid-cols-2 sm:grid-cols-4"
                  : "grid-cols-3"
            )}
          >
            {(isGiveaway
              ? (["service", "item"] as const)
              : needType === "service" || needType === "item"
                ? (["service", "item", "money", "nothing"] as const)
                : (["service", "item", "money"] as const)
            ).map((type) => (
              <Button
                key={type}
                type="button"
                variant="outline"
                onClick={() => {
                  if (type === "nothing") {
                    // Community asks never use the written-contract flow, and
                    // the ask lane keeps its single-offer path — any drafted
                    // offer lines are dropped.
                    setValue("offerType", "nothing", { shouldDirty: true });
                    setValue("requiresContract", false);
                    if (offerFields.length > 0) replaceOffers([]);
                    return;
                  }
                  if (isGiveaway) {
                    // Giveaways keep the legacy single-offer selection.
                    setValue("offerType", type, { shouldDirty: true });
                    return;
                  }
                  if (isCommunityAsk) {
                    // Leaving the ask lane — the clicked chip becomes the
                    // first offer line, seeded with anything already typed.
                    setValue("offerType", type, { shouldDirty: true });
                    appendOffer({
                      type,
                      description: getValues("offerDescription") ?? "",
                      valueLow: undefined,
                      valueHigh: undefined,
                    });
                    return;
                  }
                  toggleOfferType(type);
                }}
                aria-pressed={
                  offerFields.length > 0
                    ? offerFields.some((f) => f.type === type)
                    : offerType === type
                }
                className={cn(
                  "h-auto flex-col gap-2 px-2 py-3",
                  offerType === type && "border-sun bg-sun/5 text-gold"
                )}
              >
                {type === "service" && <Wrench className="h-5 w-5" />}
                {type === "item" && <Package className="h-5 w-5" />}
                {type === "money" && <CircleDollarSign className="h-5 w-5" />}
                {type === "nothing" && <HandHeart className="h-5 w-5" />}
                <span
                  className={cn(
                    "font-medium",
                    type === "nothing"
                      ? "whitespace-normal text-center text-xs leading-tight"
                      : "text-sm capitalize"
                  )}
                >
                  {type === "item"
                    ? "Goods"
                    : type === "nothing"
                      ? "Nothing — asking for a hand"
                      : type}
                </span>
              </Button>
            ))}
          </div>
          {!isGiveaway && !isCommunityAsk && (
            <p className="mt-2 text-xs font-medium leading-relaxed text-sun">
              Click one or more — every offer stays on the table in the deal: a helper can take one,
              two, or all of them. More offers means better odds of a yes (up to {MAX_OFFER_LINES}).
            </p>
          )}
          {!isGiveaway && !isCommunityAsk && atOfferMax && (
            <p className="mt-1 text-xs text-sun">
              Maximum of {MAX_OFFER_LINES} offers — remove one to swap in another.
            </p>
          )}
          {isGiveaway && (
            <div className="mt-4 rounded border border-ember/30 bg-ember/[0.06] p-3.5 text-xs leading-relaxed text-ash">
              <p className="font-medium text-parchment">Giveaways are genuinely free.</p>
              <p className="mt-1">
                In-person hand-over only — never ask for postage money, deposits or
                &ldquo;fees&rdquo;. Members can report free-plus-fees listings, and completed
                giveaways build your Giving back record rather than your star rating.
              </p>
            </div>
          )}
          {isCommunityAsk && (
            <div className="mt-4 rounded border border-ember/30 bg-ember/[0.06] p-3.5 text-xs leading-relaxed text-ash">
              <p className="font-medium text-parchment">Community asks are for genuine need.</p>
              <p className="mt-1">
                You can have up to {GIFT_REQUEST_OPEN_LIMIT} open at a time, and you can delete an
                ask whenever you like. Every ask stays live for 14 days, then expires on its own —
                but once a helper accepts, it stays up until the job is done. Helping with an ask
                builds the helper&apos;s Giving back record, never star ratings. Never send money to
                someone offering to &ldquo;help&rdquo;.
              </p>
            </div>
          )}
          {isGiveaway ? (
            <>
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="need-deadline" className="inline-flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-ash" /> Valid until
                  </Label>
                  <Input id="need-deadline" type="date" {...register("deadline")} />
                  <p className="text-xs text-ash">
                    When should this giveaway come down? Leave blank and it runs for 30 days.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="need-category">Exchange type</Label>
                  <div className="flex h-10 items-center rounded border border-ember/40 bg-ember/[0.06] px-3 text-base text-ember">
                    Free / Giveaway
                  </div>
                </div>
              </div>
              <div className="mt-5">
                <Controller
                  name="offerImages"
                  control={control}
                  render={({ field }) => (
                    <ImageGallery
                      images={field.value ?? []}
                      onChange={field.onChange}
                      folder="offers"
                      maxImages={5}
                      label="Photos of what you're giving away (optional)"
                    />
                  )}
                />
              </div>
            </>
          ) : (
            <>
              {!isCommunityAsk && offerFields.length > 0 && (
                <div className="mt-5 space-y-3">
                  {offerFields.map((field, index) => (
                    <div key={field.id} className="rounded-lg border border-line bg-inset p-4">
                      <div className="mb-3 flex items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-sun/40 bg-sun/10 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-sun">
                          {field.type === "service" && <Wrench className="h-3.5 w-3.5" />}
                          {field.type === "item" && <Package className="h-3.5 w-3.5" />}
                          {field.type === "money" && <CircleDollarSign className="h-3.5 w-3.5" />}
                          {field.type === "item" ? "Goods" : field.type}
                        </span>
                        {index === 0 && (
                          <span className="text-[11px] uppercase tracking-wide text-ash">
                            Primary
                          </span>
                        )}
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor={`offer-line-${field.id}-description`}>
                          Offer description
                        </Label>
                        <Input
                          id={`offer-line-${field.id}-description`}
                          className="text-base"
                          placeholder={needFormHints(needType, field.type).offer}
                          {...register(`offers.${index}.description`)}
                        />
                        {errors.offers?.[index]?.description && (
                          <p className="text-sm text-bad">
                            {errors.offers[index]?.description?.message}
                          </p>
                        )}
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label htmlFor={`offer-line-${field.id}-low`}>
                            {field.type === "money" ? "Amount ($)" : "Value ($) — optional"}
                          </Label>
                          <Input
                            id={`offer-line-${field.id}-low`}
                            type="number"
                            min="0"
                            placeholder="0.00"
                            className="text-base"
                            {...register(`offers.${index}.valueLow`, { valueAsNumber: true })}
                          />
                        </div>
                        {field.type === "money" && (
                          <p className="col-start-1 text-xs leading-relaxed text-ash sm:col-span-2">
                            An exact amount — the figure you post is the figure you pay.
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {multiOffer && (
                <div className="mt-4 rounded-lg border border-magenta/25 bg-magenta/[0.04] p-3.5">
                  <p className="text-xs font-medium text-gold">How do your offers work?</p>
                  <div className="mt-2 space-y-2">
                    <label className="flex cursor-pointer items-start gap-2.5">
                      <input
                        type="radio"
                        value="pick_one"
                        className="mt-0.5 h-4 w-4 accent-[var(--c-sun)]"
                        {...register("offerSelection")}
                      />
                      <span className="text-xs leading-relaxed text-parchment">
                        <strong>One per person.</strong> Each fulfiller picks a single offer — their
                        choice of the three.
                      </span>
                    </label>
                    <label className="flex cursor-pointer items-start gap-2.5">
                      <input
                        type="radio"
                        value="pick_one_or_all"
                        className="mt-0.5 h-4 w-4 accent-[var(--c-sun)]"
                        {...register("offerSelection")}
                      />
                      <span className="text-xs leading-relaxed text-parchment">
                        <strong>One, or all.</strong> A fulfiller takes either a single offer or the
                        whole bundle — their call.
                      </span>
                    </label>
                    <label className="flex cursor-pointer items-start gap-2.5">
                      <input
                        type="radio"
                        value="bundle"
                        className="mt-0.5 h-4 w-4 accent-[var(--c-sun)]"
                        {...register("offerSelection")}
                      />
                      <span className="text-xs leading-relaxed text-parchment">
                        <strong>The full bundle.</strong> Every offer listed is included in the deal
                        — the fulfiller doesn&apos;t pick, it&apos;s all theirs.
                      </span>
                    </label>
                  </div>
                </div>
              )}
              <div className="mt-5 grid gap-5 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Label htmlFor="need-category">Exchange type (optional)</Label>
                    <span className="group relative inline-flex">
                      <button
                        type="button"
                        aria-label="How exchange tags read"
                        className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-line text-[10px] font-semibold text-ash transition-colors hover:border-sun hover:text-sun"
                      >
                        i
                      </button>
                      <span className="pointer-events-none absolute bottom-full left-0 z-20 mb-2 hidden w-64 rounded border border-line bg-inset p-2.5 text-xs leading-relaxed text-ash shadow-lg group-hover:block group-focus-within:block">
                        Tags read <span className="text-gold">I have &rarr; I want</span>.{" "}
                        <span className="text-gold">Goods &rarr; Cash</span> means you&apos;re
                        offering goods to receive cash — start from what you&apos;re giving.
                      </span>
                    </span>
                  </div>
                  {isCommunityAsk ? (
                    <div className="flex h-10 items-center rounded border border-ember/40 bg-ember/[0.06] px-3 text-base text-ember">
                      Community Ask
                    </div>
                  ) : (
                    <select
                      id="need-category"
                      {...register("needCategory")}
                      className="h-10 w-full rounded border border-line bg-inset px-3 text-base text-gold outline-none focus:border-sun"
                    >
                      <option value="">Choose an exchange type</option>
                      {compatibleExchangeModes(offerType, needType, { multiOffer }).map(
                        (modeItem) => (
                          <option key={modeItem.value} value={modeItem.value}>
                            {modeItem.label}
                          </option>
                        )
                      )}
                    </select>
                  )}
                  {exchangeMode && getExchangeMode(exchangeMode)?.example && (
                    <p className="text-xs text-ash">{getExchangeMode(exchangeMode)?.example}</p>
                  )}
                  {!exchangeMode && needType && !isCommunityAsk && (
                    <p className="text-xs text-ash">
                      Narrowed to match what you need and what you offer.
                    </p>
                  )}
                </div>
                {offerFields.length === 0 && (
                  <div className="space-y-2">
                    <Label htmlFor="offer-description">
                      {isCommunityAsk ? "Anything you'd like to add (optional)" : "Offer"}
                    </Label>
                    <Input
                      id="offer-description"
                      className="text-base"
                      placeholder={hints.offer}
                      {...register("offerDescription")}
                    />
                    {errors.offerDescription && (
                      <p className="text-sm text-bad">{errors.offerDescription.message}</p>
                    )}
                  </div>
                )}
                {mode === "detailed" && !isCommunityAsk && offerFields.length === 0 && (
                  <div className="space-y-2 sm:col-span-2 sm:max-w-xs">
                    <Label htmlFor="offer-value">Value of your offer ($) — optional</Label>
                    <Input
                      id="offer-value"
                      type="number"
                      min="0"
                      placeholder="0.00"
                      className="text-base"
                      {...register("offerValue", { valueAsNumber: true })}
                    />
                    {errors.offerValue && (
                      <p className="text-sm text-bad">{errors.offerValue.message}</p>
                    )}
                    <p className="text-xs text-ash">
                      A rough dollar figure for what you&apos;re offering — it keeps the exchange
                      fair.
                    </p>
                  </div>
                )}
              </div>
            </>
          )}
        </section>

        <section className="rounded-lg border border-mercury/25 bg-mercury/[0.035] p-5 sm:p-6">
          <div className="mb-4 flex items-start gap-3">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-mercury" />
            <div>
              <h2 className="text-base font-medium text-gold">
                {exchangeMode === "rideshare" ? "Where are you travelling?" : "Where is the need?"}
              </h2>
              <p className="mt-1 text-sm text-ash">
                Posts start on the Central Coast during the pilot. Only a suburb is needed—never a
                street address.
              </p>
            </div>
          </div>
          <div className={cn("grid gap-4", exchangeMode === "rideshare" && "sm:grid-cols-2")}>
            <div className="space-y-2">
              <Label htmlFor="need-location">
                {exchangeMode === "rideshare" ? "Pickup suburb" : "Suburb"}
              </Label>
              <Controller
                name="locationName"
                control={control}
                render={({ field }) => (
                  <LocationAutocomplete
                    id="need-location"
                    value={field.value || ""}
                    onChange={field.onChange}
                    placeholder="Search suburb or postcode…"
                  />
                )}
              />
              {errors.locationName && (
                <p className="text-sm text-bad">{errors.locationName.message}</p>
              )}
            </div>
            {exchangeMode === "rideshare" && (
              <div className="space-y-2">
                <Label htmlFor="need-destination">Destination</Label>
                <Input
                  id="need-destination"
                  className="text-base"
                  placeholder="e.g. Sydney Central, NSW"
                  {...register("destinationName")}
                />
                {errors.destinationName && (
                  <p className="text-sm text-bad">{errors.destinationName.message}</p>
                )}
              </div>
            )}
          </div>
        </section>

        {mode === "detailed" && !isGiveaway && (
          <div className="space-y-5">
            <section className={cn("grid gap-5", showRequiredSkills && "lg:grid-cols-2")}>
              {showRequiredSkills && (
                <div className="vessel rounded-lg p-5 sm:p-6">
                  <h2 className="mb-5 text-base font-medium text-gold">Skills</h2>
                  <div className="space-y-2">
                    <Label>Required skills (optional)</Label>
                    <Controller
                      name="requiredSkills"
                      control={control}
                      render={({ field }) => (
                        <SkillAutocomplete
                          value={field.value ?? []}
                          onChange={field.onChange}
                          placeholder="Search skills or add your own"
                          maxSkills={8}
                        />
                      )}
                    />
                    {regulatedTrade && (
                      <p className="flex items-start gap-1.5 text-xs text-alert">
                        <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        This looks like licensed {regulatedTrade.label} work. Only members with a
                        verified {regulatedTrade.licenceLabel} can fulfil it in NSW.
                      </p>
                    )}
                  </div>
                </div>
              )}

              <div className="vessel rounded-lg p-5 sm:p-6">
                <h2 className="mb-5 text-base font-medium text-gold">Photos</h2>
                <Controller
                  name="images"
                  control={control}
                  render={({ field }) => (
                    <ImageGallery
                      images={field.value ?? []}
                      onChange={field.onChange}
                      folder="needs"
                      maxImages={5}
                      label="Photos of the need (optional)"
                    />
                  )}
                />
                {!isCommunityAsk && (
                  <div className="mt-5">
                    <Controller
                      name="offerImages"
                      control={control}
                      render={({ field }) => (
                        <ImageGallery
                          images={field.value ?? []}
                          onChange={field.onChange}
                          folder="offers"
                          maxImages={5}
                          label="Photos of your offer (optional)"
                        />
                      )}
                    />
                  </div>
                )}
              </div>
            </section>

            {!isGiveaway && !isCommunityAsk && (
              <section className="vessel rounded-lg p-5 sm:p-6">
                <h2 className="text-base font-medium text-gold">How do you want to proceed?</h2>
                <p className="mt-1 text-sm text-ash">
                  Either path still uses interest, messaging and reviews. A formal agreement adds
                  written terms and signatures.
                </p>
                <Controller
                  name="requiresContract"
                  control={control}
                  render={({ field }) => (
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => field.onChange(false)}
                        aria-pressed={!field.value}
                        className={cn(
                          "rounded-lg border p-4 text-left",
                          !field.value ? "border-ok/45 bg-ok/[0.055]" : "border-line bg-inset"
                        )}
                      >
                        <Handshake className="mb-2 h-5 w-5 text-ok" />
                        <span className="block text-sm font-medium text-gold">
                          Free-form exchange
                        </span>
                        <span className="mt-1 block text-sm leading-relaxed text-ash">
                          Agree the details in messages, then complete and review.
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => field.onChange(true)}
                        aria-pressed={!!field.value}
                        className={cn(
                          "rounded-lg border p-4 text-left",
                          field.value ? "border-sun/45 bg-sun/[0.055]" : "border-line bg-inset"
                        )}
                      >
                        <Shield className="mb-2 h-5 w-5 text-sun" />
                        <span className="block text-sm font-medium text-gold">
                          Written agreement
                        </span>
                        <span className="mt-1 block text-sm leading-relaxed text-ash">
                          Negotiate written terms and sign before starting.
                        </span>
                      </button>
                    </div>
                  )}
                />
              </section>
            )}
          </div>
        )}

        {mode === "quick" && !isGiveaway && (
          <button
            type="button"
            onClick={() => setMode("detailed")}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-linehi px-4 py-3 text-sm text-ash hover:border-mercury/40 hover:text-gold"
          >
            <SlidersHorizontal className="h-4 w-4" />{" "}
            {isCommunityAsk
              ? "Add photos or skills"
              : "Add days, timing, photos, skills or written terms"}
          </button>
        )}

        {regulatedWork && (
          <RegulatedDeclaration
            work={regulatedWork}
            declared={regulatedDeclared}
            onDeclaredChange={setRegulatedDeclared}
          />
        )}

        {errors.root && (
          <p className="rounded border border-bad/30 bg-bad/5 p-3 text-sm text-bad" role="alert">
            {errors.root.message}
          </p>
        )}

        <ActionProgress
          active={isSubmitting}
          stages={["Checking your details", "Publishing your need", "Alerting nearby members"]}
          className="mb-3"
        />

        <div className="sticky bottom-3 z-20 flex gap-3 rounded-lg border border-line bg-surface/95 p-3 shadow-lg backdrop-blur">
          <Button
            type="submit"
            size="lg"
            disabled={isSubmitting || mobileGate || regulatedGate}
            className="flex-1"
          >
            {isSubmitting ? "Posting…" : "Post need"}
          </Button>
          <Button type="button" variant="secondary" size="lg" asChild>
            <Link href="/needs">Cancel</Link>
          </Button>
        </div>
      </form>
    </div>
  );
}
