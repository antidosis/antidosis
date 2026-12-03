import { type NextRequest } from "next/server";

import { describe, it, expect, vi, beforeEach } from "vitest";

import { GET, PATCH, DELETE } from "./route";

// ─── Prisma mocks ───
const mockNeedFindUnique = vi.fn();
const mockNeedUpdate = vi.fn();
const mockNeedDelete = vi.fn();
const mockNeedCount = vi.fn();
const mockProfileFindUnique = vi.fn();
const mockTransaction = vi.fn();
const mockNeedSkillDeleteMany = vi.fn();
const mockNeedWatchFindUnique = vi.fn();
const mockAcceptanceCount = vi.fn();
const mockAcceptanceFindMany = vi.fn();
const mockContractFindMany = vi.fn();
const mockSpecialtyCount = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    need: {
      findUnique: (...args: unknown[]) => mockNeedFindUnique(...args),
      update: (...args: unknown[]) => mockNeedUpdate(...args),
      delete: (...args: unknown[]) => mockNeedDelete(...args),
      count: (...args: unknown[]) => mockNeedCount(...args),
    },
    needWatch: {
      findUnique: (...args: unknown[]) => mockNeedWatchFindUnique(...args),
    },
    profile: {
      findUnique: (...args: unknown[]) => mockProfileFindUnique(...args),
    },
    acceptance: {
      count: (...args: unknown[]) => mockAcceptanceCount(...args),
      findMany: (...args: unknown[]) => mockAcceptanceFindMany(...args),
    },
    contract: {
      findMany: (...args: unknown[]) => mockContractFindMany(...args),
    },
    directorySpecialty: {
      count: (...args: unknown[]) => mockSpecialtyCount(...args),
    },
    $transaction: (...args: unknown[]) => mockTransaction(...args),
    needSkill: {
      deleteMany: (...args: unknown[]) => mockNeedSkillDeleteMany(...args),
    },
  },
}));

// ─── Supabase mocks ───
const mockGetUser = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createClient: () => ({ auth: { getUser: () => mockGetUser() } }),
}));

// ─── Rate limit mocks ───
const mockRateLimit = vi.fn();
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: (...args: unknown[]) => mockRateLimit(...args),
  getRateLimitIdentifier: () => "test-id",
}));

// ─── Notifications mock ───
vi.mock("@/lib/notifications", () => ({
  createNotification: vi.fn().mockResolvedValue(undefined),
}));

// ─── Audit mock ───
vi.mock("@/lib/audit", () => ({
  auditLog: vi.fn().mockResolvedValue(undefined),
  getClientInfo: () => ({ ip: "127.0.0.1", userAgent: "test" }),
}));

// ─── Logger mock ───
vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}));

function makeRequest(url: string, options?: RequestInit): NextRequest {
  const req = new Request(url, options) as NextRequest;
  Object.defineProperty(req, "nextUrl", {
    value: new URL(url),
    writable: true,
    configurable: true,
  });
  return req;
}

function makeAuthUser(
  overrides?: Partial<{ id: string; email: string; email_confirmed_at: string }>
) {
  return {
    id: "user-1",
    email: "test@example.com",
    email_confirmed_at: "2024-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("GET /api/v1/needs/[id]", () => {
  const NEED_ID = "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";
  const CORE_NEED = {
    id: NEED_ID,
    title: "Test Need",
    posterId: "poster-profile",
    poster: {
      id: "poster-1",
      fullName: "Poster",
      avatarUrl: null,
      isVerified: true,
      bio: null,
      ratingAvg: 0,
      ratingCount: 0,
      locationName: null,
      isPro: false,
      jobsCompleted: 0,
      skills: [],
      socialLinks: [],
    },
    requiredSkills: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockNeedFindUnique.mockReset();
    mockProfileFindUnique.mockReset();
    mockAcceptanceFindMany.mockResolvedValue([]);
    mockContractFindMany.mockResolvedValue([]);
    mockNeedWatchFindUnique.mockResolvedValue(null);
  });

  it("returns need for unauthenticated guest with normalized poster fields", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
    mockNeedFindUnique.mockResolvedValue(CORE_NEED);

    const res = await GET(makeRequest("http://localhost/api/v1/needs/need-1"), {
      params: { id: NEED_ID },
    });
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.need.title).toBe("Test Need");
    expect(body.need.poster.bio).toBeNull();
    expect(body.need.poster.ratingAvg).toBe(0);
    expect(body.need.poster.ratingCount).toBe(0);
    expect(body.need.poster.isPro).toBe(false);
    expect(body.need.poster.jobsCompleted).toBe(0);
    expect(body.need.poster.skills).toEqual([]);
    // Guests never trigger viewer-scoped queries.
    expect(body.need.acceptances).toEqual([]);
    expect(body.need.contracts).toEqual([]);
    expect(mockAcceptanceFindMany).not.toHaveBeenCalled();
    expect(mockContractFindMany).not.toHaveBeenCalled();
  });

  it("returns need for authenticated non-poster with only their own acceptance", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({ id: "profile-1" });
    mockNeedFindUnique.mockResolvedValue(CORE_NEED);
    mockAcceptanceFindMany.mockResolvedValue([{ id: "acc-own", status: "pending" }]);

    const res = await GET(makeRequest("http://localhost/api/v1/needs/need-1"), {
      params: { id: NEED_ID },
    });
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.need.title).toBe("Test Need");
    expect(mockAcceptanceFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { needId: NEED_ID, userId: "profile-1" } })
    );
    expect(mockContractFindMany).not.toHaveBeenCalled();
    expect(body.need.acceptances).toHaveLength(1);
    expect(body.need.contracts).toEqual([]);
  });

  it("returns need for authenticated poster with acceptances and contracts", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({ id: "poster-profile" });
    mockNeedFindUnique.mockResolvedValue(CORE_NEED);
    mockAcceptanceFindMany.mockResolvedValue([{ id: "acc-1", status: "accepted" }]);
    mockContractFindMany.mockResolvedValue([{ id: "con-1", status: "active" }]);

    const res = await GET(makeRequest("http://localhost/api/v1/needs/need-1"), {
      params: { id: NEED_ID },
    });
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(mockAcceptanceFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { needId: NEED_ID, status: { not: "removed" } },
      })
    );
    expect(body.need.acceptances).toHaveLength(1);
    expect(body.need.contracts).toHaveLength(1);
  });

  it("returns 404 when need not found", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
    mockNeedFindUnique.mockResolvedValue(null);

    const res = await GET(makeRequest("http://localhost/api/v1/needs/need-1"), {
      params: { id: NEED_ID },
    });
    const body = await res.json();

    expect(res.status).toBe(404);
    expect(body.error).toBe("Need not found");
  });

  it("includes x-request-id header", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
    mockNeedFindUnique.mockResolvedValue(CORE_NEED);

    const res = await GET(makeRequest("http://localhost/api/v1/needs/need-1"), {
      params: { id: NEED_ID },
    });

    expect(res.headers.get("x-request-id")).toMatch(/^\w+-\w+$/);
  });
});

describe("PATCH /api/v1/needs/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockNeedFindUnique.mockReset();
    mockNeedUpdate.mockReset();
    mockNeedCount.mockReset();
    mockProfileFindUnique.mockReset();
    mockTransaction.mockReset();
    mockNeedSkillDeleteMany.mockReset();
    mockRateLimit.mockResolvedValue({ allowed: true, remaining: 10, resetAt: Date.now() + 60_000 });
    mockTransaction.mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) => {
      return callback({
        needSkill: { deleteMany: mockNeedSkillDeleteMany },
        need: { update: (...args: unknown[]) => mockNeedUpdate(...args) },
      });
    });
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const res = await PATCH(
      makeRequest("http://localhost/api/v1/needs/need-1", {
        method: "PATCH",
        body: JSON.stringify({}),
      }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );
    const body = await res.json();

    expect(res.status).toBe(401);
    expect(body.error).toBe("Unauthorized");
  });

  it("returns 404 when profile not found", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue(null);

    const res = await PATCH(
      makeRequest("http://localhost/api/v1/needs/need-1", {
        method: "PATCH",
        body: JSON.stringify({ title: "Updated" }),
      }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );
    const body = await res.json();

    expect(res.status).toBe(404);
    expect(body.error).toBe("Profile not found");
  });

  it("returns 404 when need not found", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
    });
    mockNeedFindUnique.mockResolvedValue(null);

    const res = await PATCH(
      makeRequest("http://localhost/api/v1/needs/need-1", {
        method: "PATCH",
        body: JSON.stringify({ title: "Updated" }),
      }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );
    const body = await res.json();

    expect(res.status).toBe(404);
    expect(body.error).toBe("Need not found");
  });

  it("returns 403 when account is suspended", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: new Date("2026-01-01T00:00:00Z"),
    });

    const res = await PATCH(
      makeRequest("http://localhost/api/v1/needs/need-1", {
        method: "PATCH",
        body: JSON.stringify({ title: "Updated" }),
      }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );
    const body = await res.json();

    expect(res.status).toBe(403);
    expect(body.code).toBe("ACCOUNT_SUSPENDED");
  });

  it("returns 403 when mobile is not verified", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: false,
      bannedAt: null,
    });

    const res = await PATCH(
      makeRequest("http://localhost/api/v1/needs/need-1", {
        method: "PATCH",
        body: JSON.stringify({ title: "Updated" }),
      }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );
    const body = await res.json();

    expect(res.status).toBe(403);
    expect(body.code).toBe("MOBILE_NOT_VERIFIED");
  });

  it("returns 403 when not poster", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
    });
    mockNeedFindUnique.mockResolvedValue({
      posterId: "other-profile",
      status: "open",
      isLocal: true,
    });

    const res = await PATCH(
      makeRequest("http://localhost/api/v1/needs/need-1", {
        method: "PATCH",
        body: JSON.stringify({ title: "Updated" }),
      }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );
    const body = await res.json();

    expect(res.status).toBe(403);
    expect(body.error).toBe("Forbidden");
  });

  it("returns 400 when need status is not open or archived", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
    });
    mockNeedFindUnique.mockResolvedValue({
      posterId: "profile-1",
      status: "completed",
      isLocal: true,
    });

    const res = await PATCH(
      makeRequest("http://localhost/api/v1/needs/need-1", {
        method: "PATCH",
        body: JSON.stringify({ title: "Updated" }),
      }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.error).toBe("Can only edit open or archived needs");
  });

  it("coerces requiresContract to false when patching a need to free-giveaway", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
    });
    mockNeedFindUnique.mockResolvedValue({
      posterId: "profile-1",
      status: "open",
      isLocal: true,
      postedAs: "personal",
      needCategory: "home",
      offerType: "service",
      urgency: 0,
    });
    mockNeedUpdate.mockResolvedValue({
      id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
      needCategory: "free-giveaway",
      poster: { id: "profile-1", fullName: "Test", avatarUrl: null },
      requiredSkills: [],
    });

    const res = await PATCH(
      makeRequest("http://localhost/api/v1/needs/need-1", {
        method: "PATCH",
        body: JSON.stringify({
          needCategory: "free-giveaway",
          offerType: "item",
          requiresContract: true,
          urgency: 8,
        }),
      }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );

    expect(res.status).toBe(200);
    const updateData = mockNeedUpdate.mock.calls[0][0].data;
    expect(updateData.needCategory).toBe("free-giveaway");
    expect(updateData.requiresContract).toBe(false);
    expect(updateData.offerValue).toBeNull();
    expect(updateData.needValue).toBeNull();
    // Giveaways run on a valid-until date, not the urgency meter — a
    // client-sent urgency on a giveaway is coerced away.
    expect(updateData.urgency).toBe(0);
    expect(updateData.allowUrgentContact).toBe(false);
  });

  it("coerces requiresContract to false when the need is already a giveaway", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
    });
    mockNeedFindUnique.mockResolvedValue({
      posterId: "profile-1",
      status: "open",
      isLocal: true,
      postedAs: "personal",
      needCategory: "free-giveaway",
      offerType: "item",
      urgency: 0,
    });
    mockNeedUpdate.mockResolvedValue({
      id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
      needCategory: "free-giveaway",
      poster: { id: "profile-1", fullName: "Test", avatarUrl: null },
      requiredSkills: [],
    });

    const res = await PATCH(
      makeRequest("http://localhost/api/v1/needs/need-1", {
        method: "PATCH",
        body: JSON.stringify({ requiresContract: true }),
      }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );

    expect(res.status).toBe(200);
    const updateData = mockNeedUpdate.mock.calls[0][0].data;
    expect(updateData.requiresContract).toBe(false);
  });

  it("coerces and enforces community-ask rules when patching a need into gift-request", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
    });
    mockNeedFindUnique.mockResolvedValue({
      posterId: "profile-1",
      status: "open",
      isLocal: true,
      postedAs: "personal",
      needCategory: "home",
      offerType: "service",
      urgency: 0,
    });
    mockNeedCount.mockResolvedValue(1);
    mockNeedUpdate.mockResolvedValue({
      id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
      needCategory: "gift-request",
      poster: { id: "profile-1", fullName: "Test", avatarUrl: null },
      requiredSkills: [],
    });

    const res = await PATCH(
      makeRequest("http://localhost/api/v1/needs/need-1", {
        method: "PATCH",
        body: JSON.stringify({
          needCategory: "gift-request",
          offerType: "nothing",
          requiresContract: true,
          offerValue: 50,
          needValue: 100,
        }),
      }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );

    expect(res.status).toBe(200);
    const updateData = mockNeedUpdate.mock.calls[0][0].data;
    expect(updateData.needCategory).toBe("gift-request");
    expect(updateData.requiresContract).toBe(false);
    expect(updateData.offerValue).toBeNull();
    expect(updateData.needValue).toBeNull();
    // Becoming an ask starts the fixed 14-day expiry clock.
    expect(updateData.deadline).toBeInstanceOf(Date);
    expect(updateData.deadline.getTime()).toBeGreaterThan(Date.now() + 13 * 24 * 60 * 60_000);
    expect(updateData.deadline.getTime()).toBeLessThanOrEqual(Date.now() + 14 * 24 * 60 * 60_000);
    expect(mockNeedCount).toHaveBeenCalledWith({
      where: expect.objectContaining({
        posterId: "profile-1",
        status: "open",
        needCategory: "gift-request",
        id: { not: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" },
        OR: [{ deadline: null }, { deadline: { gte: expect.any(Date) } }],
      }),
    });
  });

  it("rejects patching into gift-request when the member is already at the open-ask limit", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
    });
    mockNeedFindUnique.mockResolvedValue({
      posterId: "profile-1",
      status: "open",
      isLocal: true,
      postedAs: "personal",
      needCategory: "home",
      offerType: "service",
      urgency: 0,
    });
    mockNeedCount.mockResolvedValue(3);

    const res = await PATCH(
      makeRequest("http://localhost/api/v1/needs/need-1", {
        method: "PATCH",
        body: JSON.stringify({ needCategory: "gift-request", offerType: "nothing" }),
      }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.error).toContain("giving is unlimited, asking is rationed");
    expect(mockNeedUpdate).not.toHaveBeenCalled();
  });

  it("editing an existing ask does not count against its own quota", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
    });
    mockNeedFindUnique.mockResolvedValue({
      posterId: "profile-1",
      status: "open",
      isLocal: true,
      postedAs: "personal",
      needCategory: "gift-request",
      offerType: "nothing",
      urgency: 0,
    });
    mockNeedUpdate.mockResolvedValue({
      id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
      needCategory: "gift-request",
      poster: { id: "profile-1", fullName: "Test", avatarUrl: null },
      requiredSkills: [],
    });

    const res = await PATCH(
      makeRequest("http://localhost/api/v1/needs/need-1", {
        method: "PATCH",
        body: JSON.stringify({
          title: "Still leaking — anyone able to help?",
          requiresContract: true,
          deadline: "2030-01-01",
        }),
      }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );

    expect(res.status).toBe(200);
    expect(mockNeedCount).not.toHaveBeenCalled();
    const updateData = mockNeedUpdate.mock.calls[0][0].data;
    expect(updateData.requiresContract).toBe(false);
    expect(updateData.offerValue).toBeNull();
    expect(updateData.needValue).toBeNull();
    // Later edits never restart or extend the ask's 14-day clock — and a
    // client-sent deadline on an ask is ignored outright.
    expect(updateData.deadline).toBeUndefined();
  });

  it("rejects adding an offer to an existing community ask", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
    });
    mockNeedFindUnique.mockResolvedValue({
      posterId: "profile-1",
      status: "open",
      isLocal: true,
      postedAs: "personal",
      needCategory: "gift-request",
      offerType: "nothing",
      urgency: 0,
    });

    const res = await PATCH(
      makeRequest("http://localhost/api/v1/needs/need-1", {
        method: "PATCH",
        body: JSON.stringify({ offerType: "service" }),
      }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.error).toContain("offers nothing in return");
    expect(mockNeedUpdate).not.toHaveBeenCalled();
  });

  it("rejects patching a giveaway to offerType nothing", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
    });
    mockNeedFindUnique.mockResolvedValue({
      posterId: "profile-1",
      status: "open",
      isLocal: true,
      postedAs: "personal",
      needCategory: "home",
      offerType: "service",
      urgency: 0,
    });

    const res = await PATCH(
      makeRequest("http://localhost/api/v1/needs/need-1", {
        method: "PATCH",
        body: JSON.stringify({ needCategory: "free-giveaway", offerType: "nothing" }),
      }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.error).toContain("something to give");
    expect(mockNeedUpdate).not.toHaveBeenCalled();
  });

  it("returns 400 for invalid schema", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
    });
    mockNeedFindUnique.mockResolvedValue({ posterId: "profile-1", status: "open", isLocal: true });

    const res = await PATCH(
      makeRequest("http://localhost/api/v1/needs/need-1", {
        method: "PATCH",
        body: JSON.stringify({ title: "ab" }),
      }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.error).toContain("Title must be at least 3 characters");
  });

  it("returns 400 for invalid location", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
    });
    mockNeedFindUnique.mockResolvedValue({ posterId: "profile-1", status: "open", isLocal: true });

    const res = await PATCH(
      makeRequest("http://localhost/api/v1/needs/need-1", {
        method: "PATCH",
        body: JSON.stringify({ title: "Valid Title", locationName: "Sydney" }),
      }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.error).toContain("Central Coast NSW");
  });

  it("updates need successfully without skills", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
    });
    mockNeedFindUnique.mockResolvedValue({ posterId: "profile-1", status: "open", isLocal: true });
    mockNeedUpdate.mockResolvedValue({
      id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
      title: "Updated Title",
      poster: { id: "profile-1", fullName: "Test", avatarUrl: null },
      requiredSkills: [],
    });

    const res = await PATCH(
      makeRequest("http://localhost/api/v1/needs/need-1", {
        method: "PATCH",
        body: JSON.stringify({ title: "Updated Title" }),
      }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.need.title).toBe("Updated Title");
    expect(mockNeedUpdate).toHaveBeenCalled();
  });

  it("persists needValue and availableDays, and clears them on explicit null", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
    });
    mockNeedFindUnique.mockResolvedValue({ posterId: "profile-1", status: "open", isLocal: true });
    mockNeedUpdate.mockResolvedValue({
      id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
      poster: { id: "profile-1", fullName: "Test", avatarUrl: null },
      requiredSkills: [],
    });

    const res = await PATCH(
      makeRequest("http://localhost/api/v1/needs/need-1", {
        method: "PATCH",
        body: JSON.stringify({ needValue: 150, availableDays: ["tue", "thu"] }),
      }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );

    expect(res.status).toBe(200);
    const updateData = mockNeedUpdate.mock.calls[0][0].data;
    expect(updateData.needValue).toBe(150);
    expect(updateData.availableDays).toBe('["tue","thu"]');

    mockNeedUpdate.mockClear();
    const clear = await PATCH(
      makeRequest("http://localhost/api/v1/needs/need-1", {
        method: "PATCH",
        body: JSON.stringify({ needValue: null, availableDays: null }),
      }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );

    expect(clear.status).toBe(200);
    const clearData = mockNeedUpdate.mock.calls[0][0].data;
    expect(clearData.needValue).toBeNull();
    expect(clearData.availableDays).toBeNull();
  });

  it("leaves needValue and availableDays untouched when absent from the PATCH", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
    });
    mockNeedFindUnique.mockResolvedValue({ posterId: "profile-1", status: "open", isLocal: true });
    mockNeedUpdate.mockResolvedValue({
      id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
      poster: { id: "profile-1", fullName: "Test", avatarUrl: null },
      requiredSkills: [],
    });

    const res = await PATCH(
      makeRequest("http://localhost/api/v1/needs/need-1", {
        method: "PATCH",
        body: JSON.stringify({ title: "Updated Title" }),
      }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );

    expect(res.status).toBe(200);
    const updateData = mockNeedUpdate.mock.calls[0][0].data;
    expect(updateData).not.toHaveProperty("needValue");
    expect(updateData).not.toHaveProperty("availableDays");
  });

  it("rejects an out-of-range needValue", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
    });
    mockNeedFindUnique.mockResolvedValue({ posterId: "profile-1", status: "open", isLocal: true });

    const res = await PATCH(
      makeRequest("http://localhost/api/v1/needs/need-1", {
        method: "PATCH",
        body: JSON.stringify({ needValue: 5_000_000 }),
      }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );

    expect(res.status).toBe(400);
    expect(mockNeedUpdate).not.toHaveBeenCalled();
  });

  it("updates need successfully with skills", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
    });
    mockNeedFindUnique.mockResolvedValue({ posterId: "profile-1", status: "open", isLocal: true });
    mockNeedUpdate.mockResolvedValue({
      id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
      title: "Updated Title",
      poster: { id: "profile-1", fullName: "Test", avatarUrl: null },
      requiredSkills: [{ id: "skill-1", name: "Plumbing" }],
    });

    const res = await PATCH(
      makeRequest("http://localhost/api/v1/needs/need-1", {
        method: "PATCH",
        body: JSON.stringify({
          title: "Updated Title",
          description: "Updated description that is long enough",
          requiredSkills: ["Plumbing"],
        }),
      }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.need.title).toBe("Updated Title");
    expect(mockTransaction).toHaveBeenCalled();
    expect(mockNeedSkillDeleteMany).toHaveBeenCalledWith({
      where: { needId: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" },
    });
  });

  it("switches posting identity to business before anyone has engaged", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
      accountType: "business",
      abn: "12345678901",
      businessName: "Acme Plumbing",
      fullName: "Martin K",
      showInDirectory: true,
    });
    mockNeedFindUnique.mockResolvedValue({
      posterId: "profile-1",
      status: "open",
      isLocal: true,
      postedAs: "personal",
    });
    mockAcceptanceCount.mockResolvedValue(0);
    mockSpecialtyCount.mockResolvedValue(1);
    mockNeedUpdate.mockResolvedValue({
      id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
      postedAs: "business",
      poster: { id: "profile-1", fullName: "Test", avatarUrl: null },
      requiredSkills: [],
    });

    const res = await PATCH(
      makeRequest("http://localhost/api/v1/needs/need-1", {
        method: "PATCH",
        body: JSON.stringify({ postedAs: "business" }),
      }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );

    expect(res.status).toBe(200);
    const updateData = mockNeedUpdate.mock.calls[0][0].data;
    expect(updateData.postedAs).toBe("business");
    expect(updateData.posterBusinessName).toBe("Acme Plumbing");
    expect(updateData.posterAbn).toBe("12345678901");
  });

  it("locks posting identity once someone has expressed interest", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
    });
    mockNeedFindUnique.mockResolvedValue({
      posterId: "profile-1",
      status: "open",
      isLocal: true,
      postedAs: "personal",
    });
    mockAcceptanceCount.mockResolvedValue(1);

    const res = await PATCH(
      makeRequest("http://localhost/api/v1/needs/need-1", {
        method: "PATCH",
        body: JSON.stringify({ postedAs: "business" }),
      }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.code).toBe("POSTED_AS_LOCKED");
    expect(mockNeedUpdate).not.toHaveBeenCalled();
  });

  it("rejects switching to business when the listing is not live", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
      accountType: "business",
      abn: "12345678901",
      businessName: "Acme Plumbing",
      fullName: "Martin K",
      showInDirectory: false,
    });
    mockNeedFindUnique.mockResolvedValue({
      posterId: "profile-1",
      status: "open",
      isLocal: true,
      postedAs: "personal",
    });
    mockAcceptanceCount.mockResolvedValue(0);
    mockSpecialtyCount.mockResolvedValue(1);

    const res = await PATCH(
      makeRequest("http://localhost/api/v1/needs/need-1", {
        method: "PATCH",
        body: JSON.stringify({ postedAs: "business" }),
      }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );
    const body = await res.json();

    expect(res.status).toBe(403);
    expect(body.code).toBe("BUSINESS_POSTING_NOT_AVAILABLE");
    expect(mockNeedUpdate).not.toHaveBeenCalled();
  });

  it("switches back to personal and clears the business snapshot", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
    });
    mockNeedFindUnique.mockResolvedValue({
      posterId: "profile-1",
      status: "open",
      isLocal: true,
      postedAs: "business",
    });
    mockAcceptanceCount.mockResolvedValue(0);
    mockNeedUpdate.mockResolvedValue({
      id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
      postedAs: "personal",
      poster: { id: "profile-1", fullName: "Test", avatarUrl: null },
      requiredSkills: [],
    });

    const res = await PATCH(
      makeRequest("http://localhost/api/v1/needs/need-1", {
        method: "PATCH",
        body: JSON.stringify({ postedAs: "personal" }),
      }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );

    expect(res.status).toBe(200);
    const updateData = mockNeedUpdate.mock.calls[0][0].data;
    expect(updateData.postedAs).toBe("personal");
    expect(updateData.posterBusinessName).toBeNull();
    expect(updateData.posterAbn).toBeNull();
  });

  it("includes x-request-id header", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
    });
    mockNeedFindUnique.mockResolvedValue({ posterId: "profile-1", status: "open", isLocal: true });
    mockNeedUpdate.mockResolvedValue({
      id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
      title: "Updated",
      poster: { id: "profile-1", fullName: "Test", avatarUrl: null },
      requiredSkills: [],
    });

    const res = await PATCH(
      makeRequest("http://localhost/api/v1/needs/need-1", {
        method: "PATCH",
        body: JSON.stringify({ title: "Updated" }),
      }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );

    expect(res.headers.get("x-request-id")).toMatch(/^\w+-\w+$/);
  });
});

describe("DELETE /api/v1/needs/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockNeedFindUnique.mockReset();
    mockNeedDelete.mockReset();
    mockProfileFindUnique.mockReset();
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const res = await DELETE(
      makeRequest("http://localhost/api/v1/needs/need-1", { method: "DELETE" }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );
    const body = await res.json();

    expect(res.status).toBe(401);
    expect(body.error).toBe("Unauthorized");
  });

  it("returns 404 when profile not found", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue(null);

    const res = await DELETE(
      makeRequest("http://localhost/api/v1/needs/need-1", { method: "DELETE" }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );
    const body = await res.json();

    expect(res.status).toBe(404);
    expect(body.error).toBe("Profile not found");
  });

  it("returns 404 when need not found", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
    });
    mockNeedFindUnique.mockResolvedValue(null);

    const res = await DELETE(
      makeRequest("http://localhost/api/v1/needs/need-1", { method: "DELETE" }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );
    const body = await res.json();

    expect(res.status).toBe(404);
    expect(body.error).toBe("Need not found");
  });

  it("returns 403 when account is suspended", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: new Date("2026-01-01T00:00:00Z"),
    });

    const res = await DELETE(
      makeRequest("http://localhost/api/v1/needs/need-1", { method: "DELETE" }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );
    const body = await res.json();

    expect(res.status).toBe(403);
    expect(body.code).toBe("ACCOUNT_SUSPENDED");
  });

  it("returns 403 when mobile is not verified", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: false,
      bannedAt: null,
    });

    const res = await DELETE(
      makeRequest("http://localhost/api/v1/needs/need-1", { method: "DELETE" }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );
    const body = await res.json();

    expect(res.status).toBe(403);
    expect(body.code).toBe("MOBILE_NOT_VERIFIED");
  });

  it("returns 403 when not poster", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
    });
    mockNeedFindUnique.mockResolvedValue({ posterId: "other-profile", status: "open" });

    const res = await DELETE(
      makeRequest("http://localhost/api/v1/needs/need-1", { method: "DELETE" }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );
    const body = await res.json();

    expect(res.status).toBe(403);
    expect(body.error).toBe("Forbidden");
  });

  it("returns 400 when need is not open", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
    });
    mockNeedFindUnique.mockResolvedValue({ posterId: "profile-1", status: "archived" });

    const res = await DELETE(
      makeRequest("http://localhost/api/v1/needs/need-1", { method: "DELETE" }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.error).toBe("Can only delete open needs");
  });

  it("deletes need successfully", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
    });
    mockNeedFindUnique.mockResolvedValue({ posterId: "profile-1", status: "open" });
    mockNeedDelete.mockResolvedValue({ id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" });

    const res = await DELETE(
      makeRequest("http://localhost/api/v1/needs/need-1", { method: "DELETE" }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(mockNeedDelete).toHaveBeenCalledWith({
      where: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" },
    });
  });

  it("includes x-request-id header", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeAuthUser() }, error: null });
    mockProfileFindUnique.mockResolvedValue({
      id: "profile-1",
      mobileVerified: true,
      bannedAt: null,
    });
    mockNeedFindUnique.mockResolvedValue({ posterId: "profile-1", status: "open" });

    const res = await DELETE(
      makeRequest("http://localhost/api/v1/needs/need-1", { method: "DELETE" }),
      { params: { id: "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" } }
    );

    expect(res.headers.get("x-request-id")).toMatch(/^\w+-\w+$/);
  });
});
