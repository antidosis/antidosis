import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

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
