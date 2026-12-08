import { useState } from "react";

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { NeedOfferLine } from "@/lib/need-offers";

import { InterestSection } from "./interest-section";
import { NeedContent } from "./need-content";

vi.mock("@/components/report-button", () => ({
  ReportButton: () => null,
}));

vi.mock("@/components/ui/copy-link", () => ({
  CopyLinkButton: () => null,
}));

const baseNeed = {
  id: "need-1",
  title: "Garden refresh",
  description: "Weeding, mulching and planting out the front beds.",
  needCategory: null as string | null,
  offerType: "money",
  offerDescription: "$120 cash",
  offerValue: 120 as number | null,
  locationName: "terrigal_2260",
  destinationName: null,
  urgency: 0,
  status: "open",
  requiresContract: false,
  deadline: null,
  timeRange: null,
  images: [],
  offerImages: [],
  requiredSkills: [],
};

function renderContent(
  need: Partial<typeof baseNeed> & Record<string, unknown> = {},
  props: Partial<Pick<Parameters<typeof NeedContent>[0], "isPoster" | "posterName">> = {}
) {
  return render(
    <NeedContent
      need={{ ...baseNeed, ...need }}
      descExpanded={false}
      onToggleDesc={() => {}}
      {...props}
    />
  );
}

describe("NeedContent value and availability display", () => {
  it("shows the assumed value when present", () => {
    renderContent({ needValue: 240 });
    expect(screen.getByText(/Assumed value of this need/i)).toBeInTheDocument();
    expect(screen.getByText("$240")).toBeInTheDocument();
  });

  it("hides the assumed value row when absent", () => {
    renderContent({ needValue: null });
    expect(screen.queryByText(/Assumed value of this need/i)).not.toBeInTheDocument();
  });

  it("shows the estimated offer value", () => {
    renderContent({ offerValue: 120 });
    expect(screen.getByText("est. value $120")).toBeInTheDocument();
  });

  it("shows available days parsed from the stored JSON list", () => {
    renderContent({ availableDays: '["mon","wed","sat"]' });
    expect(screen.getByText("Mon · Wed · Sat")).toBeInTheDocument();
  });

  it("hides the days chip when the list is empty or malformed", () => {
    renderContent({ availableDays: null });
    expect(screen.queryByText(/Mon · /)).not.toBeInTheDocument();

    renderContent({ availableDays: "not json" });
    expect(screen.queryByText(/Mon · /)).not.toBeInTheDocument();
  });
});

describe("NeedContent community asks", () => {
  const askNeed = {
    needCategory: "gift-request",
    offerType: "nothing",
    offerDescription: "",
    offerValue: null,
  };

  it("renders the Community Ask exchange-mode badge", () => {
    renderContent(askNeed);
    expect(screen.getByText("Community Ask")).toBeInTheDocument();
  });

  it("shows the viewer notice with the asker's name and safety copy", () => {
    renderContent(askNeed, { posterName: "Margaret" });
    expect(
      screen.getByText(/Margaret is asking for a hand with nothing offered in return/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/never your star rating/i)).toBeInTheDocument();
    expect(screen.getByText(/they should never send you money for “help”/i)).toBeInTheDocument();
  });

  it("shows the poster-voice note to the asker instead", () => {
    renderContent(askNeed, { isPoster: true, posterName: "Margaret" });
    expect(screen.getByText(/This is your community ask/i)).toBeInTheDocument();
    expect(
      screen.queryByText(/is asking for a hand with nothing offered in return/i)
    ).not.toBeInTheDocument();
  });

  it("renders the offer side as 'Nothing in return', never raw 'nothing'", () => {
    renderContent(askNeed);
    expect(screen.getByText("Nothing in return")).toBeInTheDocument();
    expect(screen.queryByText(/^nothing$/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/est\. value/i)).not.toBeInTheDocument();
  });
});

describe("NeedContent multi-line offers (Offers v2)", () => {
  const multiOffers: NeedOfferLine[] = [
    { type: "service", description: "SEO work on your website", valueLow: 300, valueHigh: null },
    { type: "money", description: "$150 cash", valueLow: 150, valueHigh: 300 },
    { type: "item", description: "An old trailer", valueLow: null, valueHigh: null },
  ];

  it("renders an explicit numbered 'your pick' list when the need has multiple offer lines", () => {
    renderContent({ offers: multiOffers });
    expect(screen.getByText("your pick")).toBeInTheDocument();
    expect(screen.getByText("1.")).toBeInTheDocument();
    expect(screen.getByText("2.")).toBeInTheDocument();
    expect(screen.getByText("3.")).toBeInTheDocument();
    expect(screen.getByText("SEO work on your website")).toBeInTheDocument();
    expect(screen.getByText("$150 cash")).toBeInTheDocument();
    expect(screen.getByText("An old trailer")).toBeInTheDocument();
    // formatted values ride alongside the description
    expect(screen.getByText(/· ≈\$300/)).toBeInTheDocument();
    expect(screen.getByText(/· \$150–300/)).toBeInTheDocument();
  });

  it("does not render the single-offer row for multi-line needs", () => {
    renderContent({ offers: multiOffers });
    expect(screen.queryByText(/est\. value/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/offering in exchange/i)).not.toBeInTheDocument();
  });

  it("renders a single-line offers array exactly like the legacy single-offer UI", () => {
    renderContent({
      offers: [{ type: "money", description: "$120 cash", valueLow: 120, valueHigh: null }],
    });
    expect(screen.queryByText("your pick")).not.toBeInTheDocument();
    expect(screen.getByText("offering in exchange")).toBeInTheDocument();
    expect(screen.getByText("$120 cash")).toBeInTheDocument();
    expect(screen.getByText("est. value $120")).toBeInTheDocument();
  });

  it("falls back to the legacy single offer when offers is null", () => {
    renderContent({ offers: null });
    expect(screen.queryByText("your pick")).not.toBeInTheDocument();
    expect(screen.getByText("$120 cash")).toBeInTheDocument();
    expect(screen.getByText("est. value $120")).toBeInTheDocument();
  });

  it("keeps community asks on the single-offer rendering even with an empty offers array", () => {
    renderContent({
      offers: [],
      needCategory: "gift-request",
      offerType: "nothing",
      offerDescription: "",
      offerValue: null,
    });
    expect(screen.queryByText("your pick")).not.toBeInTheDocument();
    expect(screen.getByText("Nothing in return")).toBeInTheDocument();
  });
});

describe("InterestSection offer picker (Offers v2)", () => {
  const multiOffers: NeedOfferLine[] = [
    { type: "service", description: "SEO work on your website", valueLow: 300, valueHigh: null },
    { type: "money", description: "$150 cash", valueLow: 150, valueHigh: null },
  ];
  const singleOffer: NeedOfferLine[] = [
    { type: "money", description: "$120 cash", valueLow: 120, valueHigh: null },
  ];

  const baseInterestProps = {
    canExpressInterest: true,
    hasOffered: false,
    profileId: "profile-1",
    myAcceptance: undefined,
    needStatus: "open",
    needRequiresContract: false,
    posterId: "poster-1",
    showInterestForm: true,
    onToggleInterestForm: () => {},
    offerMessage: "",
    onOfferMessageChange: () => {},
    submittingOffer: false,
    offerSelection: "pick_one",
    selectedOffers: [0],
    onToggleOffer: () => {},
    onSubmitOffer: () => {},
    markingComplete: false,
    onMarkComplete: () => {},
    showReviewForm: false,
    onShowReviewForm: () => {},
    onHideReviewForm: () => {},
    reviewRating: 10,
    reviewComment: "",
    reviewPrivateFeedback: "",
    submittingReview: false,
    onReviewRatingChange: () => {},
    onReviewCommentChange: () => {},
    onReviewPrivateFeedbackChange: () => {},
    onSubmitReview: () => {},
    onScrollToMessages: () => {},
    onAuthRequired: () => {},
  };

  function renderInterest({
    offerLines,
    offerSelection = "pick_one",
    selectedOffers = [0],
    onToggleOffer = () => {},
    onSubmitOffer = () => {},
  }: {
    offerLines: NeedOfferLine[];
    offerSelection?: string | null;
    selectedOffers?: number[];
    onToggleOffer?: (index: number) => void;
    onSubmitOffer?: (e: React.FormEvent) => void;
  }) {
    return render(
      <InterestSection
        {...baseInterestProps}
        offerLines={offerLines}
        offerSelection={offerSelection}
        selectedOffers={selectedOffers}
        onToggleOffer={onToggleOffer}
        onSubmitOffer={onSubmitOffer}
      />
    );
  }

  it("shows the radio picker only when the need has multiple offer lines", () => {
    const { unmount } = renderInterest({ offerLines: multiOffers });
    expect(screen.getByText("Which offer are you taking?")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /SEO work on your website/ })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /\$150 cash/ })).toBeInTheDocument();
    unmount();

    renderInterest({ offerLines: singleOffer });
    expect(screen.queryByText("Which offer are you taking?")).not.toBeInTheDocument();
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
  });

  it("defaults the picker to the first offer line", () => {
    renderInterest({ offerLines: multiOffers });
    expect(
      (screen.getByRole("radio", { name: /SEO work on your website/ }) as HTMLInputElement).checked
    ).toBe(true);
    expect((screen.getByRole("radio", { name: /\$150 cash/ }) as HTMLInputElement).checked).toBe(
      false
    );
  });

  it("reports the picked index when the selection changes", () => {
    const onToggleOffer = vi.fn();
    renderInterest({ offerLines: multiOffers, onToggleOffer });
    fireEvent.click(screen.getByRole("radio", { name: /\$150 cash/ }));
    expect(onToggleOffer).toHaveBeenCalledWith(1);
  });

  it("'one, or all' posts add a full-bundle radio next to the single offers", () => {
    renderInterest({ offerLines: multiOffers, offerSelection: "pick_one_or_all" });
    expect(screen.getByText(/one offer, or the whole bundle/i)).toBeInTheDocument();
    expect(
      screen.getByRole("radio", { name: /All of them — the full bundle/i })
    ).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("bundle posts show no picker at all", () => {
    renderInterest({ offerLines: multiOffers, offerSelection: "bundle" });
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    expect(screen.getByText(/includes every offer listed/i)).toBeInTheDocument();
  });

  it("posts the selected offer set for multi-line needs", () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 201, json: async () => ({}) });
    vi.stubGlobal("fetch", fetchMock);

    function Harness({ offerLines }: { offerLines: NeedOfferLine[] }) {
      const [selectedOffers, setSelectedOffers] = useState<number[]>([0]);
      return (
        <InterestSection
          {...baseInterestProps}
          offerLines={offerLines}
          offerSelection="pick_one"
          selectedOffers={selectedOffers}
          onToggleOffer={(i) => setSelectedOffers([i])}
          onSubmitOffer={(e) => {
            e.preventDefault();
            const body: Record<string, unknown> = { needId: "need-1", message: "" };
            if (offerLines.length > 1) body.offerIndexes = selectedOffers;
            void fetch("/api/v1/acceptances", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            });
          }}
        />
      );
    }

    const { unmount } = render(<Harness offerLines={multiOffers} />);
    fireEvent.click(screen.getByRole("radio", { name: /\$150 cash/ }));
    fireEvent.click(screen.getByRole("button", { name: /Submit Interest/i }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const sent = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    expect(sent.offerIndexes).toEqual([1]);
    unmount();

    // single-line need posts no indexes
    fetchMock.mockClear();
    const { unmount: unmountSingle } = render(<Harness offerLines={singleOffer} />);
    fireEvent.click(screen.getByRole("button", { name: /Submit Interest/i }));
    const sentSingle = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    expect(sentSingle).not.toHaveProperty("offerIndexes");
    unmountSingle();

    vi.unstubAllGlobals();
  });
});
