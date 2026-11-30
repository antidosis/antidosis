import Link from "next/link";

import { ArrowRight, ArrowRightLeft, FileText, MessageSquare, Radio } from "lucide-react";
import type { Metadata } from "next";

import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Interactive Demos",
  description:
    "Learn how Antidosis works with hands-on demos. Try posting a need, using the relay, or negotiating a contract — no account required.",
  alternates: { canonical: "https://antidosis.com/demo" },
};

const DEMOS = [
  {
    id: "user-experience",
    title: "Free-form Exchange Journey",
    description:
      "Walk through the current free-form lifecycle from both sides. Sarah posts, Marcus responds, they agree in messages, complete the exchange and leave reviews.",
    icon: ArrowRightLeft,
    href: "/demo/user-experience",
    color: "var(--x-f5a623)",
    bg: "color-mix(in srgb, var(--x-f5a623) 4%, transparent)",
    border: "color-mix(in srgb, var(--x-f5a623) 14%, transparent)",
    lessons: [
      "Quick and detailed posting, including urgency",
      "How the browse feed and search works",
      "Expressing interest and getting accepted",
      "Negotiation, completion, and bilateral reviews",
    ],
  },
  {
    id: "terminal",
    title: "Community Relay",
    description:
      "Watch a scripted Relay scenario. See how members can find each other, discuss exchanges and build trust in channels and direct messages.",
    icon: MessageSquare,
    href: "/demo/terminal",
    color: "var(--x-00e5ff)",
    bg: "color-mix(in srgb, var(--x-00e5ff) 4%, transparent)",
    border: "color-mix(in srgb, var(--x-00e5ff) 14%, transparent)",
    lessons: [
      "How channels like #general and #trades work",
      "Using /dm to start private conversations",
      "Finding users with /who and /users",
      "How mentions and replies work",
    ],
  },
  {
    id: "contract-flow",
    title: "Contract Flow",
    description:
      "Experience the full lifecycle of a formal exchange. Post a need, receive interest, negotiate terms, sign a written agreement, and leave reviews.",
    icon: FileText,
    href: "/demo/contract-flow",
    color: "var(--x-00e676)",
    bg: "color-mix(in srgb, var(--x-00e676) 4%, transparent)",
    border: "color-mix(in srgb, var(--x-00e676) 14%, transparent)",
    lessons: [
      "Expressing interest on a need",
      "Negotiating terms and messaging",
      "Digital signatures and contract activation",
      "Marking complete and bilateral reviews",
    ],
  },
];

export default function DemoIndexPage() {
  return (
    <div className="chapters min-h-screen bg-void">
      {/* Hero */}
      <div className="chapter scene-beacon">
        <div className="max-w-6xl mx-auto px-4 md:px-8 py-16 md:py-24">
          <div className="max-w-2xl">
            <p className="text-xs text-ash mb-6 font-mono">$ ./tutorials --interactive</p>
            <h1 className="heading-display text-4xl md:text-5xl text-gold mb-6">
              Learn by <span className="text-sun">doing.</span>
            </h1>
            <p className="text-base text-ash leading-relaxed max-w-lg">
              These hands-on demos let you explore Antidosis without creating an account or
              affecting real data. Switch between users, try different flows, and reset anytime.
            </p>
          </div>
        </div>
      </div>

      {/* Demo Cards */}
      <div className="chapter scene-ledger">
        <div className="max-w-6xl mx-auto px-4 md:px-8 py-12 md:py-16">
          <div className="grid gap-3 sm:grid-cols-2 md:gap-6 lg:grid-cols-3">
            {DEMOS.map((demo) => {
              const Icon = demo.icon;
              return (
                <div
                  key={demo.id}
                  className="group relative flex flex-col border rounded-lg overflow-hidden transition-all duration-300 hover:scale-[1.01]"
                  style={{
                    background: demo.bg,
                    borderColor: demo.border,
                  }}
                >
                  {/* Header */}
                  <div className="p-6 pb-4">
                    <div
                      className="w-10 h-10 flex items-center justify-center rounded mb-4"
                      style={{
                        background: `color-mix(in srgb, ${demo.color} 10%, transparent)`,
                        border: `1px solid color-mix(in srgb, ${demo.color} 22%, transparent)`,
                      }}
                    >
                      <Icon className="h-5 w-5" style={{ color: demo.color }} />
                    </div>
                    <h2 className="heading-display text-xl text-gold mb-2">{demo.title}</h2>
                    <p className="text-sm text-ash leading-relaxed">{demo.description}</p>
                  </div>

                  {/* Lessons */}
                  <div className="px-6 flex-1">
                    <p className="text-[11px] uppercase tracking-wider text-ash mb-3">
                      You will learn
                    </p>
                    <ul className="space-y-2">
                      {demo.lessons.map((lesson, i) => (
                        <li key={i} className="flex items-start gap-2 text-sm text-parchment">
                          <span
                            className="mt-0.5 h-1.5 w-1.5 rounded-full shrink-0"
                            style={{ background: demo.color }}
                          />
                          {lesson}
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* CTA */}
                  <div className="p-6 pt-5 mt-auto">
                    <Button
                      asChild
                      variant="secondary"
                      className="w-full group-hover:border-current transition-colors"
                      style={{
                        borderColor: demo.border,
                      }}
                    >
                      <Link href={demo.href}>
                        Start Demo
                        <ArrowRight className="ml-2 h-4 w-4" />
                      </Link>
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Relay teaser */}
          <div className="mt-12 p-6 rounded-lg border border-line bg-surface">
            <div className="flex items-start gap-4">
              <Radio className="h-5 w-5 text-mercury mt-0.5 shrink-0" />
              <div>
                <p className="text-sm text-gold font-medium">Prefer learning by watching?</p>
                <p className="text-sm text-ash mt-1">
                  The Relay demo plays a scripted conversation between fictional community members.
                  Start it to see how channel and direct-message interactions work.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
