import { type NextRequest } from "next/server";

import { describe, it, expect, vi, beforeEach } from "vitest";

import { GET, POST } from "./route";

const mockFindMany = vi.fn();
const mockCount = vi.fn();
const mockQueryRaw = vi.fn();
const mockNeedCreate = vi.fn();
const mockProfileFindUnique = vi.fn();
const mockSpecialtyCount = vi.fn();
const mockCredentialFindFirst = vi.fn();
const mockAuditLog = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    need: {
      findMany: (...args: unknown[]) => mockFindMany(...args),
      count: (...args: unknown[]) => mockCount(...args),
      create: (...args: unknown[]) => mockNeedCreate(...args),
    },
    profile: {
      findUnique: (...args: unknown[]) => mockProfileFindUnique(...args),
    },
    directorySpecialty: {
      count: (...args: unknown[]) => mockSpecialtyCount(...args),
    },
    credential: {
      findFirst: (...args: unknown[]) => mockCredentialFindFirst(...args),
    },
    $queryRaw: (...args: unknown[]) => mockQueryRaw(...args),
  },
}));

// ─── Regulated work mock ───
// Mirrors the decided contract of @/lib/regulated-work (detectRegulatedWork
// lands with the trust-and-safety workstream) so these tests pass regardless
// of landing order.
const mockDetectRegulatedWork = vi.fn();

vi.mock("@/lib/regulated-work", () => ({
  detectRegulatedWork: (...args: unknown[]) => mockDetectRegulatedWork(...args),
  credentialTypeLabel: (type: string) =>
    type === "wwcc" ? "Working With Children Check" : "criminal history check",
  regulatedRequirementMessage: (label: string, requirement: { audience: string }) =>
    `${label} listings involve work with ${requirement.audience} — a verified check is required.`,
}));

// ─── Email mock ───
const mockSendRegulatedWorkEmail = vi.fn();
const mockSendAdminAlert = vi.fn();

vi.mock("@/lib/email", () => ({
  sendRegulatedWorkEmail: (...args: unknown[]) => mockSendRegulatedWorkEmail(...args),
  sendAdminAlert: (...args: unknown[]) => mockSendAdminAlert(...args),
}));

const mockGetUser = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: () => ({
    auth: { getUser: () => mockGetUser() },
  }),
}));

const mockRateLimit = vi.fn();

vi.mock("@/lib/rate-limit", () => ({
  rateLimit: (...args: unknown[]) => mockRateLimit(...args),
  getRateLimitIdentifier: () => "test-id",
}));

vi.mock("@/lib/audit", () => ({
  auditLog: (...args: unknown[]) => mockAuditLog(...args),
  getClientInfo: () => ({ ip: "127.0.0.1", userAgent: "test" }),
}));

function makeRequest(url: string): NextRequest {
  return new Request(url) as NextRequest;
}

describe("GET /api/v1/needs", () => {
  beforeEach(() => {
    mockFindMany.mockReset();
    mockCount.mockReset();
    mockQueryRaw.mockReset();
  });

  it("returns needs list with pagination", async () => {
    mockFindMany.mockResolvedValueOnce([
      {
        id: "1",
        title: "Need plumber",
        createdAt: new Date("2026-11-20T00:00:00Z"),
        boostedUntil: null,
        poster: { fullName: "John" },
      },
    ]);
    mockCount.mockResolvedValueOnce(1);
    mockFindMany.mockResolvedValueOnce([{ offerType: "service" }]);
    mockFindMany.mockResolvedValueOnce([{ needCategory: "home" }]);
    mockQueryRaw.mockResolvedValueOnce([{ name: "plumbing" }]);

    const res = await GET(makeRequest("http://localhost/api/v1/needs"));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.needs).toHaveLength(1);
    expect(body.needs[0].title).toBe("Need plumber");
    expect(body.page).toBe(1);
    expect(body.totalPages).toBe(1);
    expect(body.availableFilters.offerTypes).toContain("service");
  });

  it("filters by search query", async () => {
    mockFindMany.mockResolvedValueOnce([]);
    mockCount.mockResolvedValueOnce(0);
    mockFindMany.mockResolvedValueOnce([]);
    mockFindMany.mockResolvedValueOnce([]);
    mockQueryRaw.mockResolvedValueOnce([]);

    await GET(makeRequest("http://localhost/api/v1/needs?q=plumber"));

    const firstCall = mockFindMany.mock.calls[0][0];
    expect(firstCall.where.OR).toEqual([
      { title: { contains: "plumber", mode: "insensitive" } },
      { description: { contains: "plumber", mode: "insensitive" } },
    ]);
  });

  it("filters by offer type", async () => {
    mockFindMany.mockResolvedValueOnce([]);
    mockCount.mockResolvedValueOnce(0);
    mockFindMany.mockResolvedValueOnce([]);
    mockFindMany.mockResolvedValueOnce([]);
    mockQueryRaw.mockResolvedValueOnce([]);

    await GET(makeRequest("http://localhost/api/v1/needs?type=service"));

    const firstCall = mockFindMany.mock.calls[0][0];
    expect(firstCall.where.offerType).toBe("service");
  });

  it("filters by location", async () => {
    mockFindMany.mockResolvedValueOnce([]);
    mockCount.mockResolvedValueOnce(0);
    mockFindMany.mockResolvedValueOnce([]);
    mockFindMany.mockResolvedValueOnce([]);
    mockQueryRaw.mockResolvedValueOnce([]);

    await GET(makeRequest("http://localhost/api/v1/needs?location=Terrigal"));

    const firstCall = mockFindMany.mock.calls[0][0];
    expect(firstCall.where.locationName).toEqual({
      contains: "Terrigal",
      mode: "insensitive",
    });
  });

  it("filters by skill", async () => {
    mockFindMany.mockResolvedValueOnce([]);
    mockCount.mockResolvedValueOnce(0);
    mockFindMany.mockResolvedValueOnce([]);
    mockFindMany.mockResolvedValueOnce([]);
    mockQueryRaw.mockResolvedValueOnce([]);

    await GET(makeRequest("http://localhost/api/v1/needs?skill=plumbing"));

    const firstCall = mockFindMany.mock.calls[0][0];
    expect(firstCall.where.requiredSkills).toEqual({
      some: { name: { contains: "plumbing", mode: "insensitive" } },
    });
  });

  it("limits page size to 50", async () => {
    mockFindMany.mockResolvedValueOnce([]);
    mockCount.mockResolvedValueOnce(0);
    mockFindMany.mockResolvedValueOnce([]);
    mockFindMany.mockResolvedValueOnce([]);
    mockQueryRaw.mockResolvedValueOnce([]);

    await GET(makeRequest("http://localhost/api/v1/needs?limit=100"));

    const firstCall = mockFindMany.mock.calls[0][0];
    expect(firstCall.take).toBe(50);
  });

  it("sets cache headers", async () => {
    mockFindMany.mockResolvedValueOnce([]);
    mockCount.mockResolvedValueOnce(0);
    mockFindMany.mockResolvedValueOnce([]);
    mockFindMany.mockResolvedValueOnce([]);
    mockQueryRaw.mockResolvedValueOnce([]);

    const res = await GET(makeRequest("http://localhost/api/v1/needs"));

    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("includes x-request-id header", async () => {
    mockFindMany.mockResolvedValueOnce([]);
    mockCount.mockResolvedValueOnce(0);
    mockFindMany.mockResolvedValueOnce([]);
    mockFindMany.mockResolvedValueOnce([]);
    mockQueryRaw.mockResolvedValueOnce([]);

    const res = await GET(makeRequest("http://localhost/api/v1/needs"));

    expect(res.headers.get("x-request-id")).toMatch(/^\w+-\w+$/);
  });
});

describe("POST /api/v1/needs (participation gate)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDetectRegulatedWork.mockReturnValue(null);
    mockGetUser.mockResolvedValue({
      data: {
        user: { id: "user-1", email: "test@example.com", email_confirmed_at: "2024-01-01" },
      },
      error: null,
    });
  });

  function makePost(body?: Record<string, unknown>): NextRequest {
    return new Request("http://localhost/api/v1/needs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    }) as NextRequest;
  }

  it("returns 403 MOBILE_NOT_VERIFIED when the poster has no verified mobile", async () => {
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: false,
      bannedAt: null,
    });

    const res = await POST(makePost({ title: "x" }));
    const body = await res.json();

    expect(res.status).toBe(403);
    expect(body.code).toBe("MOBILE_NOT_VERIFIED");
    expect(mockRateLimit).not.toHaveBeenCalled();
    expect(mockFindMany).not.toHaveBeenCalled();
  });

  it("returns 403 ACCOUNT_SUSPENDED for banned profiles", async () => {
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: new Date("2026-01-01"),
    });

    const res = await POST(makePost({ title: "x" }));
    const body = await res.json();

    expect(res.status).toBe(403);
    expect(body.code).toBe("ACCOUNT_SUSPENDED");
    expect(mockRateLimit).not.toHaveBeenCalled();
  });

  it("joins Zod issue messages into the error string on invalid input", async () => {
    mockRateLimit.mockResolvedValue({ allowed: true });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
      mobile: "+61400000000",
    });

    const res = await POST(makePost({}));
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.error).not.toBe("Invalid request");
    expect(body.error).toContain("title:");
    expect(body.error).toContain("description:");
    expect(mockNeedCreate).not.toHaveBeenCalled();
  });

  it("stores urgency and opt-in contact without copying the phone number", async () => {
    mockRateLimit.mockResolvedValue({ allowed: true });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
      mobile: "+61400000000",
    });
    mockNeedCreate.mockImplementation(({ data }) => ({
      id: "need-1",
      ...data,
      requiredSkills: [],
    }));

    const res = await POST(
      makePost({
        title: "Broken down on the roadside",
        description: "My car will not start and I need a jump start.",
        offerType: "money",
        offerDescription: "$50 for your time",
        isLocal: true,
        locationName: "terrigal_2260",
        urgency: 9,
        allowUrgentContact: true,
        requiredSkills: [],
        images: [],
        offerImages: [],
      })
    );

    expect(res.status).toBe(201);
    expect(mockNeedCreate).toHaveBeenCalledOnce();
    const createData = mockNeedCreate.mock.calls[0][0].data;
    expect(createData.urgency).toBe(9);
    expect(createData.allowUrgentContact).toBe(true);
    expect(createData).not.toHaveProperty("mobile");
  });

  it("rejects urgent contact when no verified mobile is available", async () => {
    mockRateLimit.mockResolvedValue({ allowed: true });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
      mobile: null,
    });

    const res = await POST(
      makePost({
        title: "Urgent roadside help",
        description: "I need somebody nearby to help with my vehicle.",
        offerType: "money",
        offerDescription: "$50",
        isLocal: true,
        locationName: "terrigal_2260",
        urgency: 8,
        allowUrgentContact: true,
      })
    );

    expect(res.status).toBe(400);
    expect(mockNeedCreate).not.toHaveBeenCalled();
  });

  it("giveaway needs strip dollar values and never store consideration", async () => {
    mockRateLimit.mockResolvedValue({ allowed: true });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
      mobile: "+61400000000",
    });
    mockNeedCreate.mockImplementation(({ data }) => ({
      id: "need-1",
      ...data,
      requiredSkills: [],
    }));

    const res = await POST(
      makePost({
        title: "Free lemon tree — just come grab it",
        description: "Healthy potted lemon tree, moving house and can't take it.",
        offerType: "item",
        offerDescription: "Free — pickup Noraville",
        needCategory: "free-giveaway",
        isLocal: true,
        locationName: "noraville_2263",
        needValue: 80,
        offerValue: 80,
        requiredSkills: [],
        images: [],
        offerImages: [],
      })
    );

    expect(res.status).toBe(201);
    const createData = mockNeedCreate.mock.calls[0][0].data;
    expect(createData.needCategory).toBe("free-giveaway");
    expect(createData.offerValue).toBeNull();
    expect(createData.needValue).toBeNull();
  });

  it("coerces requiresContract to false when creating a giveaway", async () => {
    mockRateLimit.mockResolvedValue({ allowed: true });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
      mobile: "+61400000000",
    });
    mockNeedCreate.mockImplementation(({ data }) => ({
      id: "need-1",
      ...data,
      requiredSkills: [],
    }));

    const res = await POST(
      makePost({
        title: "Free lemon tree — just come grab it",
        description: "Healthy potted lemon tree, moving house and can't take it.",
        offerType: "item",
        offerDescription: "Free — pickup Noraville",
        needCategory: "free-giveaway",
        isLocal: true,
        locationName: "noraville_2263",
        requiresContract: true,
        requiredSkills: [],
        images: [],
        offerImages: [],
      })
    );

    expect(res.status).toBe(201);
    const createData = mockNeedCreate.mock.calls[0][0].data;
    expect(createData.needCategory).toBe("free-giveaway");
    expect(createData.requiresContract).toBe(false);
  });

  it("rejects a giveaway that offers money", async () => {
    mockRateLimit.mockResolvedValue({ allowed: true });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
      mobile: "+61400000000",
    });

    const res = await POST(
      makePost({
        title: "Free money giveaway",
        description: "This should never be accepted by the API at all.",
        offerType: "money",
        offerDescription: "$100 free",
        needCategory: "free-giveaway",
        isLocal: true,
        locationName: "noraville_2263",
        requiredSkills: [],
        images: [],
        offerImages: [],
      })
    );

    expect(res.status).toBe(400);
    expect(mockNeedCreate).not.toHaveBeenCalled();
  });

  it("persists needValue and availableDays when provided", async () => {
    mockRateLimit.mockResolvedValue({ allowed: true });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
      mobile: "+61400000000",
    });
    mockNeedCreate.mockImplementation(({ data }) => ({
      id: "need-1",
      ...data,
      requiredSkills: [],
    }));

    const res = await POST(
      makePost({
        title: "Garden refresh before spring",
        description: "Weeding, mulching and planting out the front beds.",
        offerType: "money",
        offerDescription: "$120 cash",
        isLocal: true,
        locationName: "terrigal_2260",
        needValue: 240,
        availableDays: ["sat", "sun"],
        requiredSkills: [],
        images: [],
        offerImages: [],
      })
    );

    expect(res.status).toBe(201);
    const createData = mockNeedCreate.mock.calls[0][0].data;
    expect(createData.needValue).toBe(240);
    expect(createData.availableDays).toBe('["sat","sun"]');
  });

  it("stores null needValue and availableDays when omitted", async () => {
    mockRateLimit.mockResolvedValue({ allowed: true });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
      mobile: "+61400000000",
    });
    mockNeedCreate.mockImplementation(({ data }) => ({
      id: "need-1",
      ...data,
      requiredSkills: [],
    }));

    const res = await POST(
      makePost({
        title: "Garden refresh before spring",
        description: "Weeding, mulching and planting out the front beds.",
        offerType: "money",
        offerDescription: "$120 cash",
        isLocal: true,
        locationName: "terrigal_2260",
        requiredSkills: [],
        images: [],
        offerImages: [],
      })
    );

    expect(res.status).toBe(201);
    const createData = mockNeedCreate.mock.calls[0][0].data;
    expect(createData.needValue).toBeNull();
    expect(createData.availableDays).toBeNull();
  });

  it("rejects an out-of-range needValue and unknown weekday codes", async () => {
    mockRateLimit.mockResolvedValue({ allowed: true });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
      mobile: "+61400000000",
    });

    const base = {
      title: "Garden refresh before spring",
      description: "Weeding, mulching and planting out the front beds.",
      offerType: "money",
      offerDescription: "$120 cash",
      isLocal: true,
      locationName: "terrigal_2260",
    };

    const tooBig = await POST(makePost({ ...base, needValue: 2_000_000 }));
    expect(tooBig.status).toBe(400);

    const badDay = await POST(makePost({ ...base, availableDays: ["funday"] }));
    expect(badDay.status).toBe(400);
    expect(mockNeedCreate).not.toHaveBeenCalled();
  });
});

describe("POST /api/v1/needs (business posting)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDetectRegulatedWork.mockReturnValue(null);
    mockGetUser.mockResolvedValue({
      data: {
        user: { id: "user-1", email: "test@example.com", email_confirmed_at: "2024-01-01" },
      },
      error: null,
    });
    mockRateLimit.mockResolvedValue({ allowed: true });
    mockNeedCreate.mockImplementation(({ data }) => ({
      id: "need-1",
      ...data,
      requiredSkills: [],
    }));
  });

  function makePost(body: Record<string, unknown>): NextRequest {
    return new Request("http://localhost/api/v1/needs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }) as NextRequest;
  }

  const businessProfile = {
    id: "profile-1",
    mobileVerified: true,
    bannedAt: null,
    mobile: "+61400000000",
    accountType: "business",
    abn: "12345678901",
    businessName: "Acme Plumbing",
    fullName: "Martin K",
    showInDirectory: true,
  };

  const validBody = {
    title: "Office cleaned weekly",
    description: "Looking for a cleaner for our office, once a week ongoing.",
    offerType: "money",
    offerDescription: "$60 per visit",
    isLocal: true,
    locationName: "terrigal_2260",
    requiredSkills: [],
    images: [],
    offerImages: [],
  };

  it("snapshots the business identity when posting as a business", async () => {
    mockProfileFindUnique.mockResolvedValue(businessProfile);
    mockSpecialtyCount.mockResolvedValue(1);

    const res = await POST(makePost({ ...validBody, postedAs: "business" }));

    expect(res.status).toBe(201);
    const createData = mockNeedCreate.mock.calls[0][0].data;
    expect(createData.postedAs).toBe("business");
    expect(createData.posterBusinessName).toBe("Acme Plumbing");
    expect(createData.posterAbn).toBe("12345678901");
  });

  it("falls back to the member's name when no trading name is set", async () => {
    mockProfileFindUnique.mockResolvedValue({ ...businessProfile, businessName: null });
    mockSpecialtyCount.mockResolvedValue(2);

    const res = await POST(makePost({ ...validBody, postedAs: "business" }));

    expect(res.status).toBe(201);
    const createData = mockNeedCreate.mock.calls[0][0].data;
    expect(createData.posterBusinessName).toBe("Martin K");
  });

  it("rejects business posting without a claimed specialty", async () => {
    mockProfileFindUnique.mockResolvedValue(businessProfile);
    mockSpecialtyCount.mockResolvedValue(0);

    const res = await POST(makePost({ ...validBody, postedAs: "business" }));
    const body = await res.json();

    expect(res.status).toBe(403);
    expect(body.code).toBe("BUSINESS_POSTING_NOT_AVAILABLE");
    expect(mockNeedCreate).not.toHaveBeenCalled();
  });

  it("rejects business posting when the directory listing is hidden", async () => {
    mockProfileFindUnique.mockResolvedValue({ ...businessProfile, showInDirectory: false });
    mockSpecialtyCount.mockResolvedValue(1);

    const res = await POST(makePost({ ...validBody, postedAs: "business" }));
    const body = await res.json();

    expect(res.status).toBe(403);
    expect(body.code).toBe("BUSINESS_POSTING_NOT_AVAILABLE");
    expect(mockNeedCreate).not.toHaveBeenCalled();
  });

  it("rejects business posting for individual accounts", async () => {
    mockProfileFindUnique.mockResolvedValue({
      ...businessProfile,
      accountType: "individual",
      abn: null,
    });
    mockSpecialtyCount.mockResolvedValue(0);

    const res = await POST(makePost({ ...validBody, postedAs: "business" }));

    expect(res.status).toBe(403);
    expect(mockNeedCreate).not.toHaveBeenCalled();
  });

  it("defaults to personal posting with no business snapshot", async () => {
    mockProfileFindUnique.mockResolvedValue(businessProfile);
    mockSpecialtyCount.mockResolvedValue(1);

    const res = await POST(makePost(validBody));

    expect(res.status).toBe(201);
    const createData = mockNeedCreate.mock.calls[0][0].data;
    expect(createData.postedAs).toBe("personal");
    expect(createData.posterBusinessName).toBeNull();
    expect(createData.posterAbn).toBeNull();
  });
});

describe("POST /api/v1/needs (community asks)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCount.mockReset();
    mockDetectRegulatedWork.mockReturnValue(null);
    mockGetUser.mockResolvedValue({
      data: {
        user: { id: "user-1", email: "test@example.com", email_confirmed_at: "2024-01-01" },
      },
      error: null,
    });
    mockRateLimit.mockResolvedValue({ allowed: true });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
      mobile: "+61400000000",
    });
    mockNeedCreate.mockImplementation(({ data }) => ({
      id: "need-1",
      ...data,
      requiredSkills: [],
    }));
  });

  function makePost(body: Record<string, unknown>): NextRequest {
    return new Request("http://localhost/api/v1/needs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }) as NextRequest;
  }

  const askBody = {
    title: "Can't afford a plumber — leaking tap",
    description: "Single parent, the kitchen tap won't stop dripping and I can't pay a plumber.",
    offerType: "nothing",
    offerDescription: "Nothing offered in return — asking for a hand",
    needCategory: "gift-request",
    isLocal: true,
    locationName: "terrigal_2260",
    requiredSkills: [],
    images: [],
    offerImages: [],
  };

  it("creates an ask with contracts coerced off and dollar values stripped", async () => {
    mockCount.mockResolvedValue(0);

    const res = await POST(
      makePost({ ...askBody, requiresContract: true, offerValue: 50, needValue: 80 })
    );

    expect(res.status).toBe(201);
    const createData = mockNeedCreate.mock.calls[0][0].data;
    expect(createData.needCategory).toBe("gift-request");
    expect(createData.offerType).toBe("nothing");
    expect(createData.requiresContract).toBe(false);
    expect(createData.offerValue).toBeNull();
    expect(createData.needValue).toBeNull();
  });

  it("rejects an ask that offers something in return", async () => {
    const res = await POST(makePost({ ...askBody, offerType: "service" }));
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.error).toContain("offers nothing in return");
    expect(mockNeedCreate).not.toHaveBeenCalled();
    expect(mockCount).not.toHaveBeenCalled();
  });

  it("rejects an ask once the member has 3 open community asks", async () => {
    mockCount.mockResolvedValue(3);

    const res = await POST(makePost(askBody));
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.error).toContain("giving is unlimited, asking is rationed");
    expect(mockCount).toHaveBeenCalledWith({
      where: expect.objectContaining({
        posterId: "profile-1",
        status: "open",
        needCategory: "gift-request",
        OR: [{ deadline: null }, { deadline: { gte: expect.any(Date) } }],
      }),
    });
    expect(mockNeedCreate).not.toHaveBeenCalled();
  });

  it("creates an ask under the open-ask limit", async () => {
    mockCount.mockResolvedValue(2);

    const res = await POST(makePost(askBody));

    expect(res.status).toBe(201);
    expect(mockNeedCreate).toHaveBeenCalledOnce();
  });

  it("assigns asks a fixed 14-day server expiry and ignores any client deadline", async () => {
    mockCount.mockResolvedValue(0);

    const res = await POST(makePost({ ...askBody, deadline: "2030-01-01" }));

    expect(res.status).toBe(201);
    const deadline = mockNeedCreate.mock.calls[0][0].data.deadline as Date;
    expect(deadline.getTime()).toBeGreaterThan(Date.now() + 13 * 24 * 60 * 60_000);
    expect(deadline.getTime()).toBeLessThanOrEqual(Date.now() + 14 * 24 * 60 * 60_000);
  });

  it("gives giveaways a 30-day default expiry and keeps a picked valid-until", async () => {
    const giveawayBody = {
      title: "Free lemon tree — just come grab it",
      description: "Healthy lemon tree, digging it out this weekend, pickup only.",
      offerType: "item",
      offerDescription: "Free — pickup Terrigal",
      needCategory: "free-giveaway",
      isLocal: true,
      locationName: "terrigal_2260",
      requiredSkills: [],
      images: ["https://cdn.example.com/need-photo.jpg"],
      offerImages: ["https://cdn.example.com/lemons.jpg"],
      urgency: 9,
      allowUrgentContact: true,
    };

    const res = await POST(makePost(giveawayBody));
    expect(res.status).toBe(201);
    const defaultDeadline = mockNeedCreate.mock.calls[0][0].data.deadline as Date;
    expect(defaultDeadline.getTime()).toBeGreaterThan(Date.now() + 29 * 24 * 60 * 60_000);
    expect(defaultDeadline.getTime()).toBeLessThanOrEqual(Date.now() + 30 * 24 * 60 * 60_000);
    // A giveaway's need side is "nothing" — need-photos are stripped, offer
    // photos (the thing given away) survive.
    expect(mockNeedCreate.mock.calls[0][0].data.images).toEqual([]);
    expect(mockNeedCreate.mock.calls[0][0].data.offerImages).toEqual([
      "https://cdn.example.com/lemons.jpg",
    ]);
    // Giveaways run on a valid-until date, not the urgency meter.
    expect(mockNeedCreate.mock.calls[0][0].data.urgency).toBe(0);
    expect(mockNeedCreate.mock.calls[0][0].data.allowUrgentContact).toBe(false);

    const picked = new Date(Date.now() + 10 * 24 * 60 * 60_000);
    const res2 = await POST(makePost({ ...giveawayBody, deadline: picked.toISOString() }));
    expect(res2.status).toBe(201);
    expect((mockNeedCreate.mock.calls[1][0].data.deadline as Date).getTime()).toBe(
      picked.getTime()
    );
  });

  it("rejects a giveaway with offerType nothing — a giveaway needs something to give", async () => {
    const res = await POST(
      makePost({
        title: "Free plants — just come grab them",
        description: "Healthy potted plants, moving house and can't take them.",
        offerType: "nothing",
        offerDescription: "Free — pickup Terrigal",
        needCategory: "free-giveaway",
        isLocal: true,
        locationName: "terrigal_2260",
        requiredSkills: [],
        images: [],
        offerImages: [],
      })
    );
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.error).toContain("something to give");
    expect(mockNeedCreate).not.toHaveBeenCalled();
  });
});

describe("POST /api/v1/needs (regulated work gate)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: {
        user: { id: "user-1", email: "test@example.com", email_confirmed_at: "2024-01-01" },
      },
      error: null,
    });
    mockRateLimit.mockResolvedValue({ allowed: true });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
      mobile: "+61400000000",
    });
    mockNeedCreate.mockImplementation(({ data }) => ({
      id: "need-1",
      ...data,
      requiredSkills: [],
    }));
    mockDetectRegulatedWork.mockReturnValue({
      profession: "babysitter",
      requirement: { credentialTypes: ["wwcc"], audience: "children" },
    });
  });

  function makePost(body: Record<string, unknown>): NextRequest {
    return new Request("http://localhost/api/v1/needs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }) as NextRequest;
  }

  const validBody = {
    title: "Babysitter for Friday night",
    description: "Looking for someone to watch our two kids on Friday evening.",
    offerType: "money",
    offerDescription: "$30/hour",
    isLocal: true,
    locationName: "terrigal_2260",
    requiredSkills: [],
    images: [],
    offerImages: [],
  };

  it("returns 403 REGULATED_CREDENTIAL_REQUIRED without a verified credential", async () => {
    mockCredentialFindFirst.mockResolvedValue(null);

    const res = await POST(makePost(validBody));
    const body = await res.json();

    expect(res.status).toBe(403);
    expect(body.code).toBe("REGULATED_CREDENTIAL_REQUIRED");
    expect(mockNeedCreate).not.toHaveBeenCalled();
    expect(mockCredentialFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          profileId: "profile-1",
          type: { in: ["wwcc"] },
          isVerified: true,
        }),
      })
    );
  });

  it("emails the member the missing credential steps and alerts the admin inbox", async () => {
    mockCredentialFindFirst.mockResolvedValue(null);

    const res = await POST(makePost(validBody));

    expect(res.status).toBe(403);
    expect(mockSendRegulatedWorkEmail).toHaveBeenCalledWith(
      "test@example.com",
      "Babysitter for Friday night",
      "Working With Children Check",
      expect.arrayContaining([expect.stringContaining("Trust & ID")])
    );
    expect(mockSendAdminAlert).toHaveBeenCalledWith(
      "Regulated work attempt blocked",
      expect.arrayContaining([
        expect.stringContaining("test@example.com"),
        expect.stringContaining("Babysitter for Friday night"),
        expect.stringContaining("Working With Children Check"),
      ])
    );
  });

  it("posts the need when a matching verified credential exists", async () => {
    mockCredentialFindFirst.mockResolvedValue({ id: "cred-1" });

    const res = await POST(makePost(validBody));

    expect(res.status).toBe(201);
    expect(mockNeedCreate).toHaveBeenCalledOnce();
    expect(mockSendRegulatedWorkEmail).not.toHaveBeenCalled();
    expect(mockSendAdminAlert).not.toHaveBeenCalled();
  });
});

describe("POST /api/v1/needs (offers v2)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDetectRegulatedWork.mockReturnValue(null);
    mockRateLimit.mockResolvedValue({ allowed: true });
    mockGetUser.mockResolvedValue({
      data: {
        user: { id: "user-1", email: "test@example.com", email_confirmed_at: "2024-01-01" },
      },
      error: null,
    });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
      mobile: "+61400000000",
    });
    mockNeedCreate.mockImplementation(({ data }: { data: Record<string, unknown> }) => ({
      id: "need-1",
      ...data,
      requiredSkills: [],
    }));
  });

  function makePost(body?: Record<string, unknown>): NextRequest {
    return new Request("http://localhost/api/v1/needs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    }) as NextRequest;
  }

  const base = {
    title: "Need a whipper snipper",
    description: "My edges are out of control and the landlord is visiting.",
    isLocal: true,
    locationName: "terrigal_2260",
    requiredSkills: [],
    images: [],
    offerImages: [],
  };

  it("persists offer lines and mirrors the primary into the legacy columns", async () => {
    const offers = [
      { type: "service", description: "SEO work on your website", valueLow: 300, valueHigh: null },
      { type: "service", description: "A pentest of your app", valueLow: 400, valueHigh: 600 },
      { type: "money", description: "$20 cash", valueLow: 20, valueHigh: null },
    ];
    const res = await POST(
      makePost({
        ...base,
        offerType: "service",
        offerDescription: "SEO work on your website",
        offers,
      })
    );

    expect(res.status).toBe(201);
    const createData = mockNeedCreate.mock.calls[0][0].data;
    expect(createData.offers).toHaveLength(3);
    expect(createData.offers[1].valueHigh).toBe(600);
    // Primary (first line) mirrors into the legacy columns for mobile/SERR.
    expect(createData.offerType).toBe("service");
    expect(createData.offerDescription).toBe("SEO work on your website");
    expect(createData.offerValue).toBe(300);
  });

  it("rejects more than three offer lines", async () => {
    const offers = Array.from({ length: 4 }, (_, i) => ({
      type: "service",
      description: `Offer number ${i + 1}`,
    }));
    const res = await POST(
      makePost({ ...base, offerType: "service", offerDescription: "x", offers })
    );

    expect(res.status).toBe(400);
    expect(mockNeedCreate).not.toHaveBeenCalled();
  });

  it("rejects an offer line whose upper value is below its lower value", async () => {
    const offers = [{ type: "service", description: "SEO work", valueLow: 300, valueHigh: 100 }];
    const res = await POST(
      makePost({ ...base, offerType: "service", offerDescription: "x", offers })
    );

    expect(res.status).toBe(400);
    expect(mockNeedCreate).not.toHaveBeenCalled();
  });

  it("rejects a community ask that carries offer lines", async () => {
    const res = await POST(
      makePost({
        ...base,
        title: "Need help moving a fridge",
        needCategory: "gift-request",
        offerType: "nothing",
        offerDescription: "Nothing in return",
        offers: [{ type: "money", description: "$20", valueLow: 20 }],
      })
    );

    expect(res.status).toBe(400);
    expect(mockNeedCreate).not.toHaveBeenCalled();
  });

  it("stores a giveaway's offer lines with dollar values stripped", async () => {
    const res = await POST(
      makePost({
        ...base,
        title: "Free whipper snipper",
        needCategory: "free-giveaway",
        offerType: "item",
        offerDescription: "Free whipper snipper",
        offers: [{ type: "item", description: "Free whipper snipper", valueLow: 150 }],
      })
    );

    expect(res.status).toBe(201);
    const createData = mockNeedCreate.mock.calls[0][0].data;
    expect(createData.offers).toEqual([
      { type: "item", description: "Free whipper snipper", valueLow: null, valueHigh: null },
    ]);
    expect(createData.offerValue).toBeNull();
  });

  it("persists the ask-worth range and rejects an inverted range", async () => {
    const ok = await POST(
      makePost({
        ...base,
        offerType: "money",
        offerDescription: "$50",
        needValue: 150,
        needValueHigh: 300,
      })
    );
    expect(ok.status).toBe(201);
    const createData = mockNeedCreate.mock.calls[0][0].data;
    expect(createData.needValueLow).toBe(150);
    expect(createData.needValueHigh).toBe(300);
    expect(createData.needValue).toBe(150);

    mockNeedCreate.mockClear();
    const bad = await POST(
      makePost({
        ...base,
        offerType: "money",
        offerDescription: "$50",
        needValue: 300,
        needValueHigh: 150,
      })
    );
    expect(bad.status).toBe(400);
    expect(mockNeedCreate).not.toHaveBeenCalled();
  });
});

describe("POST /api/v1/needs (content screening)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDetectRegulatedWork.mockReturnValue(null);
    mockRateLimit.mockResolvedValue({ allowed: true });
    mockGetUser.mockResolvedValue({
      data: {
        user: { id: "user-1", email: "test@example.com", email_confirmed_at: "2024-01-01" },
      },
      error: null,
    });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
      mobile: "+61400000000",
    });
    mockNeedCreate.mockImplementation(({ data }: { data: Record<string, unknown> }) => ({
      id: "need-1",
      ...data,
      requiredSkills: [],
    }));
  });

  function makePost(body?: Record<string, unknown>): NextRequest {
    return new Request("http://localhost/api/v1/needs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    }) as NextRequest;
  }

  const base = {
    title: "Help in the garden",
    description: "Two hours of weeding and mulching before Saturday.",
    offerType: "money",
    offerDescription: "$50 cash",
    isLocal: true,
    locationName: "terrigal_2260",
    requiredSkills: [],
    images: [],
    offerImages: [],
  };

  it("deny-tier terms reject the post with PROHIBITED_CONTENT and alert the admin", async () => {
    const res = await POST(makePost({ ...base, title: "Escort services available tonight" }));
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.code).toBe("PROHIBITED_CONTENT");
    expect(body.error).toContain("never permitted");
    expect(mockNeedCreate).not.toHaveBeenCalled();
    expect(mockSendAdminAlert).toHaveBeenCalledWith(
      "Prohibited content blocked at posting",
      expect.arrayContaining([expect.stringContaining("escort")])
    );
  });

  it("flag-tier terms quarantine the post: created, flagged, hidden, alerted", async () => {
    const res = await POST(
      makePost({
        ...base,
        title: "Relaxing massage after your garden help",
        description: "Two hours of weeding and mulching, then a full service massage.",
      })
    );

    expect(res.status).toBe(201);
    const createData = mockNeedCreate.mock.calls[0][0].data;
    expect(createData.moderationFlag).toBe("adult:full service");
    expect(createData.moderationFlaggedAt).toBeInstanceOf(Date);
    expect(mockSendAdminAlert).toHaveBeenCalledWith(
      "Post quarantined for content review",
      expect.arrayContaining([expect.stringContaining("adult:full service")])
    );
  });

  it("clean posts carry no flag", async () => {
    const res = await POST(makePost(base));

    expect(res.status).toBe(201);
    const createData = mockNeedCreate.mock.calls[0][0].data;
    expect(createData.moderationFlag).toBeNull();
  });
});

describe("POST /api/v1/needs (offer selection modes)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDetectRegulatedWork.mockReturnValue(null);
    mockRateLimit.mockResolvedValue({ allowed: true });
    mockGetUser.mockResolvedValue({
      data: {
        user: { id: "user-1", email: "test@example.com", email_confirmed_at: "2024-01-01" },
      },
      error: null,
    });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
      mobile: "+61400000000",
    });
    mockNeedCreate.mockImplementation(({ data }: { data: Record<string, unknown> }) => ({
      id: "need-1",
      ...data,
      requiredSkills: [],
    }));
  });

  function makePost(body?: Record<string, unknown>): NextRequest {
    return new Request("http://localhost/api/v1/needs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    }) as NextRequest;
  }

  const base = {
    title: "Full website overhaul",
    description: "Five-page site, mobile-ready, done before the market season opens.",
    offerType: "money",
    offerDescription: "$500 cash",
    isLocal: true,
    locationName: "terrigal_2260",
    requiredSkills: [],
    images: [],
    offerImages: [],
    offers: [
      { type: "money", description: "$500 cash", valueLow: 500, valueHigh: null },
      { type: "service", description: "Two design sprints", valueLow: 250, valueHigh: null },
      { type: "item", description: "A near-new whipper snipper", valueLow: 250, valueHigh: null },
    ],
  };

  it("persists offer_selection with 2+ offers, defaulting to pick_one", async () => {
    const res = await POST(makePost(base));
    expect(res.status).toBe(201);
    expect(mockNeedCreate.mock.calls[0][0].data.offerSelection).toBe("pick_one");

    mockNeedCreate.mockClear();
    const bundle = await POST(makePost({ ...base, offerSelection: "bundle" }));
    expect(bundle.status).toBe(201);
    expect(mockNeedCreate.mock.calls[0][0].data.offerSelection).toBe("bundle");
  });

  it("single-offer posts carry no selection mode", async () => {
    const res = await POST(
      makePost({
        ...base,
        offers: [{ type: "money", description: "$500 cash", valueLow: 500 }],
        offerSelection: "bundle",
      })
    );
    expect(res.status).toBe(201);
    expect(mockNeedCreate.mock.calls[0][0].data.offerSelection).toBeNull();
  });
});
