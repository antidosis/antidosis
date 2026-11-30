"use client";

import type { ActiveContext } from "./terminal-types";

/**
 * The Relay masthead — a persistent ASCII header built from lines and
 * characters. Introduces the room you're tuned to and its purpose, the way a
 * radio display shows the net you're on. Full art on desktop, a compact
 * signal line on mobile.
 */

const ART = ["▄▀█ █▄ █ ▀█▀ █ █▀▄ █▀█ █▀ █ █▀", "█▀█ █ ▀█  █  █ █▄▀ █▄█ ▄█ █ ▄█"];

const TAGLINE = "R E L A Y  —  ask · trade · help · repeat";

const BOX_WIDTH = 52;

function roomIntro(activeContext: ActiveContext | null): { glyph: string; text: string } {
  if (!activeContext) return { glyph: "📻", text: "base station — your private line to Antidosis" };
  if (activeContext.type === "channel") {
    return {
      glyph: "📡",
      text: `#${activeContext.name ?? "net"} — open net · everyone tuned in hears this`,
    };
  }
  if (activeContext.type === "dm") {
    return {
      glyph: "🔒",
      text: `@${activeContext.otherUserName ?? "member"} — private line · just you two`,
    };
  }
  switch (activeContext.name) {
    case "Trade desk":
      return { glyph: "🛠", text: "trade desk — structured flows · post, review, credentials" };
    case "Welcome net":
      return { glyph: "👋", text: "welcome net — demo · watch a call become a deal" };
    default:
      return { glyph: "📻", text: "base station — your private line to Antidosis" };
  }
}

// Long room names must never stretch the box — clip to the inner width.
function fit(content: string): string {
  const inner = BOX_WIDTH - 4;
  return content.length > inner ? content.slice(0, inner - 1) + "…" : content.padEnd(inner);
}

function boxedLines(activeContext: ActiveContext | null): { text: string; tone: string }[] {
  const room = roomIntro(activeContext);
  const inner = (content: string) => "║ " + fit(content) + " ║";
  return [
    { text: "╔" + "═".repeat(BOX_WIDTH - 2) + "╗", tone: "border" },
    { text: inner(""), tone: "border" },
    { text: inner(ART[0]), tone: "art" },
    { text: inner(ART[1] + "   " + TAGLINE), tone: "art" },
    { text: inner(""), tone: "border" },
    { text: inner(room.glyph + " " + room.text), tone: "room" },
    { text: "╚" + "═".repeat(BOX_WIDTH - 2) + "╝", tone: "border" },
  ];
}

export function TerminalMasthead({ activeContext }: { activeContext: ActiveContext | null }) {
  const room = roomIntro(activeContext);
  const toneColor = (tone: string) =>
    tone === "art"
      ? "var(--term-accent)"
      : tone === "room"
        ? "var(--term-success)"
        : "var(--term-border)";

  return (
    <div className="shrink-0 select-none overflow-hidden px-4 pt-2" aria-hidden="true">
      {/* Full art — desktop */}
      <div className="hidden md:block">
        {boxedLines(activeContext).map((line, i) => (
          <div
            key={i}
            className="whitespace-pre font-mono text-[11px] leading-[1.15]"
            style={{ color: toneColor(line.tone) }}
          >
            {line.text}
          </div>
        ))}
      </div>
      {/* Compact signal line — mobile. Lines truncate rather than push the
          layout sideways on narrow (320px) screens. */}
      <div className="min-w-0 md:hidden">
        <div
          className="truncate whitespace-pre font-mono text-[11px]"
          style={{ color: "var(--term-accent)" }}
        >
          {"» ANTIDOSIS RELAY — ask · trade · help"}
        </div>
        <div className="truncate font-mono text-[11px]" style={{ color: "var(--term-success)" }}>
          {room.glyph} {room.text}
        </div>
      </div>
    </div>
  );
}
