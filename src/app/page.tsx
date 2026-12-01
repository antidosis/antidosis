import type { Metadata } from "next";

import { getPublicNeeds, type PublicNeedItem } from "@/lib/public-content";

import HomeClient from "./_components/home-client";

const siteUrl = "https://antidosis.com";

// Revalidate every 5 minutes so the "Fresh on the board" strip stays current
// without giving up static rendering.
export const revalidate = 300;

export const metadata: Metadata = {
  title: "antidosis — the exchange network.",
  description:
    "A reciprocal exchange network on the Central Coast, NSW. Post what you need. Say what you'll give back. Connect with verified locals you can trust. Running on the internet today, with a long-term vision for local radio-mesh coordination during outages.",
  openGraph: {
    type: "website",
    locale: "en_AU",
    url: siteUrl,
    siteName: "antidosis",
    title: "antidosis — the exchange network.",
    description:
      "A reciprocal exchange network on the Central Coast, NSW. Post what you need. Say what you'll give back. Connect with verified locals you can trust.",
    images: [
      {
        url: "/images/social-card.png",
        width: 1200,
        height: 630,
        alt: "antidosis — the exchange network.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "antidosis — the exchange network.",
    description:
      "A reciprocal exchange network on the Central Coast, NSW. Post what you need. Say what you'll give back. Connect with verified locals you can trust.",
    images: ["/images/social-card.png"],
  },
  alternates: {
    canonical: siteUrl,
  },
};

export default async function HomePage() {
  let freshNeeds: PublicNeedItem[] = [];
  try {
    const result = await getPublicNeeds({ page: 1, limit: 3 });
    freshNeeds = result.needs;
  } catch {
    // The strip degrades to its empty state — the page must never fail on it.
  }
  return <HomeClient freshNeeds={freshNeeds} />;
}
