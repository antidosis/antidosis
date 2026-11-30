import { Suspense } from "react";

import Link from "next/link";

import { Plus } from "lucide-react";
import type { Metadata } from "next";

import NeedsListClient from "@/app/(app)/needs/_components/needs-list-client";
import { Button } from "@/components/ui/button";

import { BandHeader } from "./_components/band-header";
import { StatusBoard } from "./_components/status-board";

const siteUrl = "https://antidosis.com";

export const metadata: Metadata = {
  title: "The Exchange",
  description:
    "The Central Coast exchange: local needs, verified nodes, and the community relay — one living marketplace. Post what you need, offer what you have.",
  openGraph: {
    type: "website",
    locale: "en_AU",
    url: `${siteUrl}/exchange`,
    siteName: "antidosis",
    title: "The Exchange — antidosis",
    description:
      "The Central Coast exchange: local needs, verified nodes, and the community relay — one living marketplace.",
    images: [
      { url: "/images/social-card.png", width: 1200, height: 630, alt: "The antidosis exchange" },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "The Exchange — antidosis",
    description: "Local needs, verified nodes, and the community relay — one living marketplace.",
    images: ["/images/social-card.png"],
  },
  alternates: { canonical: `${siteUrl}/exchange` },
};

export default function ExchangeNeedsPage() {
  return (
    <>
      <BandHeader
        code="01"
        title="Needs"
        description="Find someone who can help, or post what you need in return for value."
        action={
          <Button asChild className="w-full sm:w-auto">
            <Link href="/needs/new">
              <Plus className="mr-2 h-4 w-4" /> Post a need
            </Link>
          </Button>
        }
      />
      <StatusBoard />
      <Suspense fallback={<p className="py-16 text-center text-sm text-ash">Loading needs…</p>}>
        <NeedsListClient embedded />
      </Suspense>
    </>
  );
}
