import type { Metadata } from "next";

import TerminalClient from "./_components/terminal-client";

export const metadata: Metadata = {
  title: "Relay — antidosis",
  description:
    "The Antidosis relay — a friendly radio room for your neighbourhood. Tune into community channels, send private messages, and reach the team.",
};

export default function TerminalPage() {
  return <TerminalClient />;
}
