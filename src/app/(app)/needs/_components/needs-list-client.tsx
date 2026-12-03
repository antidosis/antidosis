"use client";

import { Fragment, useEffect, useMemo, useState } from "react";

import Link from "next/link";

import {
  ArrowRight,
  CircleDollarSign,
  Wrench,
  Package,
  HandHeart,
  Search,
  Loader2,
  X,
  Info,
  ChevronLeft,
  ChevronRight,
  Megaphone,
  Sparkles,
  Zap,
} from "lucide-react";

import { SponsoredSlot } from "@/components/ads/sponsored-slot";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { EXCHANGE_MODES, INCOMPATIBLE_EXCHANGE_MODES, getExchangeMode } from "@/lib/categories";
import { displayLocation } from "@/lib/data/central-coast-suburbs";
import type { PublicNeedItem, PublicNeedsResponse } from "@/lib/public-content";
import { searchSkills } from "@/lib/skills-taxonomy";
import { useApi } from "@/lib/swr-config";
import { getUrgencyLabel } from "@/lib/urgency";
import { cn } from "@/lib/utils";

type NeedItem = PublicNeedItem;

/** Node vitality: fresh posts pulse, hot posts burn amber. */
function nodeState(need: NeedItem): "fresh" | "hot" | "steady" {
  const interested = need._count.acceptances;
  if (interested >= 3) return "hot";
  if (Date.now() - new Date(need.createdAt).getTime() < 24 * 60 * 60 * 1000) return "fresh";
  return "steady";
}

/** Four-bar signal meter from honest activity: views, watchers, interest. */
function signalLevel(need: NeedItem): number {
  const views = need._count.views ?? 0;
  const watchers = need._count.watches ?? 0;
  const interested = need._count.acceptances ?? 0;
  return Math.min(4, Math.ceil(views / 15) + (watchers > 0 ? 1 : 0) + (interested > 0 ? 1 : 0));
}

function isBoosted(need: NeedItem): boolean {
  return !!need.boostedUntil && new Date(need.boostedUntil).getTime() > Date.now();
}

const offerTypes = [
  { value: "", label: "All" },
  { value: "service", label: "Service" },
  { value: "item", label: "Item" },
  { value: "money", label: "Money" },
  // Community asks are filtered via the dedicated "Community asks" toggle
  // (category=gift-request), not an offer-type chip.
];

const PAGE_SIZE = 12;

interface NeedsListClientProps {
  /** Rendered inside the exchange console — the page chrome lives there. */
  embedded?: boolean;
  initialData?: PublicNeedsResponse;
}

export default function NeedsPage({ embedded = false, initialData }: NeedsListClientProps) {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [skillFilter, setSkillFilter] = useState("");
  const [skillInput, setSkillInput] = useState("");
  const [page, setPage] = useState(1);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query);
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [query]);

  // Reset page when filters change + clear category if incompatible with new type
  const [pageResetFor, setPageResetFor] = useState({ categoryFilter, typeFilter, skillFilter });
  if (
    pageResetFor.categoryFilter !== categoryFilter ||
    pageResetFor.typeFilter !== typeFilter ||
    pageResetFor.skillFilter !== skillFilter
  ) {
    setPageResetFor({ categoryFilter, typeFilter, skillFilter });
    setPage(1);
    if (categoryFilter && typeFilter) {
      const incompatible = INCOMPATIBLE_EXCHANGE_MODES[typeFilter] || [];
      if (incompatible.includes(categoryFilter)) {
        setCategoryFilter("");
      }
    }
  }

  // Build SWR key from filters
  const needsKey = (() => {
    const params = new URLSearchParams();
    if (debouncedQuery) params.set("q", debouncedQuery);
    if (typeFilter) params.set("type", typeFilter);
    if (categoryFilter) params.set("category", categoryFilter);
    if (skillFilter) params.set("skill", skillFilter);
    params.set("page", String(page));
    params.set("limit", String(PAGE_SIZE));
    return `/api/v1/needs?${params.toString()}`;
  })();

  const { data: needsData, isLoading: loading } = useApi<PublicNeedsResponse>(needsKey, {
    fallbackData: needsKey === "/api/v1/needs?page=1&limit=12" ? initialData : undefined,
  });

  const { data: recData } = useApi<{
    needs: NeedItem[];
    matchInfo: { needId: string; matchCount: number; matchingSkillNames: string[] }[];
  }>("/api/v1/needs/recommended");

  const needs = needsData?.needs || [];
  const total = needsData?.total || 0;
  const totalPages = needsData?.totalPages || 1;
  const availableCategories = needsData?.availableFilters?.categories || [];

  // Skill suggestions are derived, not stored — only suggest skills in real posts
  const skillsPool = useMemo(
    () => needsData?.availableFilters?.skills || [],
    [needsData?.availableFilters?.skills]
  );
  const skillSuggestions = useMemo(() => {
    if (!skillInput.trim()) return [] as string[];
    const matches = searchSkills(skillInput);
    return skillsPool.length > 0 ? matches.filter((s) => skillsPool.includes(s)) : matches;
  }, [skillInput, skillsPool]);
  const showSkillDropdown = skillInput.trim().length > 0;

  const recMatchInfo: Record<string, { matchCount: number; matchingSkillNames: string[] }> = {};
  (recData?.matchInfo || []).forEach((m) => {
    recMatchInfo[m.needId] = { matchCount: m.matchCount, matchingSkillNames: m.matchingSkillNames };
  });

  const offerIcons = {
    service: <Wrench className="h-3 w-3" />,
    item: <Package className="h-3 w-3" />,
    money: <CircleDollarSign className="h-3 w-3" />,
    nothing: <HandHeart className="h-3 w-3" />,
  };

  /** Community asks offer nothing in return — say so, never render raw "nothing". */
  const isAsk = (need: NeedItem) => need.offerType === "nothing";

  const startItem = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const endItem = Math.min(page * PAGE_SIZE, total);

  const activeFiltersCount = [debouncedQuery, typeFilter, categoryFilter, skillFilter].filter(
    Boolean
  ).length;

  return (
    <div className={embedded ? "" : "mx-auto max-w-5xl px-4 md:px-8"}>
      {!embedded && (
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 py-10">
          <div>
            <h1 className="heading-display text-2xl text-gold">The Exchange</h1>
            <p className="text-xs text-ash mt-3">$ ls ~/needs/</p>
            <p className="text-sm text-parchment mt-2">
              find needs you can fulfill — for services, items, or money in return
            </p>
          </div>
          <Button asChild variant="default">
            <Link href="/needs/new">
              Broadcast a need <ArrowRight className="ml-1 h-4 w-4" />
            </Link>
          </Button>
        </div>
      )}
      {embedded && (
        <p className="mb-6 text-sm text-ash">
          <span className="font-mono text-parchment">{total}</span> open needs
        </p>
      )}

      <div className="bg-mercury/10 border border-mercury/30 p-4 mb-6">
        <div className="flex items-start gap-3">
          <Info className="h-4 w-4 text-mercury mt-0.5 flex-shrink-0" />
          <div>
            <p className="text-sm text-gold font-medium">Central Coast NSW pilot</p>
            <p className="text-xs text-ash mt-1">
              All needs are local to the Central Coast region during the pilot. Other regions will
              open only after the expansion milestones are met.
            </p>
          </div>
        </div>
      </div>

      {/* Recommendations */}
      {recData && recData.needs.length > 0 && (
        <div className="mb-8">
          <div className="flex items-center gap-2 mb-3">
            <Zap className="h-4 w-4 text-sun" />
            <h2 className="text-sm font-medium text-gold">Recommended for you</h2>
            <span className="text-[10px] text-ash uppercase tracking-wider">
              based on your skills
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {recData.needs.slice(0, 4).map((need) => {
              const match = recMatchInfo[need.id];
              return (
                <Link
                  key={need.id}
                  href={`/needs/${need.id}`}
                  className="vessel p-4 hover:bg-raise transition-colors group"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm font-medium text-gold group-hover:text-sun transition-colors line-clamp-1">
                        {need.title}
                      </h3>
                      <p className="text-xs text-parchment mt-1 line-clamp-1">{need.description}</p>
                      {match && match.matchingSkillNames.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {match.matchingSkillNames.map((name) => (
                            <span
                              key={name}
                              className="px-1.5 py-0.5 text-[10px] text-sun bg-sun/10 border border-sun/20 rounded"
                            >
                              {name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <span className="shrink-0 text-[10px] text-ash uppercase tracking-wide">
                      {need._count.acceptances} interested
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-3 pt-2 border-t border-line">
                    <Avatar src={need.poster.avatarUrl} name={need.poster.fullName} size="sm" />
                    <span className="text-xs text-parchment">
                      {need.poster.fullName || "anonymous"}
                    </span>
                    <span className="text-[10px] text-ash ml-auto flex items-center gap-1">
                      {isAsk(need) ? (
                        <>
                          <HandHeart className="h-3 w-3 text-ember" />
                          Nothing in return
                        </>
                      ) : (
                        <>
                          {offerIcons[need.offerType as keyof typeof offerIcons]}
                          {need.offerType}
                        </>
                      )}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      <div className="vessel p-5 mb-8">
        {/* Search + type + skill row */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ash" />
            <Input
              placeholder="search_needs..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-9"
            />
            {query && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setQuery("")}
                className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8 text-ash hover:text-gold"
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
          {/* Skill filter */}
          <div className="relative sm:w-56">
            <Sparkles className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-sun" />
            <Input
              placeholder="filter by skill..."
              value={skillInput}
              onChange={(e) => setSkillInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && skillInput.trim()) {
                  setSkillFilter(skillInput.trim());
                  setSkillInput("");
                }
              }}
              onFocus={() => {}}
              className="pl-9"
            />
            {skillFilter && (
              <button
                onClick={() => {
                  setSkillFilter("");
                  setSkillInput("");
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-ash hover:text-bad uppercase tracking-wider"
              >
                clear
              </button>
            )}
            {/* Skill dropdown */}
            {showSkillDropdown && skillSuggestions.length > 0 && !skillFilter && (
              <div className="absolute z-50 mt-1 w-full rounded border border-line bg-surface shadow-lg max-h-48 overflow-y-auto">
                {skillSuggestions.map((skill) => (
                  <button
                    key={skill}
                    type="button"
                    onClick={() => {
                      setSkillFilter(skill);
                      setSkillInput("");
                    }}
                    className="w-full px-3 py-2 text-left text-sm text-parchment hover:bg-line hover:text-gold transition-colors flex items-center gap-2"
                  >
                    <Sparkles className="h-3 w-3 text-sun opacity-60" />
                    {skill}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex gap-2">
            {offerTypes.map((type) => (
              <Button
                key={type.value}
                variant={typeFilter === type.value ? "default" : "outline"}
                size="sm"
                onClick={() => setTypeFilter(type.value)}
              >
                {type.label}
              </Button>
            ))}
            {/* Community asks offer nothing in return, so the toggle clears any
                offer-type filter (which would exclude them) rather than combining. */}
            <Button
              variant={categoryFilter === "gift-request" ? "default" : "outline"}
              size="sm"
              onClick={() => {
                if (categoryFilter === "gift-request") {
                  setCategoryFilter("");
                } else {
                  setTypeFilter("");
                  setCategoryFilter("gift-request");
                }
              }}
            >
              <HandHeart className="mr-1 h-3.5 w-3.5" /> Community asks
            </Button>
          </div>
        </div>

        {/* Active filters bar */}
        {activeFiltersCount > 0 && (
          <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-line">
            <span className="text-[10px] uppercase tracking-wider text-ash">active filters:</span>
            {debouncedQuery && (
              <span className="inline-flex items-center gap-1 text-xs text-gold bg-raise border border-line rounded px-2 py-0.5">
                search: {debouncedQuery}
                <button onClick={() => setQuery("")} className="text-ash hover:text-bad">
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {skillFilter && (
              <span className="inline-flex items-center gap-1 text-xs text-sun bg-raise border border-sun/30 rounded px-2 py-0.5">
                <Sparkles className="h-3 w-3" />
                {skillFilter}
                <button
                  onClick={() => {
                    setSkillFilter("");
                    setSkillInput("");
                  }}
                  className="text-ash hover:text-bad"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {typeFilter && (
              <span className="inline-flex items-center gap-1 text-xs text-gold bg-raise border border-line rounded px-2 py-0.5">
                type:{" "}
                {(
                  offerTypes.find((t) => t.value === typeFilter)?.label ?? typeFilter
                ).toLowerCase()}
                <button onClick={() => setTypeFilter("")} className="text-ash hover:text-bad">
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {categoryFilter && (
              <span className="inline-flex items-center gap-1 text-xs text-gold bg-raise border border-line rounded px-2 py-0.5">
                category: {categoryFilter === "gift-request" ? "community asks" : categoryFilter}
                <button onClick={() => setCategoryFilter("")} className="text-ash hover:text-bad">
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            <button
              onClick={() => {
                setQuery("");
                setDebouncedQuery("");
                setTypeFilter("");
                setCategoryFilter("");
                setSkillFilter("");
                setSkillInput("");
              }}
              className="text-[10px] uppercase tracking-wider text-ash hover:text-bad ml-1"
            >
              clear all
            </button>
          </div>
        )}

        {/* Category chips — only show categories that have real posts */}
        <div className="flex flex-wrap gap-2 mt-3">
          {EXCHANGE_MODES.filter((mode) => {
            // Hide if no real post exists in this category
            if (!availableCategories.includes(mode.value)) return false;
            // Hide if incompatible with selected offer type
            if (!typeFilter) return true;
            const incompatible = INCOMPATIBLE_EXCHANGE_MODES[typeFilter] || [];
            return !incompatible.includes(mode.value);
          }).map((mode) => {
            const active = categoryFilter === mode.value;
            return (
              <button
                key={mode.value}
                onClick={() => setCategoryFilter(active ? "" : mode.value)}
                className={`text-[11px] uppercase tracking-wider px-2.5 py-1 rounded border transition-colors ${mode.twText} ${
                  active
                    ? `${mode.twBorder} ${mode.twBg} border-current`
                    : "border-line hover:border-current"
                }`}
              >
                {mode.label}
              </button>
            );
          })}
        </div>
      </div>

      {loading && !needsData ? (
        <div className="py-24 text-center">
          <Loader2 className="h-6 w-6 animate-spin mx-auto text-ash" />
        </div>
      ) : needs.length === 0 ? (
        <EmptyState
          title="No needs found"
          description={
            activeFiltersCount > 0
              ? "try adjusting your filters."
              : "be the first to create an exchange."
          }
          action={
            !embedded && activeFiltersCount === 0 ? (
              <Button asChild variant="default">
                <Link href="/needs/new">Post Need</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div>
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs text-ash">
              showing {startItem}–{endItem} of {total}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3">
            {needs.map((need, idx) => (
              <Fragment key={need.id}>
                <div
                  className={cn(
                    "vessel flex flex-col p-3.5 md:p-5",
                    isBoosted(need) && "border-sun/50 shadow-[0_0_24px_rgba(245,166,35,0.08)]"
                  )}
                >
                  {isBoosted(need) && (
                    <p className="mb-2.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-sun">
                      <Megaphone className="h-3 w-3" /> top listing
                    </p>
                  )}
                  {need.needCategory === "gift-request" && (
                    <p className="mb-2.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-ember">
                      <HandHeart className="h-3 w-3" /> Asking for a hand
                    </p>
                  )}
                  <Link href={`/needs/${need.id}`} className="group flex flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="line-clamp-2 min-w-0 text-sm font-medium text-gold transition-colors group-hover:text-sun md:text-base">
                        {need.title}
                      </h3>
                      {need.needCategory &&
                        (() => {
                          const mode = getExchangeMode(need.needCategory);
                          if (!mode) return null;
                          return (
                            <span
                              className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] uppercase tracking-wider md:text-[10px] ${mode.twText} ${mode.twBorder} ${mode.twBg}`}
                            >
                              {mode.label}
                            </span>
                          );
                        })()}
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-parchment md:text-sm">
                      {need.description}
                    </p>
                    {(need.urgency >= 5 || need.locationName) && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        {need.urgency >= 5 && (
                          <span
                            className={cn(
                              "rounded border px-1.5 py-0.5 text-[10px] font-medium md:px-2 md:text-[11px]",
                              need.urgency >= 7
                                ? "border-alert/40 bg-alert/10 text-alert"
                                : "border-sun/30 bg-sun/5 text-sun"
                            )}
                          >
                            {need.urgency}/9 · {getUrgencyLabel(need.urgency)}
                          </span>
                        )}
                        {need.locationName && (
                          <span className="truncate text-[11px] text-ash md:text-xs">
                            {displayLocation(need.locationName)}
                            {need.destinationName ? ` → ${need.destinationName}` : ""}
                          </span>
                        )}
                      </div>
                    )}
                    {need.requiredSkills.length > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {need.requiredSkills.slice(0, 3).map((skill) => (
                          <span
                            key={skill.id}
                            className="rounded border border-line bg-raise px-1.5 py-0.5 text-[10px] text-ash md:px-2 md:text-xs"
                          >
                            {skill.name}
                          </span>
                        ))}
                        {need.requiredSkills.length > 3 && (
                          <span className="text-[10px] text-ash/70">
                            +{need.requiredSkills.length - 3}
                          </span>
                        )}
                      </div>
                    )}
                    <div className="mt-3 flex items-center gap-2">
                      <span
                        title={
                          nodeState(need) === "fresh"
                            ? "new signal — posted in the last 24h"
                            : nodeState(need) === "hot"
                              ? "hot signal — 3+ interested"
                              : "steady signal"
                        }
                        className={cn(
                          "h-2 w-2 shrink-0 rounded-full",
                          nodeState(need) === "hot"
                            ? "bg-sun shadow-[0_0_8px_rgba(245,166,35,0.8)]"
                            : nodeState(need) === "fresh"
                              ? "animate-pulse bg-ok shadow-[0_0_8px_rgba(0,230,118,0.8)]"
                              : "bg-linehi"
                        )}
                      />
                      <span
                        title={`${need._count.views ?? 0} views · ${need._count.watches ?? 0} watching · ${need._count.acceptances} interested`}
                        className="flex items-end gap-px"
                        aria-label={`signal strength ${signalLevel(need)} of 4`}
                      >
                        {[1, 2, 3, 4].map((bar) => (
                          <span
                            key={bar}
                            className={
                              bar <= signalLevel(need)
                                ? "w-1 rounded-sm bg-mercury"
                                : "w-1 rounded-sm bg-line"
                            }
                            style={{ height: `${4 + bar * 2}px` }}
                          />
                        ))}
                      </span>
                      <span className="truncate text-[10px] uppercase tracking-wide text-ash md:text-xs">
                        {need._count.acceptances} interested
                      </span>
                    </div>
                    <div className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-3">
                      <Link
                        href={
                          need.postedAs === "business"
                            ? `/pros/${need.poster.id}`
                            : `/profile/${need.poster.id}`
                        }
                        className="group/poster flex min-w-0 flex-1 items-center gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Avatar src={need.poster.avatarUrl} name={need.poster.fullName} size="sm" />
                        <span className="min-w-0 truncate text-xs text-parchment md:text-sm">
                          <span className="text-gold transition-colors group-hover/poster:text-sun">
                            {need.postedAs === "business"
                              ? need.posterBusinessName || need.poster.fullName || "business"
                              : need.poster.fullName || "anonymous"}
                          </span>
                          {need.postedAs === "business" ? (
                            <span className="ml-1.5 rounded-sm border border-mercury/40 bg-mercury/10 px-1 py-0.5 font-mono text-[9px] uppercase tracking-wide text-mercury">
                              Biz
                            </span>
                          ) : (
                            need.poster.ratingCount > 0 && (
                              <span className="ml-1.5 text-[10px] text-ash">
                                ★ {need.poster.ratingAvg.toFixed(1)}
                              </span>
                            )
                          )}
                        </span>
                      </Link>
                      <span
                        title={isAsk(need) ? "Nothing in return" : need.offerDescription}
                        className="flex max-w-[45%] shrink-0 items-center gap-1 text-[10px] text-ash md:text-xs"
                      >
                        {isAsk(need) ? (
                          <>
                            <HandHeart className="h-3 w-3 shrink-0 text-ember" />
                            <span className="truncate">Nothing in return</span>
                          </>
                        ) : (
                          <>
                            {offerIcons[need.offerType as keyof typeof offerIcons]}
                            <span className="truncate">{need.offerDescription}</span>
                          </>
                        )}
                      </span>
                    </div>
                  </Link>
                </div>
                {/* Inline sponsored placement, reserved for Phase 2 (after the third card) */}
                {idx === 2 && <SponsoredSlot placement="needs-inline" className="col-span-full" />}
              </Fragment>
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-8">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="h-8 w-8 p-0"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-xs text-ash px-2">
                page {page} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="h-8 w-8 p-0"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
