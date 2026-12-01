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

const nav = vi.hoisted(() => ({ search: "" }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));

beforeEach(() => {
  nav.search = "";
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
  it("keeps quick mode to the essentials — value inputs are detailed-only", async () => {
    render(<CreateNeedPage />);

    expect(screen.queryByLabelText(/What's your ask worth\? \(\$\)/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Value of your offer \(\$\)/i)).not.toBeInTheDocument();
  });

  it("detailed mode reveals the value inputs with plain-words helper copy", async () => {
    render(<CreateNeedPage />);
    fireEvent.click(screen.getByRole("button", { name: /Detailed post/i }));

    expect(await screen.findByLabelText(/What's your ask worth\? \(\$\)/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Value of your offer \(\$\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Your honest estimate of what this job is worth/i)).toBeInTheDocument();
    expect(screen.getByText(/it keeps the exchange fair/i)).toBeInTheDocument();
    // The detailed toggle carries the conversion flag
    expect(screen.getByText("More responses")).toBeInTheDocument();
  });

  it("value inputs sit inside the need and offer sections in detailed mode", async () => {
    render(<CreateNeedPage />);
    fireEvent.click(screen.getByRole("button", { name: /Detailed post/i }));
    await screen.findByLabelText(/ask worth/i);
    const needSection = screen.getByText("What do you need?").closest("section");
    const offerSection = screen.getByText("What can you offer?").closest("section");
    expect(needSection?.contains(screen.getByLabelText(/ask worth/i))).toBe(true);
    expect(offerSection?.contains(screen.getByLabelText(/Value of your offer/i))).toBe(true);
  });
});

describe("CreateNeedPage deep-link prefill", () => {
  it("prefills title and offer type from query params", async () => {
    nav.search = "title=Fix+my+fence&offerType=item";
    render(<CreateNeedPage />);

    await waitFor(() => expect(screen.getByLabelText("Title")).toHaveValue("Fix my fence"));
    // "Goods" appears on both the need side and the offer side — the offer
    // chip is the one the prefill must press.
    const goodsChips = screen.getAllByRole("button", { name: /^Goods$/i });
    expect(goodsChips.some((chip) => chip.getAttribute("aria-pressed") === "true")).toBe(true);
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
