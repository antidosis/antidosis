import { Suspense } from "react";

import Link from "next/link";

import { BookUser } from "lucide-react";
import type { Metadata } from "next";

import ProsDirectoryPage from "@/app/(app)/pros/_components/pros-client";
import { Button } from "@/components/ui/button";

import { BandHeader } from "../_components/band-header";

export const metadata: Metadata = {
  title: "Directory — The Exchange",
  description:
    "The Central Coast directory: verified people and local businesses. Compare skills, credentials and reputation before you start a conversation.",
  alternates: { canonical: "https://antidosis.com/exchange/directory" },
  openGraph: {
    type: "website",
    locale: "en_AU",
    url: "https://antidosis.com/exchange/directory",
    siteName: "antidosis",
    title: "Directory — The Exchange — antidosis",
    description:
      "Verified people and local businesses on the Central Coast. Compare skills, credentials and reputation.",
    images: [
      {
        url: "/images/social-card.png",
        width: 1200,
        height: 630,
        alt: "The antidosis directory — verified Central Coast locals",
      },
    ],
  },
};

export default function ExchangeDirectoryPage() {
  return (
    <>
      <BandHeader
        code="02"
        title="Directory"
        description="Compare skills, credentials and reputation before you start a conversation."
        action={
          <>
            <Button asChild className="w-full sm:w-auto">
              <Link href="/dashboard?tab=profile&profileSection=directory">
                <BookUser className="mr-2 h-4 w-4" /> List your business
              </Link>
            </Button>
            <Button asChild variant="secondary" className="w-full sm:w-auto">
              <Link href="/dashboard?tab=profile&profileSection=directory">
                Edit directory profile
              </Link>
            </Button>
          </>
        }
      />
      <Suspense fallback={<p className="py-16 text-center text-sm text-ash">Loading directory…</p>}>
        <ProsDirectoryPage embedded />
      </Suspense>
    </>
  );
}
