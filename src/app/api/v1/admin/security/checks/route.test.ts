import { type NextRequest } from "next/server";

import { describe, it, expect, vi, beforeEach } from "vitest";

import { GET } from "./route";

const mockRequireAdmin = vi.fn();
const mockRunSecurityChecks = vi.fn();

vi.mock("@/lib/admin", () => ({
  requireAdmin: () => mockRequireAdmin(),
}));

vi.mock("@/lib/security-checks", () => ({
  runSecurityChecks: (...args: unknown[]) => mockRunSecurityChecks(...args),
}));

vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}));

function makeRequest(headers: Record<string, string> = {}): NextRequest {
  return new Request("http://localhost/api/v1/admin/security/checks", {
    headers,
  }) as NextRequest;
}

describe("GET /api/v1/admin/security/checks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns the admin's response when not authorized", async () => {
    const { NextResponse } = await import("next/server");
    mockRequireAdmin.mockResolvedValue({
      authorized: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    });

    const res = await GET(makeRequest());
    expect(res.status).toBe(403);
    expect(mockRunSecurityChecks).not.toHaveBeenCalled();
  });

  it("runs the checks and returns results with a timestamp", async () => {
    mockRequireAdmin.mockResolvedValue({ authorized: true, user: { id: "admin-1" } });
    mockRunSecurityChecks.mockResolvedValue([
      { name: "Rate limiting", status: "pass", detail: "ok" },
    ]);

    const res = await GET(makeRequest({ host: "antidosis.com", "x-forwarded-proto": "https" }));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.checks).toHaveLength(1);
    expect(body.checks[0]).toEqual({ name: "Rate limiting", status: "pass", detail: "ok" });
    expect(typeof body.ranAt).toBe("string");
    expect(mockRunSecurityChecks).toHaveBeenCalledWith("https://antidosis.com");
  });

  it("falls back to x-forwarded-host and localhost", async () => {
    mockRequireAdmin.mockResolvedValue({ authorized: true, user: { id: "admin-1" } });
    mockRunSecurityChecks.mockResolvedValue([]);

    await GET(makeRequest({ "x-forwarded-host": "preview.vercel.app" }));
    expect(mockRunSecurityChecks).toHaveBeenCalledWith("https://preview.vercel.app");

    await GET(makeRequest({ host: "localhost:3000" }));
    expect(mockRunSecurityChecks).toHaveBeenCalledWith("http://localhost:3000");
  });
});
