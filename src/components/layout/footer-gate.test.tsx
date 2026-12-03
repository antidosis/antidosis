import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { FooterGate } from "./footer-gate";

const nav = vi.hoisted(() => ({ pathname: "/dashboard" }));

vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
}));

vi.mock("./footer", () => ({
  Footer: () => <footer>site footer</footer>,
}));

describe("FooterGate", () => {
  it("renders the footer on ordinary app pages", () => {
    nav.pathname = "/dashboard";
    render(<FooterGate />);
    expect(screen.getByText("site footer")).toBeInTheDocument();
  });

  it("hides the footer inside the relay", () => {
    nav.pathname = "/relay";
    const { container } = render(<FooterGate />);
    expect(container).toBeEmptyDOMElement();
  });

  it("hides the footer on legacy /terminal URLs too", () => {
    nav.pathname = "/terminal";
    const { container } = render(<FooterGate />);
    expect(container).toBeEmptyDOMElement();
  });
});
