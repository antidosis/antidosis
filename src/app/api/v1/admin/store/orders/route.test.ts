import { type NextRequest } from "next/server";

import { describe, it, expect, vi, beforeEach } from "vitest";

import { GET } from "./route";

const mockOrderFindMany = vi.fn();
const mockIsAdmin = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    meshOrder: {
      findMany: (...args: unknown[]) => mockOrderFindMany(...args),
    },
  },
}));

vi.mock("@/lib/admin", () => ({
  requireAdmin: () =>
    mockIsAdmin()
      ? { authorized: true }
      : { authorized: false, response: new Response("Forbidden", { status: 403 }) },
}));

function makeRequest(url: string): NextRequest {
  return new Request(url) as NextRequest;
}

describe("GET /api/v1/admin/store/orders", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsAdmin.mockReturnValue(true);
    mockOrderFindMany.mockResolvedValue([]);
  });

  it("rejects non-admins", async () => {
    mockIsAdmin.mockReturnValue(false);
    const res = await GET(makeRequest("http://localhost/api/v1/admin/store/orders"));
    expect(res.status).toBe(403);
    expect(mockOrderFindMany).not.toHaveBeenCalled();
  });

  it("lists all orders newest-first by default", async () => {
    const res = await GET(makeRequest("http://localhost/api/v1/admin/store/orders"));
    expect(res.status).toBe(200);
    expect(mockOrderFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: {}, orderBy: { createdAt: "desc" }, take: 50 })
    );
  });

  it("filters by a valid status", async () => {
    await GET(makeRequest("http://localhost/api/v1/admin/store/orders?status=placed"));
    expect(mockOrderFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: "placed" } })
    );
  });

  it("ignores an unknown status filter", async () => {
    await GET(makeRequest("http://localhost/api/v1/admin/store/orders?status=hacked"));
    expect(mockOrderFindMany).toHaveBeenCalledWith(expect.objectContaining({ where: {} }));
  });

  it("caps the limit at 100", async () => {
    await GET(makeRequest("http://localhost/api/v1/admin/store/orders?limit=5000"));
    expect(mockOrderFindMany).toHaveBeenCalledWith(expect.objectContaining({ take: 100 }));
  });

  it("includes the buyer member code so payments can be matched to members", async () => {
    await GET(makeRequest("http://localhost/api/v1/admin/store/orders"));
    const include = mockOrderFindMany.mock.calls[0][0].include;
    expect(include.buyer.select).toHaveProperty("memberCode");
    expect(include.buyer.select).toHaveProperty("mobileVerified");
  });
});
