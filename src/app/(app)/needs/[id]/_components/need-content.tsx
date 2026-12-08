"use client";

import Link from "next/link";

import {
  MapPin,
  ArrowLeft,
  CircleDollarSign,
  Wrench,
  Package,
  Camera,
  Calendar,
  Clock,
  Info,
  ShieldAlert,
  Gift,
  HandHeart,
} from "lucide-react";

import { ReportButton } from "@/components/report-button";
import { Badge } from "@/components/ui/badge";
import { CopyLinkButton } from "@/components/ui/copy-link";
import { getExchangeMode } from "@/lib/categories";
import { displayLocation } from "@/lib/data/central-coast-suburbs";
import { deriveNeedOffers, formatOfferValue } from "@/lib/need-offers";
import { detectRegulatedTrade, detectBuildingWork } from "@/lib/regulated-trades";
import { parseAvailableDays, WEEKDAY_LABELS } from "@/lib/schemas/needs";
import { getUrgencyLabel } from "@/lib/urgency";

interface NeedContentProps {
  need: {
    id: string;
    title: string;
    description: string;
    needCategory: string | null;
    offerType: string;
    offerDescription: string;
    offerValue: number | null;
    /** Offers v2: typed offer lines (JSON). Null on legacy rows — the legacy
     *  single-offer columns above are the fallback. */
    offers?: unknown;
    /** Offers v2: "pick_one" | "combine" — may a fulfiller take several lines? */
    offerSelection?: string | null;
    /** Assumed value of the ask (optional fairness signal). */
    needValue?: number | null;
    /** JSON weekday-code list, e.g. '["mon","wed"]'. */
    availableDays?: string | null;
    locationName: string | null;
    destinationName: string | null;
    urgency: number;
    status: string;
    requiresContract: boolean;
    deadline: string | null;
    timeRange: string | null;
    images: string[];
    offerImages: string[];
    requiredSkills: { id: string; name: string }[];
  };
  descExpanded: boolean;
  onToggleDesc: () => void;
  /** Viewer is the poster — community-ask notices change voice accordingly. */
  isPoster?: boolean;
  /** Asker's display name for the community-ask viewer notice. */
  posterName?: string | null;
}

export function NeedContent({
  need,
  descExpanded,
  onToggleDesc,
  isPoster = false,
  posterName,
}: NeedContentProps) {
  const descTooLong = need.description.length > 500;
  const displayDesc =
    descTooLong && !descExpanded ? need.description.slice(0, 500) + "..." : need.description;
  const availableDays = parseAvailableDays(need.availableDays);

  const offerLines = deriveNeedOffers(need.offers ?? null, {
    offerType: need.offerType,
    offerDescription: need.offerDescription,
    offerValue: need.offerValue,
  });

  const offerIcon =
    need.offerType === "money" ? (
      <CircleDollarSign className="h-4 w-4 text-sun" />
    ) : need.offerType === "item" ? (
      <Package className="h-4 w-4 text-mercury" />
    ) : need.offerType === "nothing" ? (
      <HandHeart className="h-4 w-4 text-ember" />
    ) : (
      <Wrench className="h-4 w-4 text-ok" />
    );

  return (
    <>
      {/* ========== HEADER ========== */}
      <div className="pt-6 pb-2 flex items-center justify-between">
        <Link
          href="/needs"
          className="inline-flex items-center text-xs text-ash hover:text-gold transition-colors"
        >
          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
          browse needs
        </Link>
        <div className="flex items-center gap-4">
          <CopyLinkButton
            url={`${typeof window !== "undefined" ? window.location.origin : ""}/needs/${need.id}`}
            label="Copy link"
          />
          <ReportButton targetType="need" targetId={need.id} />
        </div>
      </div>

      <div className="flex flex-wrap items-start gap-3 mb-3">
        <h1 className="heading-display text-2xl md:text-3xl text-gold">{need.title}</h1>
        {need.status !== "open" && (
          <Badge
            variant={
              need.status === "completed"
                ? "success"
                : need.status === "cancelled"
                  ? "destructive"
                  : "warning"
            }
            className="mt-1.5 capitalize"
          >
            {need.status}
          </Badge>
        )}
        <Badge
          variant={need.requiresContract ? "quintessence" : "outline"}
          className="mt-1.5 text-[10px]"
        >
          {need.requiresContract ? "contract required" : "free form"}
        </Badge>
      </div>

      {/* ========== META STRIP ========== */}
      <div className="flex flex-wrap items-center gap-2 mb-6">
        {need.requiredSkills.map((s) => (
          <span
            key={s.id}
            className="px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider border border-line text-ash bg-raise rounded"
          >
            {s.name}
          </span>
        ))}
        {need.needCategory &&
          (() => {
            const mode = getExchangeMode(need.needCategory);
            if (!mode) return null;
            return (
              <span
                className={`px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider border rounded flex items-center gap-1 ${mode.twText} ${mode.twBorder} ${mode.twBg}`}
              >
                {mode.label}
              </span>
            );
          })()}
        <span className="flex items-center gap-1 rounded border border-line bg-raise px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-ash">
          <MapPin className="h-3 w-3" />
          {need.locationName ? displayLocation(need.locationName) : "Local"}
          {need.destinationName ? ` → ${need.destinationName}` : ""}
        </span>
        <span
          className={`rounded border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ${
            need.urgency >= 7
              ? "border-alert/40 bg-alert/10 text-alert"
              : need.urgency >= 5
                ? "border-sun/30 bg-sun/5 text-sun"
                : "border-line bg-raise text-ash"
          }`}
        >
          Urgency {need.urgency}/9 · {getUrgencyLabel(need.urgency)}
        </span>
        {need.deadline && (
          <span className="px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider border border-line text-ash bg-raise rounded flex items-center gap-1">
            <Calendar className="h-3 w-3" />
            {need.needCategory === "gift-request" ? "ask expires " : ""}
            {need.needCategory === "free-giveaway" ? "gone by " : ""}
            {new Date(need.deadline).toLocaleDateString("en-AU", {
              day: "numeric",
              month: "short",
            })}
          </span>
        )}
        {need.timeRange && (
          <span className="px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider border border-line text-ash bg-raise rounded flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {need.timeRange}
          </span>
        )}
        {availableDays.length > 0 && (
          <span className="px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider border border-line text-ash bg-raise rounded flex items-center gap-1">
            <Calendar className="h-3 w-3" />
            {availableDays.map((d) => WEEKDAY_LABELS[d]).join(" · ")}
          </span>
        )}
      </div>

      {/* ========== LICENSED-WORK NOTICE (NSW) ========== */}
      {(() => {
        const trade = detectRegulatedTrade({
          title: need.title,
          skills: need.requiredSkills.map((s) => s.name),
        });
        if (trade) {
          return (
            <div className="bg-alert/10 border border-alert/30 p-3 mb-6">
              <div className="flex items-start gap-2">
                <ShieldAlert className="h-3.5 w-3.5 text-alert mt-0.5 flex-shrink-0" />
                <p className="text-xs text-parchment">
                  Licensed trade work (NSW) — this need involves {trade.label}. It can only be
                  fulfilled by a member holding a verified {trade.licenceLabel}.
                </p>
              </div>
            </div>
          );
        }
        if (
          detectBuildingWork({ title: need.title, skills: need.requiredSkills.map((s) => s.name) })
        ) {
          return (
            <div className="bg-mercury/10 border border-mercury/30 p-3 mb-6">
              <div className="flex items-start gap-2">
                <Info className="h-3.5 w-3.5 text-mercury mt-0.5 flex-shrink-0" />
                <p className="text-xs text-parchment">
                  Building work note: in NSW, residential building work over $5,000 (labour +
                  materials incl. GST) must be done by a licensed contractor.
                </p>
              </div>
            </div>
          );
        }
        return null;
      })()}

      {/* ========== CARE-WORK NOTICE ========== */}
      {need.needCategory === "care-support" && (
        <div className="bg-alert/10 border border-alert/30 p-3 mb-6">
          <div className="flex items-start gap-2">
            <ShieldAlert className="h-3.5 w-3.5 text-alert mt-0.5 flex-shrink-0" />
            <p className="text-xs text-parchment">
              Care &amp; support work — if this involves children, older people or people with
              disability, ask for a verified Working With Children Check or criminal history check
              before agreeing. Verified credentials show on the helper&apos;s profile.
            </p>
          </div>
        </div>
      )}

      {/* ========== GIVEAWAY NOTICE ========== */}
      {need.needCategory === "free-giveaway" && (
        <div className="bg-ember/10 border border-ember/30 p-3 mb-6">
          <div className="flex items-start gap-2">
            <Gift className="h-3.5 w-3.5 text-ember mt-0.5 flex-shrink-0" />
            <p className="text-xs text-parchment">
              This is a genuine giveaway — free, with nothing expected in return. Never pay postage,
              deposits or &ldquo;fees&rdquo; to claim it, and meet in person. Anything else, report
              the listing.
            </p>
          </div>
        </div>
      )}

      {/* ========== COMMUNITY-ASK NOTICE ========== */}
      {need.needCategory === "gift-request" && (
        <div className="bg-ember/10 border border-ember/30 p-3 mb-6">
          <div className="flex items-start gap-2">
            <HandHeart className="h-3.5 w-3.5 text-ember mt-0.5 flex-shrink-0" />
            {isPoster ? (
              <p className="text-xs text-parchment">
                This is your community ask. Whoever helps builds their Giving back record — star
                ratings don&apos;t move on asks.
              </p>
            ) : (
              <p className="text-xs text-parchment">
                {posterName || "This member"} is asking for a hand with nothing offered in return.
                Helping builds your Giving back record — never your star rating. Never ask them for
                payment, and they should never send you money for &ldquo;help&rdquo;.
              </p>
            )}
          </div>
        </div>
      )}

      {/* ========== DESCRIPTION ========== */}
      <div className="mb-6">
        <p className="text-sm text-parchment leading-relaxed whitespace-pre-line">{displayDesc}</p>
        {descTooLong && (
          <button onClick={onToggleDesc} className="text-xs text-sun hover:underline mt-2">
            {descExpanded ? "show less" : "show more"}
          </button>
        )}
        {need.needValue != null && (
          <div className="mt-3 flex items-center gap-2 text-sm">
            <CircleDollarSign className="h-4 w-4 text-sun" />
            <span className="text-ash">
              Assumed value of this need:{" "}
              <span className="font-medium text-gold">${need.needValue.toLocaleString()}</span>
            </span>
          </div>
        )}
      </div>

      {/* ========== TRIAL NOTICE ========== */}
      <div className="bg-mercury/10 border border-mercury/30 p-3 mb-6">
        <div className="flex items-start gap-2">
          <Info className="h-3.5 w-3.5 text-mercury mt-0.5 flex-shrink-0" />
          <p className="text-xs text-ash">
            Central Coast NSW trial — needs and rideshare pickups start in the pilot region.
          </p>
        </div>
      </div>

      {/* ========== IMAGES ========== */}
      {need.images.length > 0 && (
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-2">
            <Camera className="h-3.5 w-3.5 text-ash" />
            <span className="text-xs text-ash uppercase tracking-wider">need images</span>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-2 snap-x">
            {need.images.map((url, i) => (
              <img
                key={i}
                src={url}
                alt=""
                className="h-28 w-28 md:h-32 md:w-32 object-cover border border-line hover:border-sun transition-colors cursor-pointer shrink-0 snap-start"
              />
            ))}
          </div>
        </div>
      )}

      {/* ========== EXCHANGE (compact) ========== */}
      <div className="vessel p-4 mb-6">
        <div className="flex items-center gap-2 mb-2">
          {offerIcon}
          <span className="text-xs text-ash uppercase tracking-wider">
            {offerLines.length > 1
              ? need.offerSelection === "bundle"
                ? "the bundle"
                : need.offerSelection === "pick_one_or_all" || need.offerSelection === "combine"
                  ? "your pick — one or all"
                  : "your pick"
              : need.offerType === "nothing"
                ? "offering in return"
                : "offering in exchange"}
          </span>
        </div>
        {offerLines.length > 1 && need.offerSelection === "bundle" && (
          <p className="mb-2 text-[11px] leading-relaxed text-magenta">
            Every offer listed is included in the deal — no picking, it&apos;s all part of the
            exchange.
          </p>
        )}
        {offerLines.length > 1 &&
          (need.offerSelection === "pick_one_or_all" || need.offerSelection === "combine") && (
            <p className="mb-2 text-[11px] leading-relaxed text-magenta">
              Take a single offer, or the whole bundle — tick whichever you&apos;re offering for;
              details settle in chat.
            </p>
          )}
        {offerLines.length > 1 ? (
          <ul className="space-y-2">
            {offerLines.map((line, i) => (
              <li key={i} className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
                <span className="text-ash">{i + 1}.</span>
                <span className="px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider border border-line text-ash bg-raise rounded">
                  {line.type}
                </span>
                <span className="font-medium text-gold">{line.description}</span>
                {formatOfferValue(line) && (
                  <span className="text-xs text-parchment">· {formatOfferValue(line)}</span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <p className="text-sm font-medium text-gold">
              {need.offerType === "nothing" ? "Nothing in return" : need.offerDescription}
            </p>
            {need.offerValue != null && need.offerType !== "nothing" && (
              <span className="text-xs text-parchment">
                est. value ${need.offerValue.toLocaleString()}
              </span>
            )}
          </div>
        )}
        {need.offerImages.length > 0 && (
          <div className="flex gap-2 overflow-x-auto mt-3 pb-1 snap-x">
            {need.offerImages.map((url, i) => (
              <img
                key={i}
                src={url}
                alt=""
                className="h-20 w-20 object-cover border border-line hover:border-sun transition-colors cursor-pointer shrink-0 snap-start"
              />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
