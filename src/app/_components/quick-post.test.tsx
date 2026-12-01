import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { PublicNeedItem } from "@/lib/public-content";

import { QuickPost } from "./quick-post";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

function needItem(overrides: Partial<PublicNeedItem> = {}): PublicNeedItem {
  return {
    id: "n1",
    title: "Help moving a fridge",
    createdAt: new Date().toISOString(),
    description: "Two person job",
    needCategory: null,
    offerType: "money",
    offerDescription: "$60",
    isLocal: true,
    locationName: "Noraville",
    destinationName: null,
    urgency: 3,
    allowUrgentContact: false,
    postedAs: "personal",
    posterBusinessName: null,
    poster: {
      id: "p1",
      fullName: "Martin",
      avatarUrl: null,
      ratingAvg: 0,
      ratingCount: 0,
      businessRatingAvg: 0,
      businessRatingCount: 0,
      locationName: "Noraville",
    },
    requiredSkills: [],
    _count: { acceptances: 0, views: 0, watches: 0 },
    boostedUntil: null,
    boostTier: null,
    ...overrides,
  } as PublicNeedItem;
}

describe("QuickPost", () => {
  beforeEach(() => vi.clearAllMocks());

  it("deep-links into the post form with the typed title and chosen offer", () => {
    render(<QuickPost freshNeeds={[]} />);

    fireEvent.change(screen.getByLabelText(/What do you need\?/i), {
      target: { value: "Fix my fence" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Goods/i }));
    fireEvent.click(screen.getByRole("button", { name: /Post this need/i }));

    expect(mockPush).toHaveBeenCalledWith("/needs/new?offerType=item&title=Fix+my+fence");
  });

  it("submits without a title so the form can prompt for one", () => {
    render(<QuickPost freshNeeds={[]} />);

    fireEvent.click(screen.getByRole("button", { name: /Post this need/i }));

    expect(mockPush).toHaveBeenCalledWith("/needs/new?offerType=service");
  });

  it("shows fresh needs with links to their pages", () => {
    render(<QuickPost freshNeeds={[needItem()]} />);

    const link = screen.getByRole("link", { name: /Help moving a fridge/i });
    expect(link).toHaveAttribute("href", "/needs/n1");
    expect(screen.getByText("Noraville")).toBeInTheDocument();
    expect(screen.getByText("offers money")).toBeInTheDocument();
  });

  it("flags urgent needs", () => {
    render(<QuickPost freshNeeds={[needItem({ urgency: 8 })]} />);
    expect(screen.getByText("urgent")).toBeInTheDocument();
  });

  it("shows the empty state when the board has no open needs", () => {
    render(<QuickPost freshNeeds={[]} />);
    expect(screen.getByText(/The board is quiet right now/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Browse all needs/i })).toHaveAttribute(
      "href",
      "/needs"
    );
  });
});
