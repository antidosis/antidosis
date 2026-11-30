import { NextRequest, NextResponse } from "next/server";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { proxy } from "./proxy";

const mockUpdateSession = vi.fn();
const mockAuditLog = vi.fn();
const mockIsIpBlocked = vi.fn();

vi.mock("@/lib/supabase/middleware", () => ({
  updateSession: (...args: unknown[]) => mockUpdateSession(...args),
}));

vi.mock("@/lib/audit", () => ({
  auditLog: (...args: unknown[]) => mockAuditLog(...args),
  getClientInfo: () => ({ ip: "127.0.0.1", userAgent: "test" }),
}));

vi.mock("@/lib/ip-blocks", () => ({
  isIpBlocked: (...args: unknown[]) => mockIsIpBlocked(...args),
}));

function request(path: string, method = "GET") {
  return new NextRequest(`https://antidosis.com${path}`, { method });
}

describe("proxy IP block enforcement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuditLog.mockResolvedValue(undefined);
    mockIsIpBlocked.mockResolvedValue(false);
    mockUpdateSession.mockResolvedValue({ response: NextResponse.next(), user: null });
  });

  it("returns 403 JSON for API routes when the IP is blocked", async () => {
    mockIsIpBlocked.mockResolvedValue(true);
    const response = await proxy(request("/api/v1/needs"));
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "Access denied" });
    expect(mockUpdateSession).not.toHaveBeenCalled();
  });

  it("returns a minimal blocked page for page routes when the IP is blocked", async () => {
    mockIsIpBlocked.mockResolvedValue(true);
    const response = await proxy(request("/exchange"));
    expect(response.status).toBe(403);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(await response.text()).toContain("Access denied");
    expect(mockUpdateSession).not.toHaveBeenCalled();
  });

  it("blocks before the www redirect", async () => {
    mockIsIpBlocked.mockResolvedValue(true);
    const blockedRequest = new NextRequest("https://www.antidosis.com/", { method: "GET" });
    const response = await proxy(blockedRequest);
    expect(response.status).toBe(403);
    expect(response.headers.get("location")).toBeNull();
  });

  it("allows traffic through when the IP is not blocked", async () => {
    const response = await proxy(request("/exchange"));
    expect(response.status).toBe(200);
    expect(mockIsIpBlocked).toHaveBeenCalledWith("127.0.0.1");
  });
});

describe("proxy direct invitation boundaries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuditLog.mockResolvedValue(undefined);
    mockIsIpBlocked.mockResolvedValue(false);
    mockUpdateSession.mockResolvedValue({ response: NextResponse.next(), user: null });
  });

  it("allows a logged-out recipient to open the join page", async () => {
    const response = await proxy(request("/contracts/join/token-123"));
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it("allows the read-only invitation preview", async () => {
    const response = await proxy(request("/api/v1/contracts/invite/token-123"));
    expect(response.status).toBe(200);
  });

  it("still requires authentication to claim an invitation", async () => {
    const response = await proxy(request("/api/v1/contracts/invite/token-123", "POST"));
    expect(response.status).toBe(401);
  });

  it("keeps other contract pages protected", async () => {
    const response = await proxy(request("/contracts/contract-123"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toContain("/login?next=");
  });

  it("keeps other contract APIs protected", async () => {
    const response = await proxy(request("/api/v1/contracts/contract-123"));
    expect(response.status).toBe(401);
  });

  it("allows an authenticated verified member into contracts", async () => {
    mockUpdateSession.mockResolvedValue({
      response: NextResponse.next(),
      user: { id: "user-1", email: "person@example.com", email_confirmed_at: "2026-01-01" },
    });
    const response = await proxy(request("/contracts/contract-123"));
    expect(response.status).toBe(200);
  });
});
