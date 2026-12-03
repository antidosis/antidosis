"use client";

import { useEffect, useRef, useState } from "react";

import { RefreshCw, X } from "lucide-react";

const CHECK_INTERVAL_MS = 5 * 60 * 1000;

interface UpdateNudgeProps {
  /** The version this bundle was built from — injectable for tests. */
  currentVersion?: string;
  /** Reload handler — injectable for tests. */
  onReload?: () => void;
  intervalMs?: number;
}

/**
 * "New version available" nudge for long-lived sessions. The PWA serves
 * fresh HTML on every cold start, but a phone app can stay suspended for
 * days without one — this polls /api/version (and re-checks the moment the
 * app returns to the foreground) and offers a one-tap refresh when the
 * server is running a newer build. Dismissal lasts for the session only.
 */
export function UpdateNudge({
  currentVersion = process.env.NEXT_PUBLIC_APP_VERSION ?? "dev",
  onReload = () => window.location.reload(),
  intervalMs = CHECK_INTERVAL_MS,
}: UpdateNudgeProps) {
  const [stale, setStale] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const checkingRef = useRef(false);

  useEffect(() => {
    if (currentVersion === "dev") return;

    let cancelled = false;
    async function check() {
      if (checkingRef.current) return;
      checkingRef.current = true;
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { version?: string };
        if (
          !cancelled &&
          data.version &&
          data.version !== "dev" &&
          data.version !== currentVersion
        ) {
          setStale(true);
        }
      } catch {
        // offline or transient — try again next interval
      } finally {
        checkingRef.current = false;
      }
    }

    // First check shortly after mount (delayed so it never competes with
    // page load), then on the interval and on every foregrounding.
    const initial = setTimeout(check, 15000);
    const timer = setInterval(check, intervalMs);
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearTimeout(initial);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [currentVersion, intervalMs]);

  if (!stale || dismissed) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-[80] flex justify-center px-3 pb-3">
      <div className="flex w-full max-w-md items-center gap-3 border border-ok/40 bg-raise/95 p-3.5 shadow-[0_8px_40px_rgba(0,0,0,0.6)] backdrop-blur">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-gold">New version available</p>
          <p className="text-[11px] text-ash">Refresh to get the latest improvements.</p>
        </div>
        <button
          onClick={onReload}
          className="flex shrink-0 items-center gap-1.5 rounded bg-ok px-3 py-1.5 text-xs font-medium text-void transition-colors hover:brightness-110"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
        <button
          onClick={() => setDismissed(true)}
          aria-label="Dismiss update notice"
          className="shrink-0 rounded p-1.5 text-ash transition-colors hover:text-gold"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
