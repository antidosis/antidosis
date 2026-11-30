import { type NextRequest } from "next/server";

import { describe, it, expect, vi, beforeEach } from "vitest";

import { GET } from "./route";

const mockReportCount = vi.fn();
const mockCredentialCount = vi.fn();
const mockSupportCount = vi.fn();
const mockContractCount = vi.fn();
const mockProfileCount = vi.fn();
const mockReportFindMany = vi.fn();
const mockCredentialFindMany = vi.fn();
const mockSupportFindMany = vi.fn();
const mockContractFindMany = vi.fn();
const mockProfileFindMany = vi.fn();
const mockNeedFindMany = vi.fn();
const mockRequireAdmin = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    report: {
      count: (...args: unknown[]) => mockReportCount(...args),
      findMany: (...args: unknown[]) => mockReportFindMany(...args),
    },
    credential: {
      count: (...args: unknown[]) => mockCredentialCount(...args),
      findMany: (...args: unknown[]) => mockCredentialFindMany(...args),
    },
    supportRequest: {
      count: (...args: unknown[]) => mockSupportCount(...args),
      findMany: (...args: unknown[]) => mockSupportFindMany(...args),
    },
    contract: {
      count: (...args: unknown[]) => mockContractCount(...args),
      findMany: (...args: unknown[]) => mockContractFindMany(...args),
    },
    profile: {
      count: (...args: unknown[]) => mockProfileCount(...args),
      findMany: (...args: unknown[]) => mockProfileFindMany(...args),
    },
    need: { findMany: (...args: unknown[]) => mockNeedFindMany(...args) },
  },
}));

vi.mock("@/lib/admin", () => ({
  requireAdmin: () => mockRequireAdmin(),
}));

vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}));

function makeRequest(): NextRequest {
  return new Request("http://localhost/api/v1/admin/alerts") as NextRequest;
}

describe("GET /api/v1/admin/alerts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockReportCount.mockResolvedValue(0);
    mockCredentialCount.mockResolvedValue(0);
    mockSupportCount.mockResolvedValue(0);
    mockContractCount.mockResolvedValue(0);
    mockProfileCount.mockResolvedValue(0);
    mockReportFindMany.mockResolvedValue([]);
    mockCredentialFindMany.mockResolvedValue([]);
    mockSupportFindMany.mockResolvedValue([]);
    mockContractFindMany.mockResolvedValue([]);
    mockProfileFindMany.mockResolvedValue([]);
    mockNeedFindMany.mockResolvedValue([]);
  });

  it("returns the admin's response when not authorized", async () => {
    const { NextResponse } = await import("next/server");
    mockRequireAdmin.mockResolvedValue({
      authorized: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    });

    const res = await GET(makeRequest());
    expect(res.status).toBe(403);
    expect(mockReportFindMany).not.toHaveBeenCalled();
  });

  it("returns counts and latest items for every queue", async () => {
    mockRequireAdmin.mockResolvedValue({ authorized: true, user: { id: "admin-1" } });
    mockReportCount.mockResolvedValue(3);
    mockCredentialCount.mockResolvedValue(2);
    mockSupportCount.mockResolvedValue(1);
    mockContractCount.mockResolvedValue(1);
    mockProfileCount.mockResolvedValue(1);
    mockReportFindMany.mockResolvedValue([
      {
        id: "r1",
        reason: "scam",
        targetType: "need",
        targetId: "n1",
        createdAt: new Date().toISOString(),
        reporter: { fullName: "Sam", email: "sam@example.com" },
      },
    ]);

    const res = await GET(makeRequest());
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.counts).toEqual({
      openReports: 3,
      pendingVerifications: 2,
      openSupportTickets: 1,
      escalatedDisputes: 1,
      recentBans: 1,
      regulatedAlerts: 0,
    });
    expect(body.reports).toHaveLength(1);
    expect(body).toHaveProperty("verifications");
    expect(body).toHaveProperty("supportTickets");
    expect(body).toHaveProperty("disputes");
    expect(body).toHaveProperty("bans");
    expect(body).toHaveProperty("regulated");
  });

  it("counts open and in-progress support tickets as actionable", async () => {
    mockRequireAdmin.mockResolvedValue({ authorized: true, user: { id: "admin-1" } });

    await GET(makeRequest());
    expect(mockSupportCount).toHaveBeenCalledWith({
      where: { status: { in: ["open", "in_progress"] } },
    });
  });

  it("flags regulated needs whose poster lacks a verified credential", async () => {
    mockRequireAdmin.mockResolvedValue({ authorized: true, user: { id: "admin-1" } });
    mockNeedFindMany.mockResolvedValue([
      {
        id: "need-1",
        title: "Babysitter needed Friday",
        needCategory: "babysitter",
        poster: {
          id: "p1",
          fullName: "Pat",
          email: "pat@example.com",
          credentials: [],
        },
      },
      {
        id: "need-2",
        title: "After-school tutor",
        needCategory: "tutor",
        poster: {
          id: "p2",
          fullName: "Tess",
          email: "tess@example.com",
          credentials: [{ type: "wwcc" }],
        },
      },
    ]);

    const res = await GET(makeRequest());
    const body = await res.json();

    expect(body.regulated).toHaveLength(1);
    expect(body.regulated[0]).toMatchObject({
      needId: "need-1",
      category: "babysitter",
      posterName: "Pat",
      missing: ["Working With Children Check"],
    });
    expect(body.counts.regulatedAlerts).toBe(1);
  });

  it("scopes the bans list to the last 7 days", async () => {
    mockRequireAdmin.mockResolvedValue({ authorized: true, user: { id: "admin-1" } });

    await GET(makeRequest());
    const where = mockProfileFindMany.mock.calls[0][0].where;
    expect(where.bannedAt.gte).toBeInstanceOf(Date);
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    expect(Date.now() - where.bannedAt.gte.getTime()).toBeGreaterThan(sevenDaysMs - 60_000);
  });
});
