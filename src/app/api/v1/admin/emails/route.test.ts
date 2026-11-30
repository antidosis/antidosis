import { type NextRequest } from "next/server";

import { describe, it, expect, vi, beforeEach } from "vitest";

import { GET } from "./route";

const mockCount = vi.fn();
const mockFindMany = vi.fn();
const mockRequireAdmin = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailLog: {
      count: (...args: unknown[]) => mockCount(...args),
      findMany: (...args: unknown[]) => mockFindMany(...args),
    },
  },
}));

vi.mock("@/lib/admin", () => ({
  requireAdmin: () => mockRequireAdmin(),
}));

vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}));

function makeRequest(query = ""): NextRequest {
  return new Request(`http://localhost/api/v1/admin/emails${query}`) as NextRequest;
}

describe("GET /api/v1/admin/emails", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCount.mockResolvedValue(0);
    mockFindMany.mockResolvedValue([]);
  });

  it("returns the admin's response when not authorized", async () => {
    const { NextResponse } = await import("next/server");
    mockRequireAdmin.mockResolvedValue({
      authorized: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    });

    const res = await GET(makeRequest());
    expect(res.status).toBe(403);
    expect(mockFindMany).not.toHaveBeenCalled();
  });

  it("paginates with sane defaults", async () => {
    mockRequireAdmin.mockResolvedValue({ authorized: true, user: { id: "admin-1" } });
    mockCount.mockResolvedValue(60);
    mockFindMany.mockResolvedValue([{ id: "e1", status: "sent" }]);

    const res = await GET(makeRequest());
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.page).toBe(1);
    expect(body.pageSize).toBe(25);
    expect(body.total).toBe(60);
    expect(body.totalPages).toBe(3);
    expect(mockFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 0, take: 25, orderBy: { createdAt: "desc" } })
    );
  });

  it("applies page and pageSize, clamped to the maximum", async () => {
    mockRequireAdmin.mockResolvedValue({ authorized: true, user: { id: "admin-1" } });

    await GET(makeRequest("?page=3&pageSize=500"));
    expect(mockFindMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 200, take: 100 }));
  });

  it("filters by a valid status and ignores an invalid one", async () => {
    mockRequireAdmin.mockResolvedValue({ authorized: true, user: { id: "admin-1" } });

    await GET(makeRequest("?status=failed"));
    expect(mockFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: "failed" } })
    );

    vi.clearAllMocks();
    mockCount.mockResolvedValue(0);
    mockFindMany.mockResolvedValue([]);
    await GET(makeRequest("?status=bogus"));
    expect(mockFindMany).toHaveBeenCalledWith(expect.objectContaining({ where: {} }));
  });

  it("filters by template", async () => {
    mockRequireAdmin.mockResolvedValue({ authorized: true, user: { id: "admin-1" } });

    await GET(makeRequest("?template=admin_alert"));
    expect(mockFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { template: "admin_alert" } })
    );
  });

  it("returns today stats and the template list", async () => {
    mockRequireAdmin.mockResolvedValue({ authorized: true, user: { id: "admin-1" } });
    mockCount
      .mockResolvedValueOnce(10) // filtered total
      .mockResolvedValueOnce(4) // sent today
      .mockResolvedValueOnce(1) // failed today
      .mockResolvedValueOnce(2); // skipped today
    mockFindMany
      .mockResolvedValueOnce([]) // page rows
      .mockResolvedValueOnce([{ template: "admin_alert" }, { template: "interest_received" }]);

    const res = await GET(makeRequest());
    const body = await res.json();

    expect(body.stats).toEqual({ sentToday: 4, failedToday: 1, skippedToday: 2 });
    expect(body.templates).toEqual(["admin_alert", "interest_received"]);
  });
});
