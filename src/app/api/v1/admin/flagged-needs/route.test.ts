import { type NextRequest } from "next/server";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "./route";

const mockRequireAdmin = vi.fn();
const mockNeedFindMany = vi.fn();

vi.mock("@/lib/admin", () => ({
  requireAdmin: () => mockRequireAdmin(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    need: {
      findMany: (...args: unknown[]) => mockNeedFindMany(...args),
    },
  },
}));

function makeRequest(): NextRequest {
  return new Request("http://localhost/api/v1/admin/flagged-needs") as NextRequest;
}

describe("GET /api/v1/admin/flagged-needs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when not authenticated as admin", async () => {
    mockRequireAdmin.mockResolvedValue({
      authorized: false,
      response: Response.json({ error: "Unauthorized" }, { status: 401 }),
    });

    const res = await GET(makeRequest());
    expect(res.status).toBe(401);
    expect(mockNeedFindMany).not.toHaveBeenCalled();
  });

  it("lists quarantined needs newest first", async () => {
    mockRequireAdmin.mockResolvedValue({ authorized: true });
    mockNeedFindMany.mockResolvedValue([
      {
        id: "need-1",
        title: "Flagged post",
        description: "…",
        moderationFlag: "adult:full service",
        moderationFlaggedAt: new Date("2026-11-28T10:00:00Z"),
        status: "open",
        needCategory: null,
        poster: { id: "p1", fullName: "Sam", email: "sam@example.com" },
      },
    ]);

    const res = await GET(makeRequest());
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.flagged).toHaveLength(1);
    expect(body.flagged[0].moderationFlag).toBe("adult:full service");
    expect(mockNeedFindMany.mock.calls[0][0].where.moderationFlag).toEqual({ not: null });
    expect(mockNeedFindMany.mock.calls[0][0].orderBy).toEqual({
      moderationFlaggedAt: "desc",
    });
  });
});
