import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { UpdateNudge } from "./update-nudge";

const mockFetch = vi.fn();

function serverVersion(version: string) {
  mockFetch.mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({ version }),
  });
}

async function tick(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", mockFetch);
  mockFetch.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("UpdateNudge", () => {
  it("stays hidden while the server runs the same version", async () => {
    serverVersion("abc123");
    render(<UpdateNudge currentVersion="abc123" />);
    await tick(15000);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/New version available/i)).not.toBeInTheDocument();
  });

  it("appears when the server reports a newer build", async () => {
    serverVersion("def456");
    render(<UpdateNudge currentVersion="abc123" />);
    await tick(15000);
    expect(screen.getByText(/New version available/i)).toBeInTheDocument();
  });

  it("never nags in local dev builds", async () => {
    serverVersion("def456");
    render(<UpdateNudge currentVersion="dev" />);
    await tick(20000);
    expect(mockFetch).not.toHaveBeenCalled();
    expect(screen.queryByText(/New version available/i)).not.toBeInTheDocument();
  });

  it("ignores a dev response from the server", async () => {
    serverVersion("dev");
    render(<UpdateNudge currentVersion="abc123" />);
    await tick(15000);
    expect(screen.queryByText(/New version available/i)).not.toBeInTheDocument();
  });

  it("refresh button invokes the reload handler", async () => {
    serverVersion("def456");
    const onReload = vi.fn();
    render(<UpdateNudge currentVersion="abc123" onReload={onReload} />);
    await tick(15000);
    fireEvent.click(screen.getByRole("button", { name: /Refresh/i }));
    expect(onReload).toHaveBeenCalled();
  });

  it("dismiss hides the nudge for the session", async () => {
    serverVersion("def456");
    render(<UpdateNudge currentVersion="abc123" />);
    await tick(15000);
    fireEvent.click(screen.getByRole("button", { name: /Dismiss update notice/i }));
    expect(screen.queryByText(/New version available/i)).not.toBeInTheDocument();
  });

  it("re-checks when the app returns to the foreground", async () => {
    serverVersion("abc123");
    render(<UpdateNudge currentVersion="abc123" intervalMs={60000} />);
    await tick(10);
    expect(mockFetch).toHaveBeenCalledTimes(0); // initial check hasn't fired yet

    // A deploy happens while the app is suspended…
    serverVersion("def456");
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/New version available/i)).toBeInTheDocument();
  });

  it("polls on the interval", async () => {
    serverVersion("abc123");
    render(<UpdateNudge currentVersion="abc123" intervalMs={60000} />);
    await tick(15000);
    expect(mockFetch).toHaveBeenCalledTimes(1); // initial check
    await tick(60000);
    expect(mockFetch).toHaveBeenCalledTimes(2); // first interval
  });

  it("survives fetch failures quietly", async () => {
    mockFetch.mockRejectedValue(new Error("offline"));
    render(<UpdateNudge currentVersion="abc123" />);
    await tick(15000);
    expect(screen.queryByText(/New version available/i)).not.toBeInTheDocument();
  });
});
