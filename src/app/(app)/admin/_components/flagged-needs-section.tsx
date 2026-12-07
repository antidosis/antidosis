"use client";

import { useState } from "react";

import { EyeOff, Loader2, ShieldCheck, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useApi } from "@/lib/swr-config";

interface FlaggedNeed {
  id: string;
  title: string;
  description: string;
  moderationFlag: string | null;
  moderationFlaggedAt: string | null;
  status: string;
  needCategory: string | null;
  poster: { id: string; fullName: string | null; email: string };
}

export function FlaggedNeedsSection() {
  const { data, isLoading, mutate } = useApi<{ flagged: FlaggedNeed[] }>(
    "/api/v1/admin/flagged-needs"
  );
  const [busyId, setBusyId] = useState<string | null>(null);

  async function decide(needId: string, action: "clear" | "remove") {
    setBusyId(needId);
    try {
      const res = await fetch(`/api/v1/admin/needs/${needId}/moderation`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (res.ok) await mutate();
    } finally {
      setBusyId(null);
    }
  }

  const flagged = data?.flagged ?? [];

  return (
    <section>
      <div className="mb-4 flex items-center gap-2">
        <EyeOff className="h-5 w-5 text-alert" />
        <h2 className="text-lg font-medium text-gold">Quarantined posts</h2>
        <span className="text-xs text-ash">
          auto-flagged by content screening — hidden from the public list until reviewed
        </span>
      </div>

      {isLoading ? (
        <p className="text-sm text-ash">Loading…</p>
      ) : flagged.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-ash">
          <ShieldCheck className="h-4 w-4 text-ok" /> Nothing in the quarantine queue.
        </p>
      ) : (
        <ul className="space-y-3">
          {flagged.map((need) => (
            <li key={need.id} className="rounded-lg border border-alert/25 bg-surface/40 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-gold">{need.title}</p>
                  <p className="mt-1 line-clamp-2 text-xs text-ash">{need.description}</p>
                  <p className="mt-2 text-[11px] text-ash">
                    Flag: <span className="text-alert">{need.moderationFlag}</span> · Poster:{" "}
                    {need.poster.fullName ?? "—"} ({need.poster.email}) ·{" "}
                    {need.moderationFlaggedAt
                      ? new Date(need.moderationFlaggedAt).toLocaleString("en-AU")
                      : ""}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busyId === need.id}
                    onClick={() => decide(need.id, "clear")}
                  >
                    {busyId === need.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Publish
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={busyId === need.id}
                    onClick={() => decide(need.id, "remove")}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
