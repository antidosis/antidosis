import { type NextRequest } from "next/server";

import { describe, it, expect, vi, beforeEach } from "vitest";

import { GET } from "./route";

// ─── Admin mock ───
const mockRequireAdmin = vi.fn();

vi.mock("@/lib/admin", () => ({
  requireAdmin: () => mockRequireAdmin(),
}));

// ─── Prisma mocks ───
const mockProfileCount = vi.fn();
const mockProfileFindMany = vi.fn();
const mockNeedCount = vi.fn();
const mockContractCount = vi.fn();
const mockCredentialCount = vi.fn();
const mockReportCount = vi.fn();
const mockReportGroupBy = vi.fn();
const mockReportFindMany = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    profile: {
      count: (...args: unknown[]) => mockProfileCount(...args),
      findMany: (...args: unknown[]) => mockProfileFindMany(...args),
    },
    need: {
      count: (...args: unknown[]) => mockNeedCount(...args),
    },
    contract: {
      count: (...args: unknown[]) => mockContractCount(...args),
    },
    credential: {
      count: (...args: unknown[]) => mockCredentialCount(...args),
    },
    report: {
      count: (...args: unknown[]) => mockReportCount(...args),
      groupBy: (...args: unknown[]) => mockReportGroupBy(...args),
      findMany: (...args: unknown[]) => mockReportFindMany(...args),
    },
  },
}));

// ─── Logger mock ───
vi.mock("@/lib/logger", () => ({
  logger: {
    info: vi.fn(),
    error: vi.fn(),
    warn: vi.fn(),
    debug: vi.fn(),
  },
}));

function makeRequest(url: string): NextRequest {
  return new Request(url, { method: "GET" }) as NextRequest;
}

describe("GET /api/v1/admin/stats", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when requireAdmin returns unauthorized", async () => {
    mockRequireAdmin.mockResolvedValue({
      authorized: false,
      response: Response.json({ error: "Unauthorized" }, { status: 401 }),
    });

    const res = await GET(makeRequest("http://localhost/api/v1/admin/stats"));
    const body = await res.json();

    expect(res.status).toBe(401);
    expect(body.error).toBe("Unauthorized");
    expect(mockProfileCount).not.toHaveBeenCalled();
  });

  it("returns 403 when user is not an admin", async () => {
    mockRequireAdmin.mockResolvedValue({
      authorized: false,
      response: Response.json({ error: "Forbidden" }, { status: 403 }),
    });

    const res = await GET(makeRequest("http://localhost/api/v1/admin/stats"));
    const body = await res.json();

    expect(res.status).toBe(403);
    expect(body.error).toBe("Forbidden");
    expect(mockProfileCount).not.toHaveBeenCalled();
  });

  it("returns aggregate stats on success", async () => {
    mockRequireAdmin.mockResolvedValue({
      authorized: true,
      user: { id: "admin-1", email: "admin@example.com" },
    });

    mockProfileCount.mockResolvedValueOnce(100).mockResolvedValueOnce(10).mockResolvedValueOnce(1);
    mockNeedCount.mockResolvedValueOnce(50).mockResolvedValueOnce(5);
    mockContractCount.mockResolvedValueOnce(30).mockResolvedValueOnce(7).mockResolvedValueOnce(2);
    mockCredentialCount.mockResolvedValueOnce(80).mockResolvedValueOnce(20);
    mockReportCount.mockResolvedValueOnce(4).mockResolvedValueOnce(12);
    mockReportGroupBy.mockResolvedValue([{ reason: "scam", _count: { reason: 5 } }]);
    mockReportFindMany.mockResolvedValue([]);
    mockProfileFindMany.mockResolvedValue([
      { id: "p9", fullName: "Bad Actor", email: "bad@example.com", reportScore: -3 },
    ]);

    const res = await GET(makeRequest("http://localhost/api/v1/admin/stats"));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toEqual({
      totalUsers: 100,
      totalNeeds: 50,
      totalContracts: 30,
      totalCredentials: 80,
      pendingVerifications: 20,
      totalVerified: 10,
      recentNeeds: 5,
      recentContracts: 7,
      pendingContractCancellations: 2,
      trust: {
        reports7d: 4,
        reports30d: 12,
        avgResolutionHours: null,
        topReasons: [{ reason: "scam", count: 5 }],
        watchlistCount: 1,
        watchlist: [{ id: "p9", fullName: "Bad Actor", email: "bad@example.com", reportScore: -3 }],
      },
    });

    expect(mockProfileCount).toHaveBeenCalledTimes(3);
    expect(mockProfileCount).toHaveBeenNthCalledWith(1);
    expect(mockProfileCount).toHaveBeenNthCalledWith(2, { where: { isVerified: true } });
    expect(mockProfileCount).toHaveBeenNthCalledWith(3, { where: { reportScore: { lt: 0 } } });

    expect(mockNeedCount).toHaveBeenCalledTimes(2);
    expect(mockNeedCount).toHaveBeenNthCalledWith(1);
    expect(mockNeedCount).toHaveBeenNthCalledWith(2, {
      where: { createdAt: { gte: expect.any(Date) } },
    });

    expect(mockContractCount).toHaveBeenCalledTimes(3);
    expect(mockContractCount).toHaveBeenNthCalledWith(1);
    expect(mockContractCount).toHaveBeenNthCalledWith(2, {
      where: { createdAt: { gte: expect.any(Date) } },
    });
    expect(mockContractCount).toHaveBeenNthCalledWith(3, {
      where: {
        OR: [
          { cancelEscalatedAt: { not: null } },
          {
            cancelRequestedAt: { not: null },
            cancelResponse: null,
          },
        ],
      },
    });

    expect(mockCredentialCount).toHaveBeenCalledTimes(2);
    expect(mockCredentialCount).toHaveBeenNthCalledWith(1);
    expect(mockCredentialCount).toHaveBeenNthCalledWith(2, { where: { isVerified: false } });
  });

  it("computes average report resolution time from resolved reports", async () => {
    mockRequireAdmin.mockResolvedValue({
      authorized: true,
      user: { id: "admin-1", email: "admin@example.com" },
    });

    mockProfileCount.mockResolvedValue(0);
    mockNeedCount.mockResolvedValue(0);
    mockContractCount.mockResolvedValue(0);
    mockCredentialCount.mockResolvedValue(0);
    mockReportCount.mockResolvedValue(0);
    mockReportGroupBy.mockResolvedValue([]);
    mockProfileFindMany.mockResolvedValue([]);
    // Two resolved reports: 24h and 48h → average 36h.
    mockReportFindMany.mockResolvedValue([
      {
        createdAt: new Date("2026-07-01T00:00:00Z"),
        resolvedAt: new Date("2026-07-02T00:00:00Z"),
      },
      {
        createdAt: new Date("2026-07-03T00:00:00Z"),
        resolvedAt: new Date("2026-07-05T00:00:00Z"),
      },
    ]);

    const res = await GET(makeRequest("http://localhost/api/v1/admin/stats"));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.trust.avgResolutionHours).toBe(36);
    expect(body.trust.watchlistCount).toBe(0);
    expect(mockReportFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { resolvedAt: { gte: expect.any(Date) } } })
    );
  });

  it("includes x-request-id header", async () => {
    mockRequireAdmin.mockResolvedValue({
      authorized: true,
      user: { id: "admin-1", email: "admin@example.com" },
    });

    mockProfileCount.mockResolvedValue(0);
    mockNeedCount.mockResolvedValue(0);
    mockContractCount.mockResolvedValue(0);
    mockCredentialCount.mockResolvedValue(0);

    const res = await GET(makeRequest("http://localhost/api/v1/admin/stats"));

    expect(res.headers.get("x-request-id")).toMatch(/^\w+-\w+$/);
  });
});
