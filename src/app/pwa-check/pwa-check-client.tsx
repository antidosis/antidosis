"use client";

import { useEffect, useState } from "react";

import { CheckCircle2, Loader2, XCircle } from "lucide-react";

interface Check {
  label: string;
  status: "pass" | "fail" | "pending";
  detail: string;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}

function isInAppWebView(): boolean {
  return /FBAN|FBAV|Instagram|TikTok|musical_ly|Line\/|TwitterAndroid|Snapchat/i.test(
    navigator.userAgent
  );
}

/**
 * On-device PWA diagnostics. Open this page on the phone in question and
 * every installability requirement reports pass/fail live — no guessing at
 * what Chrome is doing. Not linked anywhere; noindexed.
 */
export function PwaCheckClient() {
  const [checks, setChecks] = useState<Check[]>([]);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const results: Check[] = [];
    const push = (check: Check) => {
      results.push(check);
      setChecks([...results]);
    };

    push({
      label: "Secure context (HTTPS)",
      status: window.isSecureContext ? "pass" : "fail",
      detail: window.isSecureContext ? "yes" : "page is not a secure context",
    });

    push({
      label: "In-app browser (Facebook/Instagram/etc.)",
      status: isInAppWebView() ? "fail" : "pass",
      detail: isInAppWebView()
        ? "installs are blocked here — open in Chrome/Safari"
        : "no — a real browser",
    });

    push({
      label: "Display mode",
      status: "pass",
      detail: window.matchMedia("(display-mode: standalone)").matches
        ? "standalone (running inside the installed app)"
        : "browser tab",
    });

    try {
      const dismissed = Number(localStorage.getItem("antidosis-install-dismissed") || 0);
      const dismissedActive = Date.now() - dismissed < 7 * 24 * 60 * 60 * 1000;
      push({
        label: "Install banner dismissed in the last 7 days",
        status: dismissedActive ? "fail" : "pass",
        detail: dismissedActive ? "banner suppressed — this does NOT affect the Chrome menu" : "no",
      });
    } catch {
      push({ label: "Local storage readable", status: "fail", detail: "blocked (private mode?)" });
    }

    // Service worker — the make-or-break requirement.
    if (!("serviceWorker" in navigator)) {
      push({ label: "Service worker support", status: "fail", detail: "not supported here" });
    } else {
      navigator.serviceWorker
        .register("/sw.js")
        .then(async (reg) => {
          const state = reg.active
            ? "active"
            : reg.waiting
              ? "waiting"
              : reg.installing
                ? "installing"
                : "registered";
          push({
            label: "Service worker registration",
            status: "pass",
            detail: `${state} · scope ${reg.scope}`,
          });
          const controller = navigator.serviceWorker.controller;
          push({
            label: "Service worker controlling this page",
            status: controller ? "pass" : "pending",
            detail: controller
              ? "yes"
              : "not yet — reload the page once (normal on first registration)",
          });
        })
        .catch((err: unknown) => {
          push({
            label: "Service worker registration",
            status: "fail",
            detail: `registration failed: ${err instanceof Error ? err.message : String(err)}`,
          });
        });
    }

    // Manifest — fetched and validated the way Chrome does.
    fetch("/manifest.json")
      .then((res) => res.json())
      .then((manifest: Record<string, unknown>) => {
        const icons = Array.isArray(manifest.icons) ? (manifest.icons as { sizes?: string }[]) : [];
        const has192 = icons.some((i) => i.sizes === "192x192");
        const has512 = icons.some((i) => i.sizes === "512x512");
        const displayOk = manifest.display === "standalone" || manifest.display === "fullscreen";
        const ok =
          Boolean(manifest.name) && Boolean(manifest.start_url) && displayOk && has192 && has512;
        push({
          label: "Manifest installable (name, start_url, display, 192+512 icons)",
          status: ok ? "pass" : "fail",
          detail: ok
            ? "all required fields present"
            : `name:${Boolean(manifest.name)} start_url:${Boolean(manifest.start_url)} display:${String(manifest.display)} 192:${has192} 512:${has512}`,
        });
      })
      .catch(() => {
        push({ label: "Manifest fetch", status: "fail", detail: "/manifest.json failed to load" });
      });

    // Installed-app detection.
    const nav = navigator as unknown as {
      getInstalledRelatedApps?: () => Promise<{ platform: string; id?: string }[]>;
    };
    if (nav.getInstalledRelatedApps) {
      nav
        .getInstalledRelatedApps()
        .then((apps) => {
          push({
            label: "Installed app detected by Chrome",
            status: apps.length > 0 ? "pass" : "pending",
            detail:
              apps.length > 0
                ? apps.map((a) => a.platform).join(", ")
                : "none detected (fine if the app isn't installed)",
          });
        })
        .catch(() => {});
    }

    // The native prompt event — listened for live.
    function onBeforeInstall(e: Event) {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
      setChecks((current) => [
        ...current.filter((c) => c.label !== "Chrome install event (beforeinstallprompt)"),
        {
          label: "Chrome install event (beforeinstallprompt)",
          status: "pass",
          detail: "fired — the native Install button below works",
        },
      ]);
    }
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    const timer = setTimeout(() => {
      setChecks((current) =>
        current.some((c) => c.label === "Chrome install event (beforeinstallprompt)")
          ? current
          : [
              ...current,
              {
                label: "Chrome install event (beforeinstallprompt)",
                status: "pending",
                detail:
                  "not fired (yet) — Chrome often skips it on first visits; the ⋮ menu entry is what matters",
              },
            ]
      );
    }, 8000);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      clearTimeout(timer);
    };
  }, []);

  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <p className="font-mono text-xs text-ash">» DIAGNOSTICS</p>
      <h1 className="heading-display mb-2 mt-2 text-3xl text-gold">PWA install check</h1>
      <p className="mb-8 text-sm text-ash">
        Every requirement Chrome needs before it offers &ldquo;Install app&rdquo;, checked live on
        this device. Reload once if the service worker rows say &ldquo;not yet&rdquo;.
      </p>

      <ul className="space-y-2.5">
        {checks.map((check) => (
          <li
            key={check.label}
            className="flex items-start gap-3 rounded border border-line bg-inset/40 px-3.5 py-3"
          >
            {check.status === "pass" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
            ) : check.status === "fail" ? (
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-bad" />
            ) : (
              <Loader2 className="mt-0.5 h-4 w-4 shrink-0 text-ash" />
            )}
            <div className="min-w-0">
              <p className="text-sm text-parchment">{check.label}</p>
              <p className="mt-0.5 break-words text-xs text-ash">{check.detail}</p>
            </div>
          </li>
        ))}
      </ul>

      {installEvent && (
        <button
          onClick={() => installEvent.prompt()}
          className="mt-6 w-full rounded bg-sun px-4 py-3 text-sm font-medium text-void transition-colors hover:bg-sunhi"
        >
          Test the native install prompt
        </button>
      )}

      <div className="mt-8 rounded border border-line/60 p-4 text-xs leading-relaxed text-ash">
        <p className="mb-1 font-medium text-parchment">Where the install entry lives in Chrome</p>
        <p>
          ⋮ menu → <span className="text-parchment">Install app</span> (appears once the service
          worker rows above pass), or <span className="text-parchment">Share</span> →{" "}
          <span className="text-parchment">Add to Home screen</span>. If the app is already
          installed, Chrome hides both — open Antidosis from the home screen instead.
        </p>
      </div>
    </div>
  );
}
