import { type NextRequest } from "next/server";

import { describe, it, expect, vi, beforeEach } from "vitest";

import { PATCH } from "./[id]/route";
import { GET } from "./route";

const mockInterestFindMany = vi.fn();
const mockInterestFindUnique = vi.fn();
const mockInterestUpdate = vi.fn();
const mockIsAdmin = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    meshInterest: {
      findMany: (...args: unknown[]) => mockInterestFindMany(...args),
      findUnique: (...args: unknown[]) => mockInterestFindUnique(...args),
      update: (...args: unknown[]) => mockInterestUpdate(...args),
    },
  },
}));

vi.mock("@/lib/admin", () => ({
  requireAdmin: () =>
    mockIsAdmin()
      ? { authorized: true }
      : { authorized: false, response: new Response("Forbidden", { status: 403 }) },
}));

function makeRequest(url: string, init?: RequestInit): NextRequest {
  return new Request(url, init) as NextRequest;
}

const ctx = { params: { id: "i1" } };
const INTEREST = { id: "i1", kind: "node", status: "new" };

describe("admin mesh interest queue", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsAdmin.mockReturnValue(true);
    mockInterestFindMany.mockResolvedValue([INTEREST]);
    mockInterestFindUnique.mockResolvedValue(INTEREST);
    mockInterestUpdate.mockResolvedValue({ ...INTEREST, status: "contacted" });
  });

  it("GET rejects non-admins", async () => {
    mockIsAdmin.mockReturnValue(false);
    const res = await GET(makeRequest("http://localhost/api/v1/admin/store/interest"));
    expect(res.status).toBe(403);
    expect(mockInterestFindMany).not.toHaveBeenCalled();
  });

  it("GET defaults to the new queue", async () => {
    const res = await GET(makeRequest("http://localhost/api/v1/admin/store/interest"));
    expect(res.status).toBe(200);
    expect(mockInterestFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: "new" } })
    );
  });

  it("GET filters by kind and ignores unknown filter values", async () => {
    await GET(makeRequest("http://localhost/api/v1/admin/store/interest?status=all&kind=node"));
    expect(mockInterestFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { kind: "node" } })
    );

    await GET(makeRequest("http://localhost/api/v1/admin/store/interest?status=bogus&kind=bogus"));
    expect(mockInterestFindMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: {} }));
  });

  it("PATCH updates the triage status", async () => {
    const res = await PATCH(
      makeRequest("http://localhost/api/v1/admin/store/interest/i1", {
        method: "PATCH",
        body: JSON.stringify({ status: "contacted" }),
      }),
      ctx
    );
    expect(res.status).toBe(200);
    expect(mockInterestUpdate).toHaveBeenCalledWith({
      where: { id: "i1" },
      data: { status: "contacted" },
    });
  });

  it("PATCH rejects invalid status values", async () => {
    const res = await PATCH(
      makeRequest("http://localhost/api/v1/admin/store/interest/i1", {
        method: "PATCH",
        body: JSON.stringify({ status: "deleted" }),
      }),
      ctx
    );
    expect(res.status).toBe(400);
    expect(mockInterestUpdate).not.toHaveBeenCalled();
  });

  it("PATCH returns 404 for an unknown submission", async () => {
    mockInterestFindUnique.mockResolvedValue(null);
    const res = await PATCH(
      makeRequest("http://localhost/api/v1/admin/store/interest/ghost", {
        method: "PATCH",
        body: JSON.stringify({ status: "closed" }),
      }),
      { params: { id: "ghost" } }
    );
    expect(res.status).toBe(404);
  });

  it("PATCH rejects non-admins", async () => {
    mockIsAdmin.mockReturnValue(false);
    const res = await PATCH(
      makeRequest("http://localhost/api/v1/admin/store/interest/i1", {
        method: "PATCH",
        body: JSON.stringify({ status: "closed" }),
      }),
      ctx
    );
    expect(res.status).toBe(403);
  });
});
