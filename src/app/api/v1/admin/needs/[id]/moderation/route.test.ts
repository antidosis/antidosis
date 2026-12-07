import { type NextRequest } from "next/server";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "./route";

const mockRequireAdmin = vi.fn();
const mockNeedFindUnique = vi.fn();
const mockNeedUpdate = vi.fn();
const mockNeedDelete = vi.fn();
const mockAuditLog = vi.fn();

vi.mock("@/lib/admin", () => ({
  requireAdmin: () => mockRequireAdmin(),
}));

vi.mock("@/lib/audit", () => ({
  auditLog: (...args: unknown[]) => mockAuditLog(...args),
  getClientInfo: () => ({ ip: "127.0.0.1", userAgent: "test" }),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    need: {
      findUnique: (...args: unknown[]) => mockNeedFindUnique(...args),
      update: (...args: unknown[]) => mockNeedUpdate(...args),
      delete: (...args: unknown[]) => mockNeedDelete(...args),
    },
  },
}));

function makeRequest(body: Record<string, unknown>): NextRequest {
  return new Request("http://localhost/api/v1/admin/needs/need-1/moderation", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }) as NextRequest;
}

const params = { params: { id: "need-1" } };

describe("POST /api/v1/admin/needs/[id]/moderation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAdmin.mockResolvedValue({
      authorized: true,
      user: { id: "admin-1", email: "admin@antidosis.com" },
    });
    mockNeedFindUnique.mockResolvedValue({
      id: "need-1",
      title: "Flagged post",
      moderationFlag: "adult:full service",
    });
  });

  it("rejects non-admin callers", async () => {
    mockRequireAdmin.mockResolvedValue({
      authorized: false,
      response: Response.json({ error: "Forbidden" }, { status: 403 }),
    });

    const res = await POST(makeRequest({ action: "clear" }), params);
    expect(res.status).toBe(403);
    expect(mockNeedUpdate).not.toHaveBeenCalled();
  });

  it("clear lifts the quarantine and audits the decision", async () => {
    const res = await POST(makeRequest({ action: "clear" }), params);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.cleared).toBe(true);
    expect(mockNeedUpdate.mock.calls[0][0].data).toEqual({
      moderationFlag: null,
      moderationFlaggedAt: null,
    });
    expect(mockAuditLog.mock.calls[0][0].event).toBe("MODERATION_CLEARED");
  });

  it("remove deletes the post and audits it", async () => {
    const res = await POST(makeRequest({ action: "remove" }), params);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.removed).toBe(true);
    expect(mockNeedDelete).toHaveBeenCalledOnce();
    expect(mockAuditLog.mock.calls[0][0].event).toBe("MODERATION_REMOVED");
  });

  it("rejects an unknown action", async () => {
    const res = await POST(makeRequest({ action: "banish" }), params);
    expect(res.status).toBe(400);
    expect(mockNeedUpdate).not.toHaveBeenCalled();
    expect(mockNeedDelete).not.toHaveBeenCalled();
  });
});
