import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PersonalListingCard } from "./personal-listing-card";

const base = {
  profileId: "p1",
  mobileVerified: true,
  isVerified: true,
  onToggle: vi.fn(),
};

describe("PersonalListingCard", () => {
  it("offers Go live to a verified, unlisted individual", () => {
    const onToggle = vi.fn();
    render(
      <PersonalListingCard
        {...base}
        accountType="individual"
        showInDirectory={false}
        listInPeople={false}
        onToggle={onToggle}
      />
    );

    expect(screen.getByText("Not listed in the directory")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Go live/i }));
    expect(onToggle).toHaveBeenCalledWith(true);
  });

  it("shows the live state with a view link and a Hide action for individuals", () => {
    const onToggle = vi.fn();
    render(
      <PersonalListingCard
        {...base}
        accountType="individual"
        showInDirectory={true}
        listInPeople={false}
        onToggle={onToggle}
      />
    );

    expect(screen.getByText("Live in the directory")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /View live listing/i })).toHaveAttribute(
      "href",
      "/pros/p1"
    );
    fireEvent.click(screen.getByRole("button", { name: "Hide" }));
    expect(onToggle).toHaveBeenCalledWith(false);
  });

  it("treats a business as live under People only when both flags are on", () => {
    const onToggle = vi.fn();
    render(
      <PersonalListingCard
        {...base}
        accountType="business"
        showInDirectory={true}
        listInPeople={false}
        onToggle={onToggle}
      />
    );

    // Business listing live, but the People opt-in is off — card shows not listed.
    expect(screen.getByText("Not listed in the directory")).toBeInTheDocument();
    expect(screen.getByText(/List this personal profile under People/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Go live/i }));
    expect(onToggle).toHaveBeenCalledWith(true);
  });

  it("shows a business its People listing once opted in", () => {
    render(
      <PersonalListingCard
        {...base}
        accountType="business"
        showInDirectory={true}
        listInPeople={true}
      />
    );

    expect(screen.getByText("Live in the directory")).toBeInTheDocument();
    expect(screen.getByText(/also appears under People/i)).toBeInTheDocument();
  });

  it("blocks unverified members with a verify path instead of the toggle", () => {
    render(
      <PersonalListingCard
        {...base}
        accountType="individual"
        mobileVerified={false}
        showInDirectory={false}
        listInPeople={false}
      />
    );

    expect(screen.getByRole("link", { name: /Verify mobile/i })).toHaveAttribute(
      "href",
      "/verify-mobile"
    );
    expect(screen.queryByRole("button", { name: /Go live/i })).not.toBeInTheDocument();
  });
});
