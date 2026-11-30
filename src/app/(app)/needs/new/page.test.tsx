import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import CreateNeedPage from "./page";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-1" } } }),
    },
  }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation((url: string) => {
      if (typeof url === "string" && url.startsWith("/api/v1/profiles/me")) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({ mobileVerified: true, mobile: "0412345678", mobileVerifiedAt: null }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    })
  );
});

function postButton() {
  return screen.getByRole("button", { name: /Post need/i });
}

describe("CreateNeedPage value and detail fields", () => {
  it("shows the optional assumed and estimated value inputs in quick mode", async () => {
    render(<CreateNeedPage />);

    expect(screen.getByLabelText(/Assumed value \(\$\)/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Estimated value \(\$\)/i)).toBeInTheDocument();
    expect(screen.getByText(/place a fair value on what you're asking for/i)).toBeInTheDocument();
    expect(
      screen.getByText(/keeps exchanges fair and helps with tax-time records/i)
    ).toBeInTheDocument();
    // Detailed-only sections stay hidden in quick mode
    expect(screen.queryByText("Details that convert")).not.toBeInTheDocument();
  });

  it("detailed mode reveals the conversion section with honest copy and day chips", async () => {
    render(<CreateNeedPage />);
    fireEvent.click(screen.getByRole("button", { name: /Detailed post/i }));

    expect(await screen.findByText("Details that convert")).toBeInTheDocument();
    expect(
      screen.getByText(/posts that spell out days, timeframes and value get noticeably more/i)
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Preferred timeframe/i)).toBeInTheDocument();

    const mon = screen.getByRole("button", { name: "Mon" });
    const sat = screen.getByRole("button", { name: "Sat" });
    expect(mon).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(mon);
    fireEvent.click(sat);
    expect(mon).toHaveAttribute("aria-pressed", "true");
    expect(sat).toHaveAttribute("aria-pressed", "true");
    // Toggling off works too
    fireEvent.click(mon);
    expect(mon).toHaveAttribute("aria-pressed", "false");
  });

  it("keeps the essentials visually first — value inputs sit inside the need and offer sections", async () => {
    render(<CreateNeedPage />);
    const needSection = screen.getByText("What do you need?").closest("section");
    const offerSection = screen.getByText("What can you offer?").closest("section");
    expect(needSection?.contains(screen.getByLabelText(/Assumed value/i))).toBe(true);
    expect(offerSection?.contains(screen.getByLabelText(/Estimated value/i))).toBe(true);
  });
});

describe("CreateNeedPage regulated-work declaration", () => {
  it("does not show the declaration for ordinary needs", async () => {
    render(<CreateNeedPage />);
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Help moving a sofa this weekend" },
    });
    await waitFor(() => expect(postButton()).toBeEnabled());
    expect(screen.queryByText(/Regulated work — declaration required/i)).not.toBeInTheDocument();
  });

  it("shows the declaration and blocks submit until ticked for regulated work", async () => {
    render(<CreateNeedPage />);
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Need a babysitter this Friday night" },
    });

    expect(await screen.findByText(/Regulated work — declaration required/i)).toBeInTheDocument();
    expect(postButton()).toBeDisabled();

    fireEvent.click(screen.getByRole("checkbox", { name: /I declare that I hold/i }));
    await waitFor(() => expect(postButton()).toBeEnabled());
  });

  it("resets the tick when the need stops being regulated", async () => {
    render(<CreateNeedPage />);
    const title = screen.getByLabelText("Title");

    fireEvent.change(title, { target: { value: "Need a babysitter this Friday" } });
    fireEvent.click(await screen.findByRole("checkbox", { name: /I declare that I hold/i }));
    await waitFor(() => expect(postButton()).toBeEnabled());

    fireEvent.change(title, { target: { value: "Help moving a sofa" } });
    expect(screen.queryByText(/Regulated work — declaration required/i)).not.toBeInTheDocument();

    fireEvent.change(title, { target: { value: "Need a babysitter again" } });
    expect(await screen.findByText(/Regulated work — declaration required/i)).toBeInTheDocument();
    // a fresh declaration is required — the earlier tick did not carry over
    expect(postButton()).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: /I declare that I hold/i }));
    await waitFor(() => expect(postButton()).toBeEnabled());
  });
});
