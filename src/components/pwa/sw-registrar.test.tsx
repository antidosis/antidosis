import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ServiceWorkerRegistrar } from "./sw-registrar";

const register = vi.fn().mockResolvedValue({});

beforeEach(() => {
  register.mockClear();
  Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
  Object.defineProperty(window.navigator, "serviceWorker", {
    value: { register },
    configurable: true,
  });
});

afterEach(() => vi.restoreAllMocks());

describe("ServiceWorkerRegistrar", () => {
  it("registers /sw.js unconditionally on mount", () => {
    render(<ServiceWorkerRegistrar />);
    expect(register).toHaveBeenCalledWith("/sw.js");
  });

  it("registers even when the install banner was dismissed (installability must not depend on UI state)", () => {
    localStorage.setItem("antidosis-install-dismissed", String(Date.now()));
    render(<ServiceWorkerRegistrar />);
    expect(register).toHaveBeenCalledWith("/sw.js");
    localStorage.clear();
  });

  it("no-ops when service workers are unsupported", () => {
    Object.defineProperty(window.navigator, "serviceWorker", {
      value: undefined,
      configurable: true,
    });
    // "serviceWorker" in navigator is still true after defineProperty with
    // undefined — delete instead for a faithful unsupported environment.
    delete (window.navigator as unknown as Record<string, unknown>).serviceWorker;
    render(<ServiceWorkerRegistrar />);
    expect(register).not.toHaveBeenCalled();
  });
});
