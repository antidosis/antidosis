"use client";

import { useState, useEffect } from "react";

import Link from "next/link";

import { Search, X } from "lucide-react";

import { SponsoredSlot } from "@/components/ads/sponsored-slot";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import type { DirectoryProfile } from "@/lib/public-content";
import { useApi } from "@/lib/swr-config";
import { cn } from "@/lib/utils";

import { DirectoryGridSkeleton } from "./directory-grid-skeleton";
import { ProCard } from "./pro-card";

type ProProfile = DirectoryProfile;

type DirectoryTab = "all" | "people" | "businesses";

const TABS: { value: DirectoryTab; label: string }[] = [
  { value: "all", label: "everyone" },
  { value: "people", label: "people" },
  { value: "businesses", label: "businesses" },
];

interface ProsDirectoryProps {
  /** Rendered inside the exchange console — the page chrome lives there. */
  embedded?: boolean;
  initialData?: DirectoryProfile[];
}

export default function ProsDirectoryPage({ embedded = false, initialData }: ProsDirectoryProps) {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [tab, setTab] = useState<DirectoryTab>("all");

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 350);
    return () => clearTimeout(timer);
  }, [query]);

  const key = (() => {
    const params = new URLSearchParams();
    if (debouncedQuery) params.set("q", debouncedQuery);
    if (tab !== "all") params.set("type", tab);
    return `/api/v1/pros?${params.toString()}`;
  })();

  const {
    data: pros,
    isLoading,
    error,
  } = useApi<ProProfile[]>(key, {
    fallbackData: key === "/api/v1/pros?" ? initialData : undefined,
  });

  return (
    <div className={embedded ? "" : "max-w-5xl mx-auto px-4 md:px-8"}>
      {!embedded && (
        <div className="py-10">
          <p className="text-xs text-ash mb-4">» DIRECTORY — VERIFIED LOCALS</p>
          <h1 className="heading-display text-2xl text-gold">
            the <span className="text-sun">directory</span>
          </h1>
          <p className="text-sm text-ash max-w-lg mt-4">
            verified people and local businesses on the network. browse, connect, trade.
          </p>
        </div>
      )}

      {/* Search */}
      <div className="vessel p-4 mb-8">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ash" />
          <Input
            placeholder="search by name, skill, location..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9 pr-10"
          />
          {query && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-0 top-1/2 -translate-y-1/2 h-10 w-10 text-ash hover:text-gold"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div
        className="flex gap-1 mb-6 border-b border-line"
        role="tablist"
        aria-label="Directory filter"
      >
        {TABS.map((t) => (
          <button
            key={t.value}
            role="tab"
            aria-selected={tab === t.value}
            onClick={() => setTab(t.value)}
            className={cn(
              "min-h-[40px] px-4 py-2 text-sm capitalize transition-colors border-b-2 -mb-px",
              tab === t.value
                ? "border-sun text-gold"
                : "border-transparent text-ash hover:text-parchment"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Sponsored placement (reserved for Phase 2 featured listings) */}
      <SponsoredSlot placement="directory-banner" className="mb-6" />

      {isLoading && !pros ? (
        <DirectoryGridSkeleton />
      ) : error ? (
        <div className="border border-bad/20 bg-bad/5 p-6 mb-8 text-center">
          <p className="text-sm text-bad">Failed to load directory. Please try again later.</p>
        </div>
      ) : !pros || pros.length === 0 ? (
        <EmptyState
          title={query ? "No members match your search" : "No one in the directory yet."}
          description={
            query
              ? "try a different search term."
              : "Verify your identity and mobile, then opt in to public sharing in your dashboard to appear here."
          }
          action={
            !query ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 text-sm text-sun hover:underline"
              >
                go to dashboard →
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
          {pros.map((pro) => (
            <ProCard key={pro.id} pro={pro} />
          ))}
        </div>
      )}

      <p className="text-center text-xs text-ash/50 py-12">sorted by rating.</p>
    </div>
  );
}
