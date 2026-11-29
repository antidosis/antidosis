"use client";

import { ArrowLeftRight, Check } from "lucide-react";
import type { Control, UseFormSetValue } from "react-hook-form";
import { useWatch } from "react-hook-form";

import { EXCHANGE_MODES, type ExchangeModeKey } from "@/lib/exchange-modes";
import { cn } from "@/lib/utils";

import { SectionCard } from "./section-card";
import type { ProfileFormData } from "./types";

interface AcceptedExchangesSectionProps {
  control: Control<ProfileFormData>;
  setValue: UseFormSetValue<ProfileFormData>;
  /** Marks the form dirty like any other edit, so the save strip appears. */
  onChanged: () => void;
  /** Compact chrome for the listing-identity aside — no card wrapper. */
  compact?: boolean;
}

/**
 * What a listing accepts in return — cash, goods, services, or creative deals.
 * Shown as chips on the directory card so the exchange stays reciprocal.
 */
export function AcceptedExchangesSection({
  control,
  setValue,
  onChanged,
  compact = false,
}: AcceptedExchangesSectionProps) {
  const selected = useWatch({ control, name: "acceptedExchanges" }) ?? [];

  function toggle(key: ExchangeModeKey) {
    const current: string[] = Array.isArray(selected) ? selected : [];
    const next = current.includes(key) ? current.filter((item) => item !== key) : [...current, key];
    onChanged();
    setValue("acceptedExchanges", next, { shouldDirty: true });
  }

  const chips = (
    <div className={cn("flex flex-wrap", compact ? "gap-1.5" : "gap-2")}>
      {EXCHANGE_MODES.map((mode) => {
        const active = Array.isArray(selected) && selected.includes(mode.key);
        return (
          <button
            key={mode.key}
            type="button"
            onClick={() => toggle(mode.key)}
            aria-pressed={active}
            title={mode.hint}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border transition-colors",
              compact ? "px-2.5 py-1 text-xs" : "px-3.5 py-2 text-sm",
              active
                ? "border-aero/60 bg-aero/15 text-aero"
                : "border-line bg-inset text-parchment hover:border-linehi"
            )}
          >
            {active && <Check className={compact ? "h-3 w-3" : "h-3.5 w-3.5"} />}
            {mode.label}
          </button>
        );
      })}
    </div>
  );

  if (compact) {
    return (
      <div>
        <p className="mb-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-ash">
          <ArrowLeftRight className="h-3 w-3 text-aero" /> Accepted payment & exchange
        </p>
        {chips}
        <p className="mt-2 text-[11px] leading-relaxed text-ash">
          What you&apos;ll take in return — nothing selected means &ldquo;ask me&rdquo;.
        </p>
      </div>
    );
  }

  return (
    <SectionCard
      tone="directory"
      title="Accepted payment & exchange"
      description="What you'll take in return — pick every form that applies. Shown on your directory listing so people know trades are welcome."
    >
      {chips}
      <p className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-ash">
        <ArrowLeftRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-aero" />
        Nothing selected means &ldquo;ask me&rdquo; — but listings with clear exchange options get
        noticeably more interest.
      </p>
    </SectionCard>
  );
}
