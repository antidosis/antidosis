import { type NextRequest } from "next/server";

import { describe, it, expect, vi, beforeEach } from "vitest";

import { PATCH } from "./route";

const mockSupportFindUnique = vi.fn();
const mockSupportUpdate = vi.fn();
const mockIsAdmin = vi.fn();
const mockResolveEntityId = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    supportRequest: {
      findUnique: (...args: unknown[]) => mockSupportFindUnique(...args),
      update: (...args: unknown[]) => mockSupportUpdate(...args),
    },
  },
}));

vi.mock("@/lib/admin", () => ({
  requireAdmin: () =>
    mockIsAdmin()
      ? { authorized: true }
      : { authorized: false, response: new Response("Forbidden", { status: 403 }) },
}));

vi.mock("@/lib/resolve-id", () => ({
  resolveEntityId: (...args: unknown[]) => mockResolveEntityId(...args),
}));

const mockSendSupportReplyEmail = vi.fn().mockResolvedValue(undefined);
vi.mock("@/lib/email", () => ({
  sendSupportReplyEmail: (...args: unknown[]) => mockSendSupportReplyEmail(...args),
}));

vi.mock("@/lib/security/sanitize", () => ({
  sanitizePlainText: (text: string) => text,
}));

function makeRequest(url: string, init?: RequestInit): NextRequest {
  return new Request(url, init) as NextRequest;
}

const ctx = { params: { id: "t1" } };
const TICKET = { id: "t1", status: "open", response: null };
const PROFILE = { id: "p1", fullName: "Pat", email: "pat@example.com", handle: null };

describe("PATCH /api/v1/admin/support/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsAdmin.mockReturnValue(true);
    mockResolveEntityId.mockResolvedValue("t1");
    mockSupportFindUnique.mockResolvedValue(TICKET);
    mockSupportUpdate.mockResolvedValue({ ...TICKET, status: "resolved", profile: PROFILE });
  });

  it("rejects non-admins", async () => {
    mockIsAdmin.mockReturnValue(false);
    const res = await PATCH(
      makeRequest("http://localhost/api/v1/admin/support/t1", {
        method: "PATCH",
        body: JSON.stringify({ response: "Thanks" }),
      }),
      ctx
    );
    expect(res.status).toBe(403);
  });

  it("replying resolves the ticket and stamps respondedAt", async () => {
    const res = await PATCH(
      makeRequest("http://localhost/api/v1/admin/support/t1", {
        method: "PATCH",
        body: JSON.stringify({ response: "We've reset it for you." }),
      }),
      ctx
    );
    expect(res.status).toBe(200);
    const data = mockSupportUpdate.mock.calls[0][0].data;
    expect(data.response).toBe("We've reset it for you.");
    expect(data.status).toBe("resolved");
    expect(data.respondedAt).toBeInstanceOf(Date);
  });

  it("status-only updates do not touch the response", async () => {
    const res = await PATCH(
      makeRequest("http://localhost/api/v1/admin/support/t1", {
        method: "PATCH",
        body: JSON.stringify({ status: "in_progress" }),
      }),
      ctx
    );
    expect(res.status).toBe(200);
    const data = mockSupportUpdate.mock.calls[0][0].data;
    expect(data).toEqual({ status: "in_progress" });
  });

  it("rejects invalid status values", async () => {
    const res = await PATCH(
      makeRequest("http://localhost/api/v1/admin/support/t1", {
        method: "PATCH",
        body: JSON.stringify({ status: "deleted" }),
      }),
      ctx
    );
    expect(res.status).toBe(400);
    expect(mockSupportUpdate).not.toHaveBeenCalled();
  });

  it("rejects an empty update", async () => {
    const res = await PATCH(
      makeRequest("http://localhost/api/v1/admin/support/t1", {
        method: "PATCH",
        body: JSON.stringify({}),
      }),
      ctx
    );
    expect(res.status).toBe(400);
  });

  it("rejects non-string responses", async () => {
    const res = await PATCH(
      makeRequest("http://localhost/api/v1/admin/support/t1", {
        method: "PATCH",
        body: JSON.stringify({ response: 42 }),
      }),
      ctx
    );
    expect(res.status).toBe(400);
  });

  it("returns 404 for an unknown ticket", async () => {
    mockSupportFindUnique.mockResolvedValue(null);
    const res = await PATCH(
      makeRequest("http://localhost/api/v1/admin/support/ghost", {
        method: "PATCH",
        body: JSON.stringify({ status: "resolved" }),
      }),
      { params: { id: "ghost" } }
    );
    expect(res.status).toBe(404);
  });

  it("caps responses at the maximum length", async () => {
    await PATCH(
      makeRequest("http://localhost/api/v1/admin/support/t1", {
        method: "PATCH",
        body: JSON.stringify({ response: "x".repeat(5000) }),
      }),
      ctx
    );
    expect(mockSupportUpdate.mock.calls[0][0].data.response).toHaveLength(4000);
  });
});
