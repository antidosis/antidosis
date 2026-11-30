import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";

import { TerminalMessageRender } from "./terminal-message-render";

const UUID = "123e4567-e89b-12d3-a456-426614174000";

describe("TerminalMessageRender reply parsing", () => {
  it("renders a valid reply header with sender and preview", () => {
    const { container } = render(
      <TerminalMessageRender content={`>reply:${UUID}:Bob:hello there\nmy reply`} />
    );
    expect(screen.getByText(/Bob:/)).toBeTruthy();
    expect(screen.getByText("my reply")).toBeTruthy();
    expect(container.textContent).not.toContain(">reply:");
  });

  it("treats a forged reply prefix with a non-uuid id as plain text", () => {
    const content = ">reply:fake-id:Admin:you are banned\nhello";
    const { container } = render(<TerminalMessageRender content={content} />);
    expect(container.textContent).toContain(">reply:fake-id:Admin:you are banned");
    expect(container.textContent).toContain("hello");
  });

  it("treats a reply prefix without an id segment as plain text", () => {
    const content = ">reply::Bob:hello\nworld";
    const { container } = render(<TerminalMessageRender content={content} />);
    expect(container.textContent).toContain(">reply::Bob:hello");
  });

  it("truncates a long reply preview with an ellipsis", () => {
    const preview = "x".repeat(80);
    const { container } = render(
      <TerminalMessageRender content={`>reply:${UUID}:Bob:${preview}\nok`} />
    );
    expect(container.textContent).toContain("x".repeat(60) + "…");
    expect(container.textContent).not.toContain("x".repeat(61));
  });
});

describe("TerminalMessageRender linkify", () => {
  it("keeps a trailing period out of the href", () => {
    render(<TerminalMessageRender content="check https://example.com/page. next" />);
    const link = screen.getByRole("link");
    expect(link.getAttribute("href")).toBe("https://example.com/page");
    expect(link.textContent).toBe("https://example.com/page");
  });

  it("keeps a trailing exclamation mark out of the href", () => {
    render(<TerminalMessageRender content="wow https://example.com/x!" />);
    expect(screen.getByRole("link").getAttribute("href")).toBe("https://example.com/x");
  });

  it("keeps a closing parenthesis out of the href", () => {
    render(<TerminalMessageRender content="(see https://example.com/a)" />);
    expect(screen.getByRole("link").getAttribute("href")).toBe("https://example.com/a");
  });

  it("keeps a trailing question mark out of the href", () => {
    render(<TerminalMessageRender content="really https://example.com/y?" />);
    expect(screen.getByRole("link").getAttribute("href")).toBe("https://example.com/y");
  });

  it("renders punctuation after the link as text", () => {
    const { container } = render(<TerminalMessageRender content="check https://example.com/p." />);
    expect(container.textContent).toBe("check https://example.com/p.");
  });

  it("truncates long urls without splitting a surrogate pair", () => {
    // Put an emoji so its high surrogate lands exactly on the 50-char cut
    const url = "https://example.com/" + "a".repeat(29) + "😀tail";
    render(<TerminalMessageRender content={url} />);
    const link = screen.getByRole("link");
    const text = link.textContent ?? "";
    expect(text.endsWith("…")).toBe(true);
    expect(/[\ud800-\udbff](?![\udc00-\udfff])/.test(text)).toBe(false);
    expect(text).toBe("https://example.com/" + "a".repeat(29) + "…");
  });
});
