import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PersonalListingSection } from "./personal-listing-section";

const base = {
  profileId: "p1",
  mobileVerified: true,
  isVerified: true,
  onToggle: vi.fn(),
};

describe("PersonalListingSection", () => {
  it("offers Go live to a verified, unlisted individual", () => {
    const onToggle = vi.fn();
    render(<PersonalListingSection {...base} showInDirectory={false} onToggle={onToggle} />);

    expect(screen.getByText("Not listed")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Go live in the directory/i }));
    expect(onToggle).toHaveBeenCalledWith(true);
  });

  it("shows the live state with a view link and a Hide action", () => {
    const onToggle = vi.fn();
    render(<PersonalListingSection {...base} showInDirectory={true} onToggle={onToggle} />);

    expect(screen.getByText("Live in the directory")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /View live listing/i })).toHaveAttribute(
      "href",
      "/pros/p1"
    );
    fireEvent.click(screen.getByRole("button", { name: "Hide" }));
    expect(onToggle).toHaveBeenCalledWith(false);
  });

  it("blocks unverified members with verification paths instead of the toggle", () => {
    render(
      <PersonalListingSection
        {...base}
        mobileVerified={false}
        isVerified={false}
        showInDirectory={false}
      />
    );

    expect(screen.getByText(/Verify first — then go live/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Verify your mobile/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Verify your identity/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Go live/i })).not.toBeInTheDocument();
  });

  it("explains the people-vs-business split", () => {
    render(<PersonalListingSection {...base} showInDirectory={false} />);
    expect(screen.getByText(/People/)).toBeInTheDocument();
    expect(screen.getByText(/No ABN, no business details/i)).toBeInTheDocument();
  });
});
