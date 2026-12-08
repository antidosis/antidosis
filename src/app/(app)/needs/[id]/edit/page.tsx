"use client";

import { useEffect, useRef, useState } from "react";

import Link from "next/link";
import { useRouter, useParams } from "next/navigation";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  Wrench,
  Package,
  CircleDollarSign,
  Gift,
  HandHeart,
  Camera,
  ImageIcon,
  Loader2,
  Calendar,
  Clock,
  Info,
  Handshake,
  Shield,
} from "lucide-react";
import { useForm, Controller, useFieldArray, type Resolver } from "react-hook-form";
import type { z } from "zod";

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
  deriveNeedType,
  type NeedTypeChoice,
} from "@/lib/categories";
import { needFormHints } from "@/lib/need-form-hints";
import { deriveNeedOffers, MAX_OFFER_LINES, type NeedOfferLine } from "@/lib/need-offers";
import { detectRegulatedTrade } from "@/lib/regulated-trades";
import { updateNeedSchema } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/client";
import { URGENT_CONTACT_MIN } from "@/lib/urgency";

type FormData = Omit<z.input<typeof updateNeedSchema>, "offers"> & {
  offers: NeedOfferLine[];
};

export default function EditNeedPage() {
  const router = useRouter();
  const params = useParams();
  const needId = params.id as string;
  const supabase = createClient();

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [verifiedMobile, setVerifiedMobile] = useState<string | null>(null);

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
    // raw: availableDays transforms to a JSON string in the schema output —
    // the form keeps the input shape and the API re-validates server-side.
    resolver: zodResolver(updateNeedSchema, undefined, { raw: true }) as Resolver<FormData>,
    defaultValues: {
      offerType: "service",
      requiredSkills: [],
      images: [],
      offerImages: [],
      urgency: 0,
      allowUrgentContact: false,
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
  const watchedTitle = watch("title") ?? "";
  const watchedSkills = watch("requiredSkills") ?? [];
  const regulatedTrade = detectRegulatedTrade({ title: watchedTitle, skills: watchedSkills });

  // What the poster is asking FOR — pairs with offerType to cascade the
  // exchange-type pills. Pre-filled from the need's existing exchange mode.
  const [needType, setNeedType] = useState<NeedTypeChoice | null>(null);
  const isCommunityAsk = offerType === "nothing";
  // Required skills describe what it takes to fulfil the NEED — only a
  // service (or an ask for help) carries a skill requirement. Shown for an
  // unpicked need side so existing service-needs keep their skills on edit.
  const showRequiredSkills = isCommunityAsk || (needType !== "item" && needType !== "money");
  const hints = needFormHints(needType, offerType);
  const lastAutoModeRef = useRef<string | null>(null);

  // Clear exchange mode if either chip selection makes it incompatible
  useEffect(() => {
    if (
      exchangeMode &&
      !compatibleExchangeModes(offerType || "service", needType, { multiOffer }).some(
        (mode) => mode.value === exchangeMode
      )
    ) {
      setValue("needCategory", undefined);
    }
  }, [offerType, needType, multiOffer, exchangeMode, setValue]);

  // Unambiguous pairs name themselves — pick the tag unless the member
  // already chose one by hand. Multi-offer posts name themselves "Combo".
  useEffect(() => {
    if (!needType) return;
    const auto =
      offerFields.length > 1
        ? COMBO_MODE_BY_NEED[needType]
        : AUTO_EXCHANGE_MODE[`${offerType || "service"}+${needType}`];
    if (!auto) return;
    const userHasOwnPick = exchangeMode && exchangeMode !== lastAutoModeRef.current;
    if (userHasOwnPick) return;
    lastAutoModeRef.current = auto;
    if (exchangeMode !== auto) setValue("needCategory", auto);
  }, [offerType, needType, offerFields.length, exchangeMode, setValue]);

  useEffect(() => {
    if (exchangeMode !== "rideshare") setValue("destinationName", undefined);
    if (urgency < URGENT_CONTACT_MIN) setValue("allowUrgentContact", false);
  }, [exchangeMode, urgency, setValue]);

  // The primary (first) offer line drives the exchange-type cascade — keep
  // the legacy offerType column mirrored to it while lines exist. With no
  // lines the legacy chip selection is the truth (as before multi-offer).
  useEffect(() => {
    if (needType === "nothing" || isCommunityAsk) return;
    const primary = offerFields[0];
    if (primary && primary.type !== offerType) setValue("offerType", primary.type);
  }, [offerType, offerFields, needType, isCommunityAsk, setValue]);

  // Fetch need data
  useEffect(() => {
    async function fetchNeed() {
      try {
        const res = await fetch(`/api/v1/needs/${needId}`);
        if (!res.ok) {
          setNotFound(true);
          setLoading(false);
          return;
        }
        const data = await res.json();
        const need = data.need;
        if (!need) {
          setNotFound(true);
          setLoading(false);
          return;
        }

        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) {
          router.push("/login");
          return;
        }
        const profileRes = await fetch("/api/v1/profiles/me");
        const profile = profileRes.ok ? await profileRes.json() : null;
        if (profile?.mobileVerified && profile.mobile) setVerifiedMobile(profile.mobile);
        if (need.poster.id !== profile?.id) {
          router.push(`/needs/${needId}`);
          return;
        }
        if (need.status !== "open" && need.status !== "archived") {
          router.push(`/needs/${needId}`);
          return;
        }

        // Generosity lanes keep their single-offer path — regular trades
        // pre-fill up to MAX_OFFER_LINES typed lines from the stored need
        // (falling back to the legacy single-offer columns).
        const restoredNeedType =
          need.needCategory === "gift-request" ? "service" : deriveNeedType(need.needCategory);
        const restoredIsGiveaway = restoredNeedType === "nothing";
        const restoredIsAsk = !restoredIsGiveaway && need.offerType === "nothing";
        const restoredOffers =
          !restoredIsGiveaway && !restoredIsAsk
            ? deriveNeedOffers(need.offers ?? null, {
                offerType: need.offerType,
                offerDescription: need.offerDescription,
                offerValue: need.offerValue,
              })
            : [];

        reset({
          title: need.title || undefined,
          description: need.description || undefined,
          offerType: need.offerType || "service",
          offerDescription: need.offerDescription || undefined,
          needCategory: need.needCategory || undefined,
          offerValue: need.offerValue || undefined,
          offers: restoredOffers,
          offerSelection: need.offerSelection ?? "pick_one",
          locationName: need.locationName || undefined,
          destinationName: need.destinationName || undefined,
          urgency: need.urgency ?? 0,
          allowUrgentContact: need.allowUrgentContact ?? false,
          requiredSkills: need.requiredSkills?.map((s: { name: string }) => s.name) || [],
          images: need.images || [],
          offerImages: need.offerImages || [],
          deadline: need.deadline ? need.deadline.split("T")[0] : undefined,
          timeRange: need.timeRange || undefined,
          requiresContract: need.requiresContract ?? false,
          status: need.status || undefined,
        });
        setNeedType(restoredNeedType);
      } catch (err) {
        console.error(err);
        setError("root", { message: "failed to load need" });
      }
      setLoading(false);
    }
    fetchNeed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needId]);

  async function onSubmit(data: FormData) {
    // Belt-and-braces: neither lane of generosity goes out with the
    // written-contract flow.
    if (
      needType === "nothing" ||
      data.offerType === "nothing" ||
      data.needCategory === "free-giveaway" ||
      data.needCategory === "gift-request"
    ) {
      data.requiresContract = false;
    }
    // Giveaways and asks keep their single-offer path — never send typed
    // offer lines for them (the lanes were pre-filled with none).
    if (needType === "nothing" || isCommunityAsk) {
      delete (data as Partial<FormData>).offers;
      delete (data as Partial<FormData>).offerSelection;
    }
    const res = await fetch(`/api/v1/needs/${needId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });

    const json = await res.json();
    if (!res.ok) {
      const msg =
        typeof json.error === "string" ? json.error : json.error?.[0]?.message || "failed";
      setError("root", { message: "error: " + msg });
      return;
    }

    router.push(`/needs/${needId}`);
    router.refresh();
  }

  const rootError = errors.root?.message;

  if (loading)
    return (
      <div className="max-w-2xl mx-auto px-4 md:px-8 py-24 text-center">
        <Loader2 className="h-6 w-6 animate-spin mx-auto mb-4 text-ash" />
        <p className="text-sm text-ash">Loading...</p>
      </div>
    );

  if (notFound)
    return (
      <div className="max-w-2xl mx-auto px-4 md:px-8 py-24 text-center">
        <p className="text-sm text-bad">Need not found</p>
      </div>
    );

  return (
    <div className="max-w-2xl lg:max-w-6xl mx-auto px-4 md:px-8">
      <div className="py-6">
        <Link
          href={`/needs/${needId}`}
          className="inline-flex items-center text-sm text-ash hover:text-gold transition-colors"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />$ cd ~/needs/{needId.slice(0, 8)}
        </Link>
      </div>

      <h1 className="heading-display text-2xl text-gold">Edit Need</h1>
      <p className="text-xs text-ash mt-3">$ nano edit_need.conf</p>
      <p className="text-sm text-parchment mb-8">update your need details</p>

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
          // Giveaways have no offer editor — the offer always mirrors the
          // title (that's what says what's being given away).
          if (needType === "nothing") {
            const title = getValues("title")?.trim();
            if (title) setValue("offerDescription", title);
          }
          // Regular trades with offer lines: the legacy single-offer columns
          // mirror the primary (first) line so mobile builds and list
          // filters keep working unchanged.
          const lines = getValues("offers") ?? [];
          if (needType !== "nothing" && !isCommunityAsk && lines.length > 0) {
            setValue("offerType", lines[0].type);
            setValue("offerDescription", lines[0].description);
            setValue("offerValue", lines[0].valueLow ?? Number.NaN);
          }
          handleSubmit(onSubmit)(e);
        }}
        className="space-y-8"
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <section className="vessel-need p-5">
            <p className="text-xs text-aero uppercase tracking-wide font-medium mb-1">
              [what you need]
            </p>
            <p className="text-xs text-ash mb-5">what are you seeking from the community?</p>
            <div className="space-y-5">
              <div className="space-y-2">
                <Label>i&apos;m looking for</Label>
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
                          // Giveaways never use the written-contract flow, and
                          // can't offer money in return.
                          setValue("requiresContract", false);
                          if (offerType === "money") {
                            setValue("offerType", "item");
                          }
                          // A giveaway offers one free thing — the legacy
                          // single-offer path, never typed lines.
                          if (offerFields.length > 0) replaceOffers([]);
                        }
                        if (next !== "service" && next !== "item" && offerType === "nothing") {
                          // The nothing-offer chip only exists for
                          // service/goods needs — snap back to goods so the
                          // pair stays valid.
                          setValue("offerType", "item");
                        }
                      }}
                      aria-pressed={needType === value}
                      className={`flex flex-col items-center gap-2 h-auto py-3 px-2 ${
                        needType === value
                          ? "border-sun bg-sun/5 text-gold hover:bg-sun/10 hover:text-gold"
                          : "border-line bg-inset text-ash hover:text-gold hover:bg-raise hover:border-linehi"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                      <span className="text-sm font-medium">{label}</span>
                    </Button>
                  ))}
                </div>
                <p className="text-[11px] text-ash">
                  {needType === "nothing"
                    ? "a giveaway — you're offering something for free, nothing in return"
                    : "optional — pick both sides and the exchange type narrows itself below"}
                </p>
              </div>
              <div className="space-y-2">
                <Label>Title</Label>
                <Input placeholder={hints.title} {...register("title")} />
                {errors.title && <p className="text-xs text-bad">{errors.title.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>Description</Label>
                <Textarea placeholder={hints.description} rows={5} {...register("description")} />
                {errors.description && (
                  <p className="text-xs text-bad">{errors.description.message}</p>
                )}
              </div>
              {needType !== "nothing" && (
                <Controller
                  name="urgency"
                  control={control}
                  render={({ field }) => (
                    <UrgencyField
                      id="edit-need-urgency"
                      value={field.value ?? 0}
                      onChange={field.onChange}
                    />
                  )}
                />
              )}
              {needType !== "nothing" && urgency >= URGENT_CONTACT_MIN && verifiedMobile && (
                <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded border border-alert/30 bg-alert/5 p-3">
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 accent-[var(--c-sun)]"
                    {...register("allowUrgentContact")}
                  />
                  <span className="text-sm text-parchment">
                    Allow verified members to reveal and call {verifiedMobile}. The number is not
                    included in public post data.
                  </span>
                </label>
              )}
              {needType === "nothing" ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 mb-1">
                    <Calendar className="h-4 w-4 text-ash" />
                    <Label>Valid until (Optional)</Label>
                  </div>
                  <Input type="date" {...register("deadline")} />
                  <p className="text-[11px] text-ash">
                    when should this giveaway come down? leave blank and it runs for 30 days
                  </p>
                </div>
              ) : isCommunityAsk ? (
                <>
                  <div className="space-y-2">
                    <Label>
                      Required Skills <span className="text-ash font-normal">(optional)</span>
                    </Label>{" "}
                    <Controller
                      name="requiredSkills"
                      control={control}
                      render={({ field }) => (
                        <SkillAutocomplete
                          value={field.value ?? []}
                          onChange={field.onChange}
                          placeholder="Search skills… e.g. electrical, tutoring"
                          maxSkills={8}
                        />
                      )}
                    />
                    {regulatedTrade && (
                      <p className="text-xs text-alert flex items-center gap-1.5">
                        <Shield className="h-3.5 w-3.5 flex-shrink-0" />
                        This looks like licensed {regulatedTrade.label} work — only members with a
                        verified {regulatedTrade.licenceLabel} will be able to fulfil it (NSW).
                      </p>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 mb-1">
                        <Calendar className="h-4 w-4 text-ash" />
                        <Label>Deadline (Optional)</Label>
                      </div>
                      <Input type="date" {...register("deadline")} />
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 mb-1">
                        <Clock className="h-4 w-4 text-ash" />
                        <Label>Time Estimate (Optional)</Label>
                      </div>
                      <Input placeholder="e.g. 2-4 hours" {...register("timeRange")} />
                    </div>
                  </div>
                  {showRequiredSkills && (
                    <div className="space-y-2">
                      <Label>
                        Required Skills <span className="text-ash font-normal">(optional)</span>
                      </Label>
                      <Controller
                        name="requiredSkills"
                        control={control}
                        render={({ field }) => (
                          <SkillAutocomplete
                            value={field.value ?? []}
                            onChange={field.onChange}
                            placeholder="Search skills… e.g. electrical, tutoring"
                            maxSkills={8}
                          />
                        )}
                      />
                      {regulatedTrade && (
                        <p className="text-xs text-alert flex items-center gap-1.5">
                          <Shield className="h-3.5 w-3.5 flex-shrink-0" />
                          This looks like licensed {regulatedTrade.label} work — only members with a
                          verified {regulatedTrade.licenceLabel} will be able to fulfil it (NSW).
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}
              {needType !== "nothing" && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 mb-2">
                    <Camera className="h-4 w-4 text-ash" />
                    <Label>Need Images (Optional)</Label>
                  </div>
                  <Controller
                    name="images"
                    control={control}
                    render={({ field }) => (
                      <ImageGallery
                        images={field.value ?? []}
                        onChange={field.onChange}
                        folder="needs"
                        maxImages={5}
                        label="attach photos of what you need"
                      />
                    )}
                  />
                </div>
              )}
            </div>
          </section>

          <section className="vessel-offer p-5">
            <p className="text-xs text-sun uppercase tracking-wide font-medium mb-1">
              [what you are offering]
            </p>
            <p className="text-xs text-ash mb-5">
              this determines which exchange categories are available below
            </p>
            <div className="space-y-5">
              <div
                className={`grid gap-2 ${
                  needType === "nothing"
                    ? "grid-cols-2"
                    : needType === "service" || needType === "item"
                      ? "grid-cols-2 sm:grid-cols-4"
                      : "grid-cols-3"
                }`}
              >
                {(needType === "nothing"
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
                        // Community asks never use the written-contract flow,
                        // and the ask lane keeps its single-offer path — any
                        // drafted offer lines are dropped.
                        setValue("offerType", "nothing");
                        setValue("requiresContract", false);
                        if (offerFields.length > 0) replaceOffers([]);
                        return;
                      }
                      if (needType === "nothing") {
                        // Giveaways keep the legacy single-offer selection.
                        setValue("offerType", type);
                        return;
                      }
                      if (isCommunityAsk) {
                        // Leaving the ask lane — the clicked chip becomes the
                        // first offer line, seeded with anything already typed.
                        setValue("offerType", type);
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
                    className={`flex flex-col items-center gap-2 h-auto py-4 px-2 ${
                      offerType === type
                        ? "border-sun bg-sun/5 text-gold hover:bg-sun/10 hover:text-gold"
                        : "border-line bg-inset text-ash hover:text-gold hover:bg-raise hover:border-linehi"
                    }`}
                  >
                    {type === "service" && <Wrench className="h-5 w-5" />}
                    {type === "item" && <Package className="h-5 w-5" />}
                    {type === "money" && <CircleDollarSign className="h-5 w-5" />}
                    {type === "nothing" && <HandHeart className="h-5 w-5" />}
                    <span
                      className={`font-medium ${
                        type === "nothing"
                          ? "whitespace-normal text-center text-xs leading-tight"
                          : "text-sm capitalize"
                      }`}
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
              {needType === "nothing" && (
                <div className="rounded border border-ember/30 bg-ember/[0.06] p-3.5 text-xs leading-relaxed text-ash">
                  <p className="font-medium text-parchment">Giveaways are genuinely free.</p>
                  <p className="mt-1">
                    In-person hand-over only — never ask for postage money, deposits or
                    &ldquo;fees&rdquo;. Members can report free-plus-fees listings, and completed
                    giveaways build your Giving back record rather than your star rating.
                  </p>
                </div>
              )}
              {isCommunityAsk && (
                <div className="rounded border border-ember/30 bg-ember/[0.06] p-3.5 text-xs leading-relaxed text-ash">
                  <p className="font-medium text-parchment">Community asks are for genuine need.</p>
                  <p className="mt-1">
                    You can have up to {GIFT_REQUEST_OPEN_LIMIT} open at a time, and you can delete
                    an ask whenever you like. Every ask stays live for 14 days, then expires on its
                    own — but once a helper accepts, it stays up until the job is done. Helping with
                    an ask builds the helper&apos;s Giving back record, never star ratings. Never
                    send money to someone offering to &ldquo;help&rdquo;.
                  </p>
                </div>
              )}
              {needType !== "nothing" && !isCommunityAsk && (
                <p className="text-[11px] font-medium leading-relaxed text-sun">
                  click one or more — every offer stays on the table in the deal: a helper can take
                  one, two, or all of them. More offers means better odds of a yes (up to{" "}
                  {MAX_OFFER_LINES})
                </p>
              )}
              {needType !== "nothing" && !isCommunityAsk && atOfferMax && (
                <p className="text-[11px] text-sun">
                  maximum of {MAX_OFFER_LINES} offers — remove one to swap in another
                </p>
              )}
              {needType !== "nothing" && !isCommunityAsk && offerFields.length > 0 && (
                <div className="space-y-3">
                  {offerFields.map((field, index) => (
                    <div key={field.id} className="rounded border border-line bg-inset p-4">
                      <div className="flex items-center gap-2 mb-3">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-sun/40 bg-sun/10 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-sun">
                          {field.type === "service" && <Wrench className="h-3.5 w-3.5" />}
                          {field.type === "item" && <Package className="h-3.5 w-3.5" />}
                          {field.type === "money" && <CircleDollarSign className="h-3.5 w-3.5" />}
                          {field.type === "item" ? "goods" : field.type}
                        </span>
                        {index === 0 && (
                          <span className="text-[11px] uppercase tracking-wide text-ash">
                            primary
                          </span>
                        )}
                      </div>
                      <div className="space-y-2">
                        <Label>offer description</Label>
                        <Textarea
                          rows={2}
                          placeholder={needFormHints(needType, field.type).offer}
                          {...register(`offers.${index}.description`)}
                        />
                        {errors.offers?.[index]?.description && (
                          <p className="text-xs text-bad">
                            {errors.offers[index]?.description?.message}
                          </p>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-3 mt-3">
                        <div className="space-y-1.5">
                          <Label>
                            {field.type === "money" ? "amount ($)" : "value ($) — optional"}
                          </Label>
                          <Input
                            type="number"
                            min="0"
                            placeholder="0.00"
                            {...register(`offers.${index}.valueLow`, { valueAsNumber: true })}
                          />
                        </div>
                        {field.type === "money" && (
                          <p className="col-start-1 text-[11px] leading-relaxed text-ash sm:col-span-2">
                            an exact amount — the figure you post is the figure you pay
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {multiOffer && (
                <div className="mt-4 rounded border border-magenta/25 bg-magenta/[0.04] p-3.5">
                  <p className="text-xs font-medium text-gold">how do your offers work?</p>
                  <div className="mt-2 space-y-2">
                    <label className="flex cursor-pointer items-start gap-2.5">
                      <input
                        type="radio"
                        value="pick_one"
                        className="mt-0.5 h-4 w-4 accent-[var(--c-sun)]"
                        {...register("offerSelection")}
                      />
                      <span className="text-xs leading-relaxed text-parchment">
                        <strong>one per person</strong> — each fulfiller picks a single offer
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
                        <strong>one, or all</strong> — a fulfiller takes a single offer or the whole
                        bundle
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
                        <strong>the full bundle</strong> — every offer listed is included; no
                        picking
                      </span>
                    </label>
                  </div>
                </div>
              )}
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Label className="text-xs text-ash">Exchange type (optional)</Label>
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
                <div className="flex flex-wrap gap-2">
                  {compatibleExchangeModes(offerType || "service", needType, { multiOffer }).map(
                    (mode) => {
                      const active = exchangeMode === mode.value;
                      return (
                        <button
                          key={mode.value}
                          type="button"
                          onClick={() => setValue("needCategory", active ? undefined : mode.value)}
                          className={`text-[11px] uppercase tracking-wider px-2.5 py-1 rounded border transition-colors ${mode.twText} ${
                            active
                              ? `${mode.twBorder} ${mode.twBg} border-current`
                              : "border-line hover:border-current"
                          }`}
                        >
                          {mode.label}
                        </button>
                      );
                    }
                  )}
                </div>
              </div>
              {needType !== "nothing" && offerFields.length === 0 && (
                <div className="space-y-2">
                  <Label>
                    {isCommunityAsk ? "Anything you'd like to add (optional)" : "Offer Description"}
                  </Label>
                  <Textarea placeholder={hints.offer} rows={3} {...register("offerDescription")} />
                  {errors.offerDescription && (
                    <p className="text-xs text-bad">{errors.offerDescription.message}</p>
                  )}
                </div>
              )}
              {needType !== "nothing" && !isCommunityAsk && offerFields.length === 0 && (
                <div className="space-y-2">
                  <Label>Estimated Value (Optional)</Label>
                  <Input
                    type="number"
                    placeholder="0.00"
                    {...register("offerValue", { valueAsNumber: true })}
                  />
                  {errors.offerValue && (
                    <p className="text-xs text-bad">{errors.offerValue.message}</p>
                  )}
                </div>
              )}
              {!isCommunityAsk && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 mb-2">
                    <ImageIcon className="h-4 w-4 text-ash" />
                    <Label>Offer Images (Optional)</Label>
                  </div>
                  <Controller
                    name="offerImages"
                    control={control}
                    render={({ field }) => (
                      <ImageGallery
                        images={field.value ?? []}
                        onChange={field.onChange}
                        folder="offers"
                        maxImages={5}
                        label={
                          needType === "nothing"
                            ? "attach photos of what you are giving away"
                            : "attach photos of what you are offering"
                        }
                      />
                    )}
                  />
                </div>
              )}
            </div>
          </section>
        </div>

        {needType !== "nothing" && !isCommunityAsk && (
          <section className="space-y-3">
            <p className="text-xs text-ash uppercase tracking-wide font-medium">[deal type]</p>
            <p className="text-xs text-ash">choose how you want to structure this exchange</p>
            <Controller
              name="requiresContract"
              control={control}
              render={({ field }) => (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => field.onChange(false)}
                    className={`text-left p-5 rounded border transition-all ${
                      !field.value
                        ? "border-ok bg-ok/5"
                        : "border-line bg-inset hover:border-linehi"
                    }`}
                  >
                    <div className="flex items-center gap-3 mb-2">
                      <div className={`p-2 rounded ${!field.value ? "bg-ok/10" : "bg-raise"}`}>
                        <Handshake className={`h-5 w-5 ${!field.value ? "text-ok" : "text-ash"}`} />
                      </div>
                      <div>
                        <p
                          className={`text-sm font-medium ${!field.value ? "text-ok" : "text-gold"}`}
                        >
                          Free Form
                        </p>
                        <p className="text-[10px] text-ash">handshake deal</p>
                      </div>
                    </div>
                    <p className="text-xs text-ash">
                      Trust-based exchange with no formal contract. Best for smaller jobs or when
                      you already know the person.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => field.onChange(true)}
                    className={`text-left p-5 rounded border transition-all ${
                      field.value
                        ? "border-sun bg-sun/5"
                        : "border-line bg-inset hover:border-linehi"
                    }`}
                  >
                    <div className="flex items-center gap-3 mb-2">
                      <div className={`p-2 rounded ${field.value ? "bg-sun/10" : "bg-raise"}`}>
                        <Shield className={`h-5 w-5 ${field.value ? "text-sun" : "text-ash"}`} />
                      </div>
                      <div>
                        <p
                          className={`text-sm font-medium ${field.value ? "text-sun" : "text-gold"}`}
                        >
                          Formal Contract
                        </p>
                        <p className="text-[10px] text-ash">structured terms</p>
                      </div>
                    </div>
                    <p className="text-xs text-ash">
                      Written terms, digital signatures, and built-in dispute resolution.
                      Recommended for larger or more complex exchanges.
                    </p>
                  </button>
                </div>
              )}
            />
          </section>
        )}

        <section className="p-4 rounded border border-bad/30 bg-bad/5">
          <p className="text-xs text-bad uppercase tracking-wide font-medium mb-4">[location]</p>
          <div className="space-y-4">
            <div className="bg-mercury/10 border border-mercury/30 p-3">
              <div className="flex items-start gap-3">
                <Info className="h-4 w-4 text-mercury mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-sm text-gold font-medium">Central Coast NSW trial region</p>
                  <p className="text-xs text-ash mt-1">
                    only central coast suburbs are available during the pilot. remote exchanges are
                    temporarily disabled.
                  </p>
                </div>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-need-location">
                {exchangeMode === "rideshare" ? "Pickup suburb" : "Suburb"}
              </Label>
              <Controller
                name="locationName"
                control={control}
                render={({ field }) => (
                  <LocationAutocomplete
                    id="edit-need-location"
                    value={field.value || ""}
                    onChange={field.onChange}
                    placeholder="Search suburb or postcode…"
                  />
                )}
              />
            </div>
            {exchangeMode === "rideshare" && (
              <div className="space-y-2">
                <Label htmlFor="edit-need-destination">Destination</Label>
                <Input
                  id="edit-need-destination"
                  placeholder="e.g. Sydney Central, NSW"
                  {...register("destinationName")}
                />
                {errors.destinationName && (
                  <p className="text-xs text-bad">{errors.destinationName.message}</p>
                )}
              </div>
            )}
          </div>
        </section>

        {rootError && <p className="text-sm text-bad">{rootError}</p>}

        <ActionProgress
          active={isSubmitting}
          stages={["Checking your changes", "Saving your need", "Refreshing the listing"]}
        />

        <div className="flex gap-3 pb-12">
          <Button
            type="submit"
            variant="default"
            size="lg"
            disabled={isSubmitting}
            className="flex-1"
          >
            {isSubmitting ? "saving..." : "Save Changes"}
          </Button>
          <Button type="button" variant="secondary" size="lg" asChild>
            <Link href={`/needs/${needId}`}>Cancel</Link>
          </Button>
        </div>
      </form>
    </div>
  );
}
