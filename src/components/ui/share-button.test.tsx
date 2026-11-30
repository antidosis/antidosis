import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";

import { ShareButton } from "./share-button";

const mockToast = vi.fn();

vi.mock("@/components/ui/toast", () => ({
  useToast: () => ({ toast: mockToast }),
}));

const writeText = vi.fn().mockResolvedValue(undefined);

describe("ShareButton", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window.navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    Object.defineProperty(window.navigator, "share", {
      value: undefined,
      configurable: true,
    });
  });

  it("renders a share button", () => {
    render(<ShareButton url="https://antidosis.com/pros/abc" />);
    expect(screen.getByRole("button", { name: "Share" })).toBeInTheDocument();
  });

  it("copies the link when the native share sheet is unavailable", async () => {
    render(<ShareButton url="https://antidosis.com/pros/abc" />);
    fireEvent.click(screen.getByRole("button", { name: "Share" }));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith("https://antidosis.com/pros/abc");
    });
    expect(mockToast).toHaveBeenCalledWith("Link copied to clipboard", "success");
  });

  it("uses the native share sheet when available", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(window.navigator, "share", { value: share, configurable: true });

    render(
      <ShareButton
        url="https://antidosis.com/pros/abc"
        title="A business on the Antidosis directory"
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Share" }));

    await waitFor(() => {
      expect(share).toHaveBeenCalledWith({
        title: "A business on the Antidosis directory",
        text: undefined,
        url: "https://antidosis.com/pros/abc",
      });
    });
    expect(writeText).not.toHaveBeenCalled();
  });

  it("stays quiet when the user cancels the native share sheet", async () => {
    const share = vi.fn().mockRejectedValue(new DOMException("cancelled", "AbortError"));
    Object.defineProperty(window.navigator, "share", { value: share, configurable: true });

    render(<ShareButton url="https://antidosis.com/pros/abc" />);
    fireEvent.click(screen.getByRole("button", { name: "Share" }));

    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(mockToast).not.toHaveBeenCalled();
    expect(writeText).not.toHaveBeenCalled();
  });
});
