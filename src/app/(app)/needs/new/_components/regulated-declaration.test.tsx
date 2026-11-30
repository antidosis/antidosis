import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { detectRegulatedWork, REGULATED_DECLARATION_TICK } from "@/lib/regulated-work";

import { RegulatedDeclaration } from "./regulated-declaration";

const babysitting = detectRegulatedWork({ title: "Need a babysitter", skills: [] })!;

describe("RegulatedDeclaration", () => {
  it("names the profession, the audience and the required check", () => {
    render(<RegulatedDeclaration work={babysitting} declared={false} onDeclaredChange={vi.fn()} />);

    expect(screen.getByText(/Regulated work — declaration required/i)).toBeInTheDocument();
    expect(screen.getByText(/Babysitter/)).toBeInTheDocument();
    expect(screen.getByText(/children/)).toBeInTheDocument();
    expect(screen.getByText(/Working With Children Check/)).toBeInTheDocument();
    expect(screen.getByText(/blocked/)).toBeInTheDocument();
  });

  it("shows the exact declaration sentence and reports ticks", () => {
    const onDeclaredChange = vi.fn();
    render(
      <RegulatedDeclaration
        work={babysitting}
        declared={false}
        onDeclaredChange={onDeclaredChange}
      />
    );

    const checkbox = screen.getByRole("checkbox");
    expect(screen.getByText(REGULATED_DECLARATION_TICK)).toBeInTheDocument();
    expect(checkbox).not.toBeChecked();

    fireEvent.click(checkbox);
    expect(onDeclaredChange).toHaveBeenCalledWith(true);
  });

  it("reflects the declared state", () => {
    render(<RegulatedDeclaration work={babysitting} declared={true} onDeclaredChange={vi.fn()} />);
    expect(screen.getByRole("checkbox")).toBeChecked();
  });
});
