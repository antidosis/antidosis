"use client";

import { ShieldAlert } from "lucide-react";

import { professionDisplayLabel } from "@/lib/professions";
import {
  REGULATED_DECLARATION_TICK,
  regulatedDeclarationSummary,
  type RegulatedWorkMatch,
} from "@/lib/regulated-work";

interface RegulatedDeclarationProps {
  work: RegulatedWorkMatch;
  declared: boolean;
  onDeclaredChange: (declared: boolean) => void;
}

/**
 * Informed-consent layer for regulated work (children / vulnerable people).
 * Shown before submit when the need's title or skills name a regulated
 * profession; the post button stays disabled until the declaration is ticked.
 * Nothing new is stored server-side — the server-side credential gate is the
 * enforcement, this is the member's explicit acknowledgement.
 */
export function RegulatedDeclaration({
  work,
  declared,
  onDeclaredChange,
}: RegulatedDeclarationProps) {
  const professionLabel = professionDisplayLabel(work.profession);
  return (
    <section
      aria-label="Regulated work declaration"
      className="rounded-lg border border-alert/40 bg-alert/[0.06] p-5 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-alert" />
        <div className="min-w-0">
          <h2 className="text-base font-medium text-gold">Regulated work — declaration required</h2>
          <p className="mt-1 text-sm leading-relaxed text-ash">
            {regulatedDeclarationSummary(professionLabel, work.requirement)}
          </p>
          <p className="mt-2 text-sm leading-relaxed text-ash">
            You can add the credential in Dashboard → Profile → Trust &amp; ID; we review documents
            within a day.
          </p>
          <label className="mt-4 flex min-h-11 cursor-pointer items-start gap-3 rounded border border-alert/30 bg-surface/60 p-3">
            <input
              type="checkbox"
              checked={declared}
              onChange={(event) => onDeclaredChange(event.target.checked)}
              className="mt-1 h-4 w-4 accent-[var(--c-alert)]"
            />
            <span className="text-sm leading-relaxed text-parchment">
              {REGULATED_DECLARATION_TICK}
            </span>
          </label>
        </div>
      </div>
    </section>
  );
}
