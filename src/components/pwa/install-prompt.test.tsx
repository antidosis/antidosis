import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { InstallPrompt } from "./install-prompt";

const CHROME_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36";
const IOS_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";

function setUA(ua: string) {
  Object.defineProperty(window.navigator, "userAgent", { value: ua, configurable: true });
}

function setInstalledApps(apps: { platform: string }[] | null) {
  Object.defineProperty(window.navigator, "getInstalledRelatedApps", {
    value: apps === null ? undefined : vi.fn().mockResolvedValue(apps),
    configurable: true,
  });
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  setUA(CHROME_UA);
  setInstalledApps([]);
  Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
  Object.defineProperty(window.navigator, "serviceWorker", {
    value: { register: vi.fn().mockResolvedValue({}) },
    configurable: true,
  });
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("InstallPrompt", () => {
  it("falls back to menu instructions on mobile when Chrome withholds the event", async () => {
    render(<InstallPrompt />);

    // No beforeinstallprompt — Chrome's first-visit behaviour.
    await advance(6000);
    expect(screen.getByText(/Install antidosis as an app/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Add to Home screen/i).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /^Install$/i })).not.toBeInTheDocument();
  });

  it("detects the app via the shared-storage flag even when the API is empty", async () => {
    localStorage.setItem("antidosis-has-app", "1");
    setInstalledApps([]); // getInstalledRelatedApps hasn't re-synced yet
    render(<InstallPrompt />);

    await advance(3000);
    expect(screen.getByText(/You've already got the app/i)).toBeInTheDocument();
    // …and the install fallback must not override it later
    await advance(5000);
    expect(screen.queryByText(/Add to Home screen/i)).not.toBeInTheDocument();
  });

  it("stamps the shared-storage flag when running inside the installed app", async () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === "(display-mode: standalone)",
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })) as unknown as typeof window.matchMedia;
    render(<InstallPrompt />);

    await advance(10000);
    expect(localStorage.getItem("antidosis-has-app")).toBe("1");
    expect(screen.queryByText(/already got the app/i)).not.toBeInTheDocument();
  });

  it("upgrades the fallback to a native Install button when the event arrives late", async () => {
    render(<InstallPrompt />);
    await advance(6000);

    const event = new Event("beforeinstallprompt") as Event & {
      prompt: () => Promise<void>;
      userChoice: Promise<{ outcome: string }>;
    };
    event.prompt = vi.fn().mockResolvedValue(undefined);
    event.userChoice = Promise.resolve({ outcome: "accepted" });
    await act(async () => {
      window.dispatchEvent(event);
    });

    expect(screen.getByRole("button", { name: /^Install$/i })).toBeInTheDocument();
  });

  it("shows the install banner when Chrome fires beforeinstallprompt", async () => {
    render(<InstallPrompt />);

    const event = new Event("beforeinstallprompt") as Event & {
      prompt: () => Promise<void>;
      userChoice: Promise<{ outcome: string }>;
    };
    event.prompt = vi.fn().mockResolvedValue(undefined);
    event.userChoice = Promise.resolve({ outcome: "accepted" });
    await act(async () => {
      window.dispatchEvent(event);
    });

    expect(screen.getByText(/Install antidosis as an app/i)).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /^Install$/i }));
    });
    expect(event.prompt).toHaveBeenCalled();
  });

  it("shows Add to Home Screen instructions on iOS after a beat", async () => {
    setUA(IOS_UA);
    render(<InstallPrompt />);

    await advance(4000);
    expect(screen.getByText(/Install antidosis as an app/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "How" }));
    expect(screen.getByText(/Add to Home Screen/i)).toBeInTheDocument();
  });

  it("tells in-app browser users to escape to a real browser", async () => {
    setUA(`${CHROME_UA} Instagram 300.0.0.0.0`);
    render(<InstallPrompt />);

    await advance(2500);
    expect(screen.getByText(/Open in your browser to install/i)).toBeInTheDocument();
  });

  it("nudges towards the home-screen app when the PWA is already installed", async () => {
    setInstalledApps([{ platform: "webapp" }]);
    render(<InstallPrompt />);

    await advance(3000);
    expect(screen.getByText(/You've already got the app/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Install$/i })).not.toBeInTheDocument();
  });

  it("stays hidden inside the installed app (standalone mode)", async () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === "(display-mode: standalone)",
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })) as unknown as typeof window.matchMedia;
    setInstalledApps([{ platform: "webapp" }]);
    render(<InstallPrompt />);

    await advance(10000);
    expect(screen.queryByText(/already got the app/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Install antidosis/i)).not.toBeInTheDocument();
  });

  it("stays hidden for a week after dismissal", async () => {
    localStorage.setItem("antidosis-install-dismissed", String(Date.now()));
    setInstalledApps([{ platform: "webapp" }]);
    render(<InstallPrompt />);

    await advance(10000);
    expect(screen.queryByText(/already got the app/i)).not.toBeInTheDocument();
  });

  it("dismissing writes the suppression key", async () => {
    setInstalledApps([{ platform: "webapp" }]);
    render(<InstallPrompt />);

    await advance(3000);
    fireEvent.click(screen.getByRole("button", { name: /Dismiss install prompt/i }));
    expect(screen.queryByText(/already got the app/i)).not.toBeInTheDocument();
    expect(Number(localStorage.getItem("antidosis-install-dismissed"))).toBeGreaterThan(0);
  });
});
