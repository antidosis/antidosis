"use client";

import { useEffect, useRef, useState } from "react";

import { AppWindow, Download, ExternalLink, Radio, Share, X } from "lucide-react";

const DISMISS_KEY = "antidosis-install-dismissed";
const DISMISS_MS = 7 * 24 * 60 * 60 * 1000;
/** Written when the site runs inside the installed PWA. WebAPKs share
 *  localStorage with the browser profile, so browser tabs can read it —
 *  a reliable installed-signal even when getInstalledRelatedApps() hasn't
 *  caught up with a manifest change (WebAPK re-sync can take days). */
const HAS_APP_KEY = "antidosis-has-app";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type PromptMode = "install" | "ios" | "webview" | "open-app";

function dismissedRecently(): boolean {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY) || 0);
    return Date.now() - at < DISMISS_MS;
  } catch {
    return false;
  }
}

function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function isMobile(): boolean {
  if (typeof navigator === "undefined") return false;
  return /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent);
}

/** In-app browsers (Facebook, Instagram, TikTok…) block installs entirely. */
function isInAppWebView(): boolean {
  if (typeof navigator === "undefined") return false;
  return /FBAN|FBAV|Instagram|TikTok|musical_ly|Line\/|TwitterAndroid|Snapchat/i.test(
    navigator.userAgent
  );
}

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

/** True when this device already has the PWA installed (browser context). */
async function hasInstalledApp(): Promise<boolean> {
  try {
    if (localStorage.getItem(HAS_APP_KEY) === "1") return true;
  } catch {
    // private mode — fall through to the API
  }
  try {
    const nav = navigator as unknown as {
      getInstalledRelatedApps?: () => Promise<{ platform: string }[]>;
    };
    if (!nav.getInstalledRelatedApps) return false;
    const apps = await nav.getInstalledRelatedApps();
    return apps.some((app) => app.platform === "webapp");
  } catch {
    return false;
  }
}

/**
 * PWA install prompt with four modes:
 * - install: Chrome/Edge fire `beforeinstallprompt` (replayed on tap). Chrome
 *   often skips the event on a first visit (service worker not yet active) or
 *   entirely in some contexts — mobile users then get the manual ⋮-menu
 *   instructions instead, so the banner always appears.
 * - ios: Safari never fires it — short "Add to Home Screen" instructions.
 * - webview: in-app browsers can't install — point at the real browser.
 * - open-app: the PWA is already installed but the member is in a browser
 *   tab — nudge them to the home-screen app.
 * Dismissals are remembered for a week. Never shows inside the installed app.
 */
export function InstallPrompt() {
  const [mode, setMode] = useState<PromptMode | null>(null);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosHelp, setShowIosHelp] = useState(false);
  const [visible, setVisible] = useState(false);
  const modeRef = useRef<PromptMode | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !window.isSecureContext) return;

    // Inside the installed app: stamp the shared-storage flag so browser
    // tabs on this device know the app exists, then stay quiet.
    if (isStandalone()) {
      try {
        localStorage.setItem(HAS_APP_KEY, "1");
      } catch {
        // private mode
      }
      return;
    }

    if (dismissedRecently()) return;

    const show = (next: PromptMode) => {
      if (modeRef.current) return;
      modeRef.current = next;
      setMode(next);
      setVisible(true);
    };

    // In-app browsers block installs — tell people how to escape them.
    if (isInAppWebView()) {
      const t = setTimeout(() => show("webview"), 2500);
      return () => clearTimeout(t);
    }

    if (!("serviceWorker" in navigator)) return;

    // SW registration lives in ServiceWorkerRegistrar (always mounted) —
    // installability must never depend on this banner's UI state.

    let cancelled = false;
    let installed = false;
    const timers: ReturnType<typeof setTimeout>[] = [];

    // Already installed? Nudge towards the app instead of the install banner.
    hasInstalledApp().then((result) => {
      if (cancelled) return;
      installed = result;
      if (installed) timers.push(setTimeout(() => show("open-app"), 3000));
    });

    if (isIos()) {
      // iOS has no beforeinstallprompt — show instructions after a beat.
      timers.push(setTimeout(() => show("ios"), 4000));
      return () => {
        cancelled = true;
        timers.forEach(clearTimeout);
      };
    }

    function onBeforeInstall(e: Event) {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      show("install");
    }
    window.addEventListener("beforeinstallprompt", onBeforeInstall);

    // Chrome frequently withholds beforeinstallprompt (first visit, SW still
    // activating, heuristics). Mobile users get manual instructions instead —
    // if the native event arrives later the button upgrades in place.
    if (isMobile()) {
      timers.push(
        setTimeout(() => {
          if (!installed) show("install");
        }, 6000)
      );
    }

    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
    };
  }, []);

  function dismiss() {
    setVisible(false);
    setShowIosHelp(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // private mode — banner simply won't persist
    }
  }

  async function install() {
    if (!deferred) return;
    await deferred.prompt();
    const choice = await deferred.userChoice;
    setDeferred(null);
    if (choice.outcome === "accepted") {
      setVisible(false);
    } else {
      dismiss();
    }
  }

  if (!visible || !mode) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-[70] flex justify-center px-3 pb-3">
      <div className="flex w-full max-w-md items-center gap-3 border border-sun/30 bg-raise/95 p-3.5 shadow-[0_8px_40px_rgba(0,0,0,0.6)] backdrop-blur">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded border border-sun/30 bg-sun/10">
          {mode === "open-app" ? (
            <AppWindow className="h-5 w-5 text-sun" />
          ) : mode === "webview" ? (
            <ExternalLink className="h-5 w-5 text-sun" />
          ) : (
            <Radio className="h-5 w-5 text-sun" />
          )}
        </div>

        {mode === "webview" ? (
          <div className="min-w-0 flex-1 text-xs text-parchment">
            <p className="text-gold">Open in your browser to install</p>
            <p className="mt-1 text-ash">
              You&apos;re in an in-app browser. Tap the <span className="text-parchment">⋯</span> or
              Share menu and choose{" "}
              <span className="text-parchment">&ldquo;Open in Safari/Chrome&rdquo;</span> — then
              install Antidosis from there.
            </p>
          </div>
        ) : mode === "open-app" ? (
          <div className="min-w-0 flex-1 text-xs text-parchment">
            <p className="text-gold">You&apos;ve already got the app</p>
            <p className="mt-1 text-ash">
              Antidosis is on your home screen — open it from there for the full-screen experience.
            </p>
          </div>
        ) : mode === "ios" && showIosHelp ? (
          <div className="min-w-0 flex-1 text-xs text-parchment">
            <p className="flex items-center gap-1.5 text-gold">
              <Share className="h-3.5 w-3.5" /> Install on your iPhone or iPad
            </p>
            <p className="mt-1 text-ash">
              Tap the Share button in Safari, then scroll and tap{" "}
              <span className="text-parchment">&ldquo;Add to Home Screen&rdquo;</span>.
            </p>
          </div>
        ) : mode === "install" && !deferred ? (
          <div className="min-w-0 flex-1 text-xs text-parchment">
            <p className="text-gold">Install antidosis as an app</p>
            <p className="mt-1 text-ash">
              In Chrome: <span className="text-parchment">⋮</span> →{" "}
              <span className="text-parchment">&ldquo;Install app&rdquo;</span> or{" "}
              <span className="text-parchment">&ldquo;Add to Home screen&rdquo;</span> (newer
              versions: <span className="text-parchment">Share</span> →{" "}
              <span className="text-parchment">&ldquo;Add to Home screen&rdquo;</span>). Already
              installed? Just open Antidosis from your home screen.
            </p>
          </div>
        ) : (
          <div className="min-w-0 flex-1">
            <p className="text-sm text-gold">Install antidosis as an app</p>
            <p className="text-[11px] text-ash">
              One tap from your home screen — no app store needed.
            </p>
          </div>
        )}

        <div className="flex shrink-0 items-center gap-1.5">
          {mode === "ios" && !showIosHelp ? (
            <button
              onClick={() => setShowIosHelp(true)}
              className="rounded bg-sun px-3 py-1.5 text-xs font-medium text-void transition-colors hover:bg-sunhi"
            >
              How
            </button>
          ) : mode === "install" && deferred ? (
            <button
              onClick={install}
              className="flex items-center gap-1.5 rounded bg-sun px-3 py-1.5 text-xs font-medium text-void transition-colors hover:bg-sunhi"
            >
              <Download className="h-3.5 w-3.5" /> Install
            </button>
          ) : null}
          <button
            onClick={dismiss}
            aria-label="Dismiss install prompt"
            className="rounded p-1.5 text-ash transition-colors hover:text-gold"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
