import { type NextRequest } from "next/server";

import { describe, it, expect, vi, beforeEach } from "vitest";

import { DELETE } from "./route";

const mockRequireAdmin = vi.fn();
const mockFindUnique = vi.fn();
const mockUnblockIp = vi.fn();

vi.mock("@/lib/admin", () => ({
  requireAdmin: () => mockRequireAdmin(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    ipBlock: {
      findUnique: (...args: unknown[]) => mockFindUnique(...args),
    },
  },
}));

vi.mock("@/lib/ip-blocks", () => ({
  unblockIp: (...args: unknown[]) => mockUnblockIp(...args),
}));

vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}));

function makeRequest(): NextRequest {
  return new Request("http://localhost/api/v1/admin/security/ip-blocks/block-1", {
    method: "DELETE",
  }) as NextRequest;
}

const ctx = { params: { id: "block-1" } };

describe("DELETE /api/v1/admin/security/ip-blocks/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects non-admins", async () => {
    const { NextResponse } = await import("next/server");
    mockRequireAdmin.mockResolvedValue({
      authorized: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    });

    const res = await DELETE(makeRequest(), ctx);
    expect(res.status).toBe(403);
    expect(mockUnblockIp).not.toHaveBeenCalled();
  });

  it("returns 404 when the block does not exist", async () => {
    mockRequireAdmin.mockResolvedValue({ authorized: true, user: { id: "admin-1" } });
    mockFindUnique.mockResolvedValue(null);

    const res = await DELETE(makeRequest(), ctx);
    expect(res.status).toBe(404);
    expect(mockUnblockIp).not.toHaveBeenCalled();
  });

  it("unblocks the IP and attributes the action to the admin", async () => {
    mockRequireAdmin.mockResolvedValue({ authorized: true, user: { id: "admin-1" } });
    mockFindUnique.mockResolvedValue({ id: "block-1", ip: "203.0.113.10" });
    mockUnblockIp.mockResolvedValue(true);

    const res = await DELETE(makeRequest(), ctx);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(mockUnblockIp).toHaveBeenCalledWith("203.0.113.10", "admin-1");
  });
});
