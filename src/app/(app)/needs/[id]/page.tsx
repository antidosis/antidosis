import { cache } from "react";

import { notFound } from "next/navigation";

import type { Metadata } from "next";

import { prisma } from "@/lib/prisma";
import { resolveEntityId } from "@/lib/resolve-id";

import NeedDetailClient from "./_components/need-detail-client";

type Props = {
  params: Promise<{ id: string }>;
};

// generateMetadata and the page both need this row — React cache() shares a
// single query between them per request instead of paying two DB round trips.
const getNeedMeta = cache(async (id: string) => {
  const needId = await resolveEntityId("need", id);
  if (!needId) return null;
  return prisma.need.findUnique({
    where: { id: needId },
    select: {
      id: true,
      title: true,
      description: true,
      needCategory: true,
      offerType: true,
      offerDescription: true,
      isLocal: true,
      locationName: true,
      poster: {
        select: {
          fullName: true,
          locationName: true,
        },
      },
    },
  });
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const need = await getNeedMeta(id);

  if (!need) {
    return {
      title: "Need Not Found",
      robots: { index: false, follow: false },
    };
  }

  const title = need.title;
  const category = need.needCategory ?? "General";
  const location = need.isLocal ? (need.locationName ?? "Central Coast, NSW") : "Online / Remote";
  const posterName = need.poster?.fullName ?? "Someone";
  const offerLabel =
    need.offerType === "nothing" ? "community ask" : `${need.offerType ?? "open"} exchange`;

  const description =
    need.description.length > 160 ? need.description.slice(0, 157) + "..." : need.description;

  const siteUrl = "https://antidosis.com";

  return {
    title,
    description: `${description} — Posted by ${posterName} in ${location}. ${category} · ${offerLabel} on antidosis.`,
    openGraph: {
      type: "article",
      locale: "en_AU",
      url: `${siteUrl}/needs/${need.id}`,
      siteName: "antidosis",
      title: `${title} — antidosis`,
      description,
      images: [
        {
          url: `/images/social-card.png`,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} — antidosis`,
      description,
      images: [`/images/social-card.png`],
    },
    alternates: {
      canonical: `${siteUrl}/needs/${need.id}`,
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}

export default async function NeedDetailPage({ params }: Props) {
  const { id } = await params;
  const need = await getNeedMeta(id);

  if (!need) {
    notFound();
  }

  return <NeedDetailClient needId={need.id} />;
}
