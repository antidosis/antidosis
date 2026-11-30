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
  needCategory: null,
  offerType: "money",
  offerDescription: "$120 cash",
  offerValue: 120,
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

function renderContent(need: Partial<typeof baseNeed> & Record<string, unknown> = {}) {
  return render(
    <NeedContent need={{ ...baseNeed, ...need }} descExpanded={false} onToggleDesc={() => {}} />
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
