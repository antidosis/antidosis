import { type NextRequest } from "next/server";

import { describe, it, expect, vi, beforeEach } from "vitest";

import { GET, POST } from "./route";

const mockRequireAdmin = vi.fn();
const mockFindMany = vi.fn();
const mockBlockIp = vi.fn();

vi.mock("@/lib/admin", () => ({
  requireAdmin: () => mockRequireAdmin(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    ipBlock: {
      findMany: (...args: unknown[]) => mockFindMany(...args),
    },
  },
}));

vi.mock("@/lib/ip-blocks", () => ({
  blockIp: (...args: unknown[]) => mockBlockIp(...args),
}));

vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}));

function makeRequest(body?: unknown): NextRequest {
  return new Request("http://localhost/api/v1/admin/security/ip-blocks", {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  }) as NextRequest;
}

describe("GET /api/v1/admin/security/ip-blocks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects non-admins", async () => {
    const { NextResponse } = await import("next/server");
    mockRequireAdmin.mockResolvedValue({
      authorized: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    });

    const res = await GET(makeRequest());
    expect(res.status).toBe(403);
    expect(mockFindMany).not.toHaveBeenCalled();
  });

  it("lists blocks newest first", async () => {
    mockRequireAdmin.mockResolvedValue({ authorized: true, user: { id: "admin-1" } });
    mockFindMany.mockResolvedValue([{ id: "block-1", ip: "203.0.113.10" }]);

    const res = await GET(makeRequest());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.blocks).toHaveLength(1);
    expect(mockFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { createdAt: "desc" } })
    );
  });
});

describe("POST /api/v1/admin/security/ip-blocks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAdmin.mockResolvedValue({ authorized: true, user: { id: "admin-1" } });
    mockBlockIp.mockResolvedValue({ id: "block-1" });
  });

  it("creates a lifetime block when no expiry is given", async () => {
    const res = await POST(makeRequest({ ip: "203.0.113.10", reason: "credential stuffing" }));

    expect(res.status).toBe(201);
    expect(mockBlockIp).toHaveBeenCalledWith({
      ip: "203.0.113.10",
      reason: "credential stuffing",
      accountId: null,
      blockedBy: "admin-1",
      expiresAt: null,
    });
  });

  it("converts expiresInDays into an expiresAt date", async () => {
    const res = await POST(makeRequest({ ip: "203.0.113.10", expiresInDays: 7 }));

    expect(res.status).toBe(201);
    const call = mockBlockIp.mock.calls[0][0] as { expiresAt: Date };
    const deltaMs = call.expiresAt.getTime() - Date.now();
    expect(deltaMs).toBeGreaterThan(6.9 * 24 * 60 * 60 * 1000);
    expect(deltaMs).toBeLessThan(7.1 * 24 * 60 * 60 * 1000);
  });

  it("rejects invalid IPs", async () => {
    const res = await POST(makeRequest({ ip: "999.1.2.3" }));
    expect(res.status).toBe(400);
    expect(mockBlockIp).not.toHaveBeenCalled();
  });

  it("rejects hostnames", async () => {
    const res = await POST(makeRequest({ ip: "evil.example.com" }));
    expect(res.status).toBe(400);
    expect(mockBlockIp).not.toHaveBeenCalled();
  });

  it("rejects malformed JSON", async () => {
    const req = new Request("http://localhost/api/v1/admin/security/ip-blocks", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "not json",
    }) as NextRequest;
    const res = await POST(req);
    expect(res.status).toBe(400);
  });
});
