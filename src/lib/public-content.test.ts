import { beforeEach, describe, expect, it, vi } from "vitest";

import { getDirectoryProfiles } from "./public-content";

const mockFindMany = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    profile: {
      findMany: (...args: unknown[]) => mockFindMany(...args),
    },
  },
}));

function profileRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "p1",
    handle: "martin",
    fullName: "Martin Khoury",
    businessName: "Hekaweb",
    avatarUrl: null,
    directoryBio: "Websites and apps",
    locationName: "Noraville",
    publicPhone: null,
    businessPhone: null,
    businessEmail: null,
    businessSocialLinks: null,
    acceptedExchanges: null,
    businessRatingAvg: 9,
    businessRatingCount: 2,
    jobsCompleted: 3,
    isVerified: true,
    accountType: "business",
    listInPeople: true,
    abn: "51824753556",
    abnVerified: true,
    audienceSize: null,
    skills: [{ name: "Web Development" }],
    credentials: [],
    directorySpecialties: [{ profession: "web-developer", headline: null, attributes: null }],
    ...overrides,
  };
}

describe("getDirectoryProfiles — People tab", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFindMany.mockResolvedValue([]);
  });

  it("includes business accounts that opted into People (listInPeople)", async () => {
    await getDirectoryProfiles(undefined, "people");

    const where = mockFindMany.mock.calls[0][0].where;
    expect(where.OR).toEqual([{ accountType: "individual" }, { listInPeople: true }]);
    expect(where.accountType).toBeUndefined();
    expect(where.showInDirectory).toBe(true);
  });

  it("keeps the Businesses tab restricted to business accounts", async () => {
    await getDirectoryProfiles(undefined, "businesses");

    const where = mockFindMany.mock.calls[0][0].where;
    expect(where.accountType).toBe("business");
    expect(where.OR).toBeUndefined();
  });

  it("presents an opted-in business as a person under People", async () => {
    mockFindMany.mockResolvedValue([profileRow()]);

    const [card] = await getDirectoryProfiles(undefined, "people");

    expect(card.fullName).toBe("Martin Khoury");
    expect(card.businessName).toBeNull();
    expect(card.abn).toBeNull();
    expect(card.abnVerified).toBe(false);
  });

  it("keeps business identity intact under the Businesses tab", async () => {
    mockFindMany.mockResolvedValue([profileRow()]);

    const [card] = await getDirectoryProfiles(undefined, "businesses");

    expect(card.businessName).toBe("Hekaweb");
    expect(card.abn).toBe("51824753556");
    expect(card.abnVerified).toBe(true);
  });

  it("never leaks the raw listInPeople flag into directory cards", async () => {
    mockFindMany.mockResolvedValue([profileRow()]);

    const [card] = await getDirectoryProfiles(undefined, "people");

    expect("listInPeople" in card).toBe(false);
  });
});
