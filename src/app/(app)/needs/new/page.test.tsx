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

/** Fetch stub that answers profiles/me and accepts a need POST like the real API. */
function stubPostableFetch() {
  const mock = vi.fn().mockImplementation((url: string) => {
    if (typeof url === "string" && url.startsWith("/api/v1/profiles/me")) {
      return Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({ mobileVerified: true, mobile: "0412345678", mobileVerifiedAt: null }),
      });
    }
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ need: { id: "need-new" } }) });
  });
  vi.stubGlobal("fetch", mock);
  return mock;
}

function postedBody(mock: ReturnType<typeof vi.fn>) {
  const call = mock.mock.calls.find(([url]) => url === "/api/v1/needs");
  return call ? (JSON.parse(String(call[1]?.body)) as Record<string, unknown>) : null;
}

function offerChip(name: string) {
  const section = screen.getByText("What can you offer?").closest("section");
  const chip = Array.from(section?.querySelectorAll("button") ?? []).find(
    (b) => b.textContent?.trim() === name
  );
  if (!chip) throw new Error(`offer chip not found: ${name}`);
  return chip;
}

describe("CreateNeedPage multi-offer lines", () => {
  it("clicking offer chips creates one line card per type, in selection order", () => {
    render(<CreateNeedPage />);

    fireEvent.click(offerChip("money"));
    fireEvent.click(offerChip("service"));

    const descriptions = screen.getAllByLabelText("Offer description");
    expect(descriptions).toHaveLength(2);
    // Selection order defines the lines — money first, service second — and
    // each card reuses the per-type placeholder hint.
    expect(descriptions[0]).toHaveAttribute("placeholder", expect.stringContaining("$40 cash"));
    expect(descriptions[1]).toHaveAttribute("placeholder", expect.stringContaining("gardening"));
    // The primary line is marked.
    expect(screen.getByText("Primary")).toBeInTheDocument();
    // Each line carries a single value input — a money offer is an exact
    // amount, a service/goods offer is one estimate (no ranges on offers).
    expect(screen.getByLabelText("Amount ($)")).toBeInTheDocument();
    expect(screen.getByLabelText("Value ($) — optional")).toBeInTheDocument();
  });

  it("clicking a selected chip removes it and its line", () => {
    render(<CreateNeedPage />);

    fireEvent.click(offerChip("money"));
    fireEvent.click(offerChip("service"));
    expect(screen.getAllByLabelText("Offer description")).toHaveLength(2);

    fireEvent.click(offerChip("service"));
    expect(screen.getAllByLabelText("Offer description")).toHaveLength(1);
  });

  it("enforces the three-offer maximum with a hint instead of more lines", () => {
    render(<CreateNeedPage />);
    // A service need also surfaces the "nothing" chip — four chips total.
    fireEvent.click(screen.getByRole("button", { name: /^A service$/i }));

    fireEvent.click(offerChip("money"));
    fireEvent.click(offerChip("Goods"));
    fireEvent.click(offerChip("service"));

    expect(screen.getAllByLabelText("Offer description")).toHaveLength(3);
    expect(screen.getByText(/maximum of 3 offers/i)).toBeInTheDocument();
  });

  it("submits offers in selection order with legacy fields mirroring the primary line", async () => {
    const fetchMock = stubPostableFetch();
    render(<CreateNeedPage />);

    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Help moving a sofa this weekend" },
    });
    fireEvent.change(screen.getByLabelText("Description"), {
      target: { value: "Need two strong people for an hour" },
    });
    fireEvent.click(offerChip("money"));
    fireEvent.click(offerChip("service"));

    const descriptions = screen.getAllByLabelText("Offer description");
    fireEvent.change(descriptions[0], { target: { value: "Cash on the day" } });
    fireEvent.change(descriptions[1], { target: { value: "Two hours of gardening" } });
    fireEvent.change(screen.getByLabelText("Amount ($)"), {
      target: { value: "150" },
    });

    fireEvent.click(postButton());

    await waitFor(() => expect(postedBody(fetchMock)).toBeTruthy());
    const body = postedBody(fetchMock)!;
    const offers = body.offers as Array<Record<string, unknown>>;
    expect(offers).toHaveLength(2);
    expect(offers.map((line) => line.type)).toEqual(["money", "service"]);
    expect(offers[0]).toMatchObject({
      type: "money",
      description: "Cash on the day",
      valueLow: 150,
    });
    expect(offers[1]).toMatchObject({ type: "service", description: "Two hours of gardening" });
    // Legacy columns carry the primary line for mobile parity.
    expect(body.offerType).toBe("money");
    expect(body.offerDescription).toBe("Cash on the day");
    expect(body.offerValue).toBe(150);
  });

  it("detailed mode adds an optional upper bound beside the ask worth", async () => {
    render(<CreateNeedPage />);
    fireEvent.click(screen.getByRole("button", { name: /Detailed post/i }));

    expect(await screen.findByLabelText(/What's your ask worth\? \(\$\)/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Up to ($) — optional")).toBeInTheDocument();
  });

  it("money needs are exact — no upper-bound input on the need side", async () => {
    render(<CreateNeedPage />);
    fireEvent.click(screen.getByRole("button", { name: /Detailed post/i }));
    // Pick "money" as the need side first.
    const needSection = screen.getByText("What do you need?").closest("section");
    const moneyChip = Array.from(needSection?.querySelectorAll("button") ?? []).find(
      (b) => b.textContent?.trim() === "Money"
    );
    if (!moneyChip) throw new Error("money need chip not found");
    fireEvent.click(moneyChip);

    expect(await screen.findByLabelText(/Amount you're seeking \(\$\)/i)).toBeInTheDocument();
    expect(screen.queryByLabelText("Up to ($) — optional")).not.toBeInTheDocument();
  });

  it("community asks keep the single-offer path — no offer lines are sent", async () => {
    const fetchMock = stubPostableFetch();
    render(<CreateNeedPage />);

    fireEvent.click(screen.getByRole("button", { name: /^A service$/i }));
    fireEvent.click(offerChip("Nothing — asking for a hand"));

    expect(screen.getByText("Community Ask")).toBeInTheDocument();
    expect(screen.queryByLabelText("Offer description")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Could someone help fix my gate?" },
    });
    fireEvent.change(screen.getByLabelText("Description"), {
      target: { value: "The hinge is broken and I cannot manage it alone" },
    });
    fireEvent.click(postButton());

    await waitFor(() => expect(postedBody(fetchMock)).toBeTruthy());
    const body = postedBody(fetchMock)!;
    expect(body.offerType).toBe("nothing");
    expect((body.offers as unknown[]) ?? []).toHaveLength(0);
    expect(body.offerDescription).toMatch(/asking for a hand/i);
  });

  it("giveaways keep the legacy path — offer derives from the title, no lines", async () => {
    const fetchMock = stubPostableFetch();
    render(<CreateNeedPage />);

    fireEvent.click(screen.getByRole("button", { name: /Nothing — giveaway/i }));
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Free lemon tree" } });
    fireEvent.change(screen.getByLabelText("Description"), {
      target: { value: "Healthy lemon tree, come dig it out" },
    });
    fireEvent.click(postButton());

    await waitFor(() => expect(postedBody(fetchMock)).toBeTruthy());
    const body = postedBody(fetchMock)!;
    expect(body.offerDescription).toBe("Free lemon tree");
    expect((body.offers as unknown[]) ?? []).toHaveLength(0);
    expect(body.requiresContract).toBe(false);
  });
});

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

describe("CreateNeedPage giveaway flow", () => {
  it("locks the exchange to Free / Giveaway and reframes the offer section", async () => {
    render(<CreateNeedPage />);
    fireEvent.click(screen.getByRole("button", { name: /Nothing — giveaway/i }));

    expect(await screen.findByText("What are you giving away?")).toBeInTheDocument();
    expect(screen.getByText("Free / Giveaway")).toBeInTheDocument();
    expect(screen.getByText(/Giveaways are genuinely free/i)).toBeInTheDocument();
    // The exchange-type dropdown is replaced by the locked giveaway display.
    expect(screen.queryByLabelText(/Exchange type/i)).not.toBeInTheDocument();
    // The offer side can't be money on a giveaway.
    const offerSection = screen.getByText("What are you giving away?").closest("section");
    expect(offerSection?.querySelector("[aria-pressed]")?.textContent).not.toContain("money");
    expect(
      Array.from(offerSection?.querySelectorAll("button") ?? []).some(
        (b) => b.textContent?.trim() === "money"
      )
    ).toBe(false);
  });

  it("swaps the suggestive placeholder text to match the giveaway", async () => {
    render(<CreateNeedPage />);
    expect(screen.getByLabelText("Title")).toHaveAttribute(
      "placeholder",
      expect.stringContaining("sofa")
    );

    fireEvent.click(screen.getByRole("button", { name: /Nothing — giveaway/i }));

    expect(screen.getByLabelText("Title")).toHaveAttribute(
      "placeholder",
      expect.stringContaining("Free lemon tree")
    );
    expect(screen.getByLabelText("Description")).toHaveAttribute(
      "placeholder",
      expect.stringContaining("pickup")
    );
  });

  it("snaps a money offer back to goods when the giveaway chip is picked", async () => {
    render(<CreateNeedPage />);
    // Pick money as the offer first.
    const offerSection = screen.getByText("What can you offer?").closest("section");
    const moneyChip = Array.from(offerSection?.querySelectorAll("button") ?? []).find((b) =>
      b.textContent?.toLowerCase().includes("money")
    );
    fireEvent.click(moneyChip!);
    fireEvent.click(screen.getByRole("button", { name: /Nothing — giveaway/i }));

    const giveawayOffer = screen.getByText("What are you giving away?").closest("section");
    const pressed = Array.from(giveawayOffer?.querySelectorAll("[aria-pressed]") ?? []).find(
      (b) => b.getAttribute("aria-pressed") === "true"
    );
    expect(pressed?.textContent).toContain("Goods");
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

describe("CreateNeedPage combo exchange type", () => {
  function needChip(name: string) {
    const section = screen.getByText("What do you need?").closest("section");
    const chip = Array.from(section?.querySelectorAll("button") ?? []).find(
      (b) => b.textContent?.trim() === name
    );
    if (!chip) throw new Error(`need chip not found: ${name}`);
    return chip;
  }

  it("teaches the multi-offer mechanic under the offer chips", () => {
    render(<CreateNeedPage />);
    expect(screen.getByText(/every offer stays on the table in the deal/i)).toBeInTheDocument();
    expect(screen.getByText(/better odds of a yes/i)).toBeInTheDocument();
  });

  it("auto-selects the Combo tag for the need side when 2+ offers are picked", async () => {
    render(<CreateNeedPage />);

    fireEvent.click(needChip("Goods"));
    fireEvent.click(offerChip("money"));
    fireEvent.click(offerChip("service"));

    const select = await screen.findByLabelText(/Exchange type/i);
    await waitFor(() => expect(select).toHaveValue("combo-for-goods"));
    // The combo option is labelled by the need side and listed first.
    const options = Array.from(select.querySelectorAll("option")).map((o) => o.textContent);
    expect(options[1]).toBe("Combo → Goods");
  });

  it("falls back to the regular pair tag when only one offer is picked", async () => {
    render(<CreateNeedPage />);

    fireEvent.click(needChip("Money"));
    fireEvent.click(offerChip("Goods"));

    const select = await screen.findByLabelText(/Exchange type/i);
    await waitFor(() => expect(select).toHaveValue("goods-for-money"));
  });
});
