import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import TermsPage from "./page";

describe("TermsPage trust-and-safety clauses", () => {
  it("renders the updated sections and date", () => {
    render(<TermsPage />);

    expect(screen.getAllByText(/Last updated: 1 December 2026/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Email safety:/)).toBeInTheDocument();
    expect(screen.getByText(/Severe abuse and lifetime bans:/)).toBeInTheDocument();
    expect(screen.getByText(/Reports and trust points:/)).toBeInTheDocument();
    expect(screen.getByText(/Regulated-work declarations:/)).toBeInTheDocument();
    expect(screen.getByText(/escalate to Antidosis mediation/)).toBeInTheDocument();
    expect(screen.getAllByText(/IP-address level/).length).toBeGreaterThan(0);
  });
});
