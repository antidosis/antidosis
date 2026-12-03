"use client";

import { useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { ArrowRight, CircleDollarSign, MapPin, Package, Radio, Wrench } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { PublicNeedItem } from "@/lib/public-content";
import { cn } from "@/lib/utils";

const OFFER_CHOICES = [
  { value: "service", label: "A service", icon: Wrench },
  { value: "item", label: "Goods", icon: Package },
  { value: "money", label: "Money", icon: CircleDollarSign },
] as const;

const OFFER_LABELS: Record<string, string> = {
  service: "offers a service",
  item: "offers goods",
  money: "offers money",
  nothing: "asking for a hand",
};

function timeAgo(iso: string): string {
  const seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 3600) return `${Math.max(1, Math.floor(seconds / 60))}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

interface QuickPostProps {
  freshNeeds: PublicNeedItem[];
}

/**
 * Home-page activation panel: a one-line need composer that deep-links into
 * the real post form (query params survive the login redirect), beside a
 * live strip of the newest needs on the board.
 */
export function QuickPost({ freshNeeds }: QuickPostProps) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [offerType, setOfferType] = useState<"service" | "item" | "money">("service");

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const params = new URLSearchParams({ offerType });
    if (title.trim()) params.set("title", title.trim());
    router.push(`/needs/new?${params.toString()}`);
  };

  return (
    <section
      data-signal-scene="quick-post"
      className="home-chapter home-quick-post border-y border-line/50 bg-surface/40 py-14 md:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 md:px-8">
        <p className="mb-3 font-mono text-xs text-ash">» OPEN CHANNEL — START AN EXCHANGE</p>
        <div className="grid gap-8 lg:grid-cols-[1.15fr_1fr] lg:gap-12">
          {/* Composer */}
          <div>
            <h2 className="heading-display mb-3 text-2xl text-gold md:text-4xl">
              Say it in one line. <span className="text-sun">Someone local answers.</span>
            </h2>
            <p className="mb-6 max-w-md text-sm leading-relaxed text-ash">
              Type what you need, pick what you&apos;ll give back, and you&apos;re 30 seconds from
              live on the board. Photos and detail come next — or skip them entirely.
            </p>
            <form onSubmit={submit} className="vessel rounded-lg p-4 sm:p-5">
              <label
                htmlFor="quick-post-title"
                className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.18em] text-ash"
              >
                What do you need?
              </label>
              <input
                id="quick-post-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={120}
                placeholder="e.g. Help moving a fridge this weekend"
                className="w-full rounded border border-line bg-inset px-3 py-2.5 text-base text-parchment placeholder:text-ash/60 focus:border-sun/50 focus:outline-none"
              />
              <p className="mb-1.5 mt-4 block font-mono text-[11px] uppercase tracking-[0.18em] text-ash">
                In return I can offer
              </p>
              <div className="flex flex-wrap gap-2" role="group" aria-label="What you can offer">
                {OFFER_CHOICES.map(({ value, label, icon: Icon }) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={offerType === value}
                    onClick={() => setOfferType(value)}
                    className={cn(
                      "inline-flex min-h-[40px] items-center gap-1.5 rounded border px-3 py-1.5 text-sm transition-colors",
                      offerType === value
                        ? "border-sun bg-sun/10 text-gold"
                        : "border-line text-ash hover:border-sun/40 hover:text-parchment"
                    )}
                  >
                    <Icon className="h-4 w-4" /> {label}
                  </button>
                ))}
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <Button type="submit" size="lg" className="min-h-[44px]">
                  <Radio className="mr-2 h-4 w-4" /> Post this need
                </Button>
                <Link
                  href="/needs"
                  className="inline-flex items-center gap-1 text-sm text-ash underline-offset-2 transition-colors hover:text-gold hover:underline"
                >
                  or browse the board <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <p className="mt-3 text-[11px] leading-snug text-ash/80">
                Free, no commissions. You&apos;ll confirm the details before anything goes live.
              </p>
            </form>
          </div>

          {/* Fresh on the board */}
          <div className="lg:border-l lg:border-line/50 lg:pl-12">
            <div className="mb-4 flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-ok" />
              </span>
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-ash">
                Fresh on the board
              </p>
            </div>
            {freshNeeds.length > 0 ? (
              <ul className="space-y-2.5">
                {freshNeeds.map((need) => (
                  <li key={need.id}>
                    <Link
                      href={`/needs/${need.id}`}
                      className="group block rounded border border-line bg-inset/40 px-3.5 py-3 transition-colors hover:border-sun/40"
                    >
                      <p className="line-clamp-1 text-sm font-medium text-parchment transition-colors group-hover:text-gold">
                        {need.title}
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-ash">
                        {need.locationName && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3" /> {need.locationName}
                          </span>
                        )}
                        <span>{OFFER_LABELS[need.offerType] ?? "open to offers"}</span>
                        {need.urgency >= 7 && <span className="font-medium text-bad">urgent</span>}
                        <span>{timeAgo(need.createdAt)}</span>
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="rounded border border-dashed border-line px-4 py-6 text-center">
                <p className="text-sm text-parchment">The board is quiet right now.</p>
                <p className="mt-1 text-xs leading-relaxed text-ash">
                  Be the first signal on the Central Coast — early posts get the most attention.
                </p>
              </div>
            )}
            <Link
              href="/needs"
              className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-sun underline-offset-2 hover:underline"
            >
              Browse all needs <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
