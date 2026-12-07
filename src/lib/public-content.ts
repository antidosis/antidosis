import type { Prisma } from "@prisma/client";

import { parseBusinessSocialLinks } from "@/lib/business-links";
import { EXCHANGE_MODE_VALUES } from "@/lib/categories";
import { parseExchangeModes } from "@/lib/exchange-modes";
import { prisma } from "@/lib/prisma";

export interface PublicNeedItem {
  id: string;
  title: string;
  createdAt: string;
  description: string;
  needCategory: string | null;
  offerType: string;
  offerDescription: string;
  isLocal: boolean;
  locationName: string | null;
  destinationName: string | null;
  urgency: number;
  allowUrgentContact: boolean;
  /** "personal" | "business" — business posts carry the snapshotted trading name. */
  postedAs: string;
  posterBusinessName: string | null;
  poster: {
    id: string;
    fullName: string | null;
    avatarUrl: string | null;
    ratingAvg: number;
    ratingCount: number;
    businessRatingAvg: number;
    businessRatingCount: number;
    locationName: string | null;
  };
  requiredSkills: { id: string; name: string }[];
  _count: { acceptances: number; views: number; watches: number };
  boostedUntil: string | null;
  boostTier: string | null;
}

export interface PublicNeedsResponse {
  needs: PublicNeedItem[];
  total: number;
  page: number;
  totalPages: number;
  limit: number;
  availableFilters: {
    offerTypes: string[];
    categories: string[];
    skills: string[];
  };
}

interface PublicNeedsQuery {
  q?: string;
  skill?: string;
  offerType?: string;
  location?: string;
  category?: string;
  page: number;
  limit: number;
}

export async function getPublicNeeds({
  q,
  skill,
  offerType,
  location,
  category,
  page,
  limit,
}: PublicNeedsQuery): Promise<PublicNeedsResponse> {
  const where: Prisma.NeedWhereInput = {
    status: "open",
    // Generosity lanes (and any dated need) disappear the moment they expire —
    // the daily sweep archives them, but the board must not wait for it.
    AND: [{ OR: [{ deadline: null }, { deadline: { gte: new Date() } }] }],
  };
  if (q) {
    where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
    ];
  }
  if (offerType) where.offerType = offerType;
  if (location) where.locationName = { contains: location, mode: "insensitive" };
  if (category && EXCHANGE_MODE_VALUES.includes(category)) where.needCategory = category;
  if (skill) where.requiredSkills = { some: { name: { contains: skill, mode: "insensitive" } } };
  // Content-screening quarantine: flagged posts stay the poster's but are
  // hidden from everyone until an admin clears the flag.
  where.moderationFlag = null;

  const [needs, total, offerTypesWithNeeds, categoriesWithNeeds, skillsWithNeeds] =
    await Promise.all([
      prisma.need.findMany({
        where,
        orderBy: [
          { boostedUntil: { sort: "desc", nulls: "last" } },
          { urgency: "desc" },
          { createdAt: "desc" },
        ],
        skip: (page - 1) * limit,
        take: limit,
        include: {
          poster: {
            select: {
              id: true,
              fullName: true,
              avatarUrl: true,
              ratingAvg: true,
              ratingCount: true,
              businessRatingAvg: true,
              businessRatingCount: true,
              locationName: true,
            },
          },
          requiredSkills: true,
          _count: { select: { acceptances: true, views: true, watches: true } },
        },
      }),
      prisma.need.count({ where }),
      prisma.need.findMany({
        where: { status: "open" },
        select: { offerType: true },
        distinct: ["offerType"],
      }),
      prisma.need.findMany({
        where: { status: "open", needCategory: { not: null } },
        select: { needCategory: true },
        distinct: ["needCategory"],
      }),
      prisma.$queryRaw<{ name: string }[]>`
        SELECT DISTINCT ns.name
        FROM need_skills ns
        INNER JOIN needs n ON ns.need_id = n.id
        WHERE n.status = 'open'
      `,
    ]);

  return {
    needs: needs.map((need) => ({
      ...need,
      createdAt: need.createdAt.toISOString(),
      boostedUntil: need.boostedUntil?.toISOString() ?? null,
    })),
    total,
    page,
    totalPages: Math.ceil(total / limit),
    limit,
    availableFilters: {
      offerTypes: offerTypesWithNeeds.map((need) => need.offerType),
      categories: categoriesWithNeeds
        .map((need) => need.needCategory)
        .filter((value): value is string => Boolean(value)),
      skills: skillsWithNeeds.map((skill) => skill.name),
    },
  };
}

/** Contact availability without the contact data — values are only served
 *  by the login-gated, rate-limited reveal endpoint. */
export interface DirectoryContactFlags {
  phone: boolean;
  email: boolean;
  website: boolean;
  /** Platform names only — URLs stay behind the reveal. */
  socials: string[];
}

export interface DirectoryProfile {
  id: string;
  /** Public @handle — powers short shareable listing URLs. */
  handle: string | null;
  fullName: string | null;
  /** Trading name — directory cards show this over fullName when set. */
  businessName: string | null;
  avatarUrl: string | null;
  /** The listing's own description — never the personal profile bio. */
  directoryBio: string | null;
  locationName: string | null;
  contact: DirectoryContactFlags;
  /** Accepted payment/exchange forms — keys from src/lib/exchange-modes.ts. */
  acceptedExchanges: string[];
  ratingAvg: number;
  ratingCount: number;
  jobsCompleted: number;
  giveawaysCompleted: number;
  isVerified: boolean;
  accountType: string;
  abn: string | null;
  abnVerified: boolean;
  audienceSize: number | null;
  skills: { name: string }[];
  credentials: { id: string }[];
  specialties: {
    profession: string;
    headline: string | null;
    attributes: string | null;
  }[];
}

export async function getDirectoryProfiles(
  query?: string,
  type?: string,
  profession?: string,
  exchange?: string
): Promise<DirectoryProfile[]> {
  const accountType = type === "businesses" ? "business" : type === "people" ? "individual" : null;
  const where: Prisma.ProfileWhereInput = {
    isVerified: true,
    mobileVerified: true,
    showInDirectory: true,
    bannedAt: null,
  };
  if (accountType === "business") {
    where.accountType = "business";
  } else if (accountType === "individual") {
    // People tab: individuals list via showInDirectory alone; business
    // accounts appear here too when they opt their personal profile in.
    where.OR = [{ accountType: "individual" }, { listInPeople: true }];
  }
  if (profession) {
    where.directorySpecialties = { some: { profession } };
  }
  if (exchange) {
    // Stored as a JSON array of keys — a quoted-contains match is exact per key.
    where.acceptedExchanges = { contains: `"${exchange.slice(0, 20)}"` };
  }
  if (query) {
    const search: Prisma.ProfileWhereInput = {
      OR: [
        { fullName: { contains: query, mode: "insensitive" } },
        { businessName: { contains: query, mode: "insensitive" } },
        { directoryBio: { contains: query, mode: "insensitive" } },
        { skills: { some: { name: { contains: query, mode: "insensitive" } } } },
        { locationName: { contains: query, mode: "insensitive" } },
      ],
    };
    // AND-combine so a profession filter and a text search narrow together
    // instead of overriding each other.
    const existingAnd = Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : [];
    where.AND = [...existingAnd, search];
  }

  const profiles = await prisma.profile.findMany({
    where,
    orderBy: { businessRatingAvg: "desc" },
    take: 100,
    select: {
      id: true,
      handle: true,
      fullName: true,
      businessName: true,
      avatarUrl: true,
      directoryBio: true,
      locationName: true,
      publicPhone: true,
      businessPhone: true,
      businessEmail: true,
      businessSocialLinks: true,
      acceptedExchanges: true,
      // Directory cards rank and display the BUSINESS reputation bucket —
      // personal reviews never surface here.
      businessRatingAvg: true,
      businessRatingCount: true,
      jobsCompleted: true,
      giveawaysCompleted: true,
      isVerified: true,
      accountType: true,
      listInPeople: true,
      abn: true,
      abnVerified: true,
      audienceSize: true,
      skills: { select: { name: true } },
      credentials: { where: { isPublic: true }, select: { id: true } },
      directorySpecialties: {
        select: { profession: true, headline: true, attributes: true },
      },
    },
  });

  return profiles.map(
    ({
      directorySpecialties,
      businessSocialLinks,
      acceptedExchanges,
      businessRatingAvg,
      businessRatingCount,
      listInPeople: _listInPeople,
      ...profile
    }) => {
      const { publicPhone, businessPhone, businessEmail, ...rest } = profile;
      // A business listed under People presents as a person — trading name
      // and ABN belong to the Businesses tab, not the personal card.
      const asPerson = type === "people" && profile.accountType === "business";
      return {
        ...rest,
        businessName: asPerson ? null : rest.businessName,
        ratingAvg: businessRatingAvg,
        ratingCount: businessRatingCount,
        contact: contactFlags(publicPhone, businessPhone, businessEmail, businessSocialLinks),
        specialties: directorySpecialties,
        acceptedExchanges: parseExchangeModes(acceptedExchanges),
        abn: profile.accountType === "business" && !asPerson ? profile.abn : null,
        abnVerified: profile.accountType === "business" && !asPerson ? profile.abnVerified : false,
        audienceSize: profile.accountType === "individual" ? profile.audienceSize : null,
      };
    }
  );
}

/** Reduce raw contact columns to availability flags — never the values. */
function contactFlags(
  publicPhone: string | null,
  businessPhone: string | null,
  businessEmail: string | null,
  businessSocialLinks: string | null
): DirectoryContactFlags {
  const links = parseBusinessSocialLinks(businessSocialLinks);
  return {
    phone: Boolean(businessPhone || publicPhone),
    email: Boolean(businessEmail),
    website: links.some((link) => link.platform.toLowerCase() === "website"),
    socials: links
      .filter((link) => link.platform.toLowerCase() !== "website")
      .map((link) => link.platform),
  };
}

/**
 * One live directory listing, or null when the profile is not a live directory
 * entry (unverified, hidden from the directory, or banned). Used by the
 * dedicated listing page — the same gates as the directory list apply.
 */
export async function getDirectoryProfile(id: string): Promise<DirectoryProfile | null> {
  const profile = await prisma.profile.findFirst({
    where: {
      id,
      isVerified: true,
      mobileVerified: true,
      showInDirectory: true,
      bannedAt: null,
    },
    select: {
      id: true,
      handle: true,
      fullName: true,
      businessName: true,
      avatarUrl: true,
      directoryBio: true,
      locationName: true,
      publicPhone: true,
      businessPhone: true,
      businessEmail: true,
      businessSocialLinks: true,
      acceptedExchanges: true,
      businessRatingAvg: true,
      businessRatingCount: true,
      jobsCompleted: true,
      giveawaysCompleted: true,
      isVerified: true,
      accountType: true,
      abn: true,
      abnVerified: true,
      audienceSize: true,
      skills: { select: { name: true } },
      credentials: { where: { isPublic: true }, select: { id: true } },
      directorySpecialties: {
        select: { profession: true, headline: true, attributes: true },
      },
    },
  });

  if (!profile) return null;
  const {
    directorySpecialties,
    businessSocialLinks,
    acceptedExchanges,
    businessRatingAvg,
    businessRatingCount,
    ...rest
  } = profile;
  const { publicPhone, businessPhone, businessEmail, ...safeRest } = rest;
  return {
    ...safeRest,
    ratingAvg: businessRatingAvg,
    ratingCount: businessRatingCount,
    contact: contactFlags(publicPhone, businessPhone, businessEmail, businessSocialLinks),
    specialties: directorySpecialties,
    acceptedExchanges: parseExchangeModes(acceptedExchanges),
    abn: profile.accountType === "business" ? profile.abn : null,
    abnVerified: profile.accountType === "business" ? profile.abnVerified : false,
    audienceSize: profile.accountType === "individual" ? profile.audienceSize : null,
  };
}
