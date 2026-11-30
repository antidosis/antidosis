import { type NextRequest } from "next/server";

import { describe, it, expect, vi, beforeEach } from "vitest";

import { POST } from "./route";

// ─── Prisma mocks ───
const mockReportFindUnique = vi.fn();
const mockReportCreate = vi.fn();
const mockReportUpdate = vi.fn();
const mockProfileFindUnique = vi.fn();
const mockNeedFindUnique = vi.fn();
const mockNeedMessageFindUnique = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    report: {
      findUnique: (...args: unknown[]) => mockReportFindUnique(...args),
      create: (...args: unknown[]) => mockReportCreate(...args),
      update: (...args: unknown[]) => mockReportUpdate(...args),
    },
    profile: {
      findUnique: (...args: unknown[]) => mockProfileFindUnique(...args),
    },
    need: {
      findUnique: (...args: unknown[]) => mockNeedFindUnique(...args),
    },
    needMessage: {
      findUnique: (...args: unknown[]) => mockNeedMessageFindUnique(...args),
    },
  },
}));

// ─── Email mocks (contract from @/lib/email — landed concurrently) ───
const mockSendReportReceived = vi.fn();
const mockSendAdminAlert = vi.fn();

vi.mock("@/lib/email", () => ({
  sendReportReceivedEmail: (...args: unknown[]) => mockSendReportReceived(...args),
  sendAdminAlert: (...args: unknown[]) => mockSendAdminAlert(...args),
}));

// ─── Supabase mocks ───
const mockGetUser = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: () => ({
    auth: { getUser: () => mockGetUser() },
  }),
}));

// ─── Participation gate mock ───
const mockParticipation = vi.fn();

vi.mock("@/lib/participation", () => ({
  requireVerifiedParticipation: (...args: unknown[]) => mockParticipation(...args),
}));

// ─── Rate limit mocks ───
const mockRateLimit = vi.fn();

vi.mock("@/lib/rate-limit", () => ({
  rateLimit: (...args: unknown[]) => mockRateLimit(...args),
  getRateLimitIdentifier: () => "test-id",
}));

vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}));

const NEED_ID = "11111111-1111-4111-8111-111111111111";
const PROFILE_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_PROFILE_ID = "33333333-3333-4333-8333-333333333333";

function makeRequest(body?: Record<string, unknown>): NextRequest {
  return new Request("http://localhost/api/v1/reports", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  }) as NextRequest;
}

const validBody = {
  targetType: "need",
  targetId: NEED_ID,
  reason: "scam",
  details: " asked for money up front ",
};

describe("POST /api/v1/reports", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
    mockParticipation.mockResolvedValue({ ok: true, profileId: PROFILE_ID });
    mockRateLimit.mockResolvedValue({ allowed: true, remaining: 9, resetAt: Date.now() + 60_000 });
    mockNeedFindUnique.mockResolvedValue({ title: "Moving help", posterId: OTHER_PROFILE_ID });
    mockProfileFindUnique.mockResolvedValue({
      email: "reporter@example.com",
      memberCode: "ANT-123456",
      fullName: "Bad Actor",
      handle: "bad_actor",
    });
    mockReportFindUnique.mockResolvedValue(null);
    mockReportCreate.mockResolvedValue({ id: "report-1", status: "open" });
    mockSendReportReceived.mockResolvedValue(undefined);
    mockSendAdminAlert.mockResolvedValue(undefined);
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: new Error("Auth error") });
    const res = await POST(makeRequest(validBody));
    expect(res.status).toBe(401);
    expect(mockReportCreate).not.toHaveBeenCalled();
  });

  it("returns 403 when the participation gate rejects", async () => {
    const { NextResponse } = await import("next/server");
    mockParticipation.mockResolvedValue({
      ok: false,
      response: NextResponse.json(
        { error: "suspended", code: "ACCOUNT_SUSPENDED" },
        { status: 403 }
      ),
    });
    const res = await POST(makeRequest(validBody));
    expect(res.status).toBe(403);
    expect(mockReportCreate).not.toHaveBeenCalled();
  });

  it("returns 429 when rate limited", async () => {
    mockRateLimit.mockResolvedValue({ allowed: false, remaining: 0, resetAt: Date.now() });
    const res = await POST(makeRequest(validBody));
    expect(res.status).toBe(429);
    expect(mockReportCreate).not.toHaveBeenCalled();
  });

  it("returns 400 for an invalid body", async () => {
    const res = await POST(
      makeRequest({ targetType: "need", targetId: "not-a-uuid", reason: "scam" })
    );
    expect(res.status).toBe(400);
    expect(mockReportCreate).not.toHaveBeenCalled();
  });

  it.each(["phishing", "malicious_listing", "harassment", "illegal"])(
    "accepts the %s reason",
    async (reason) => {
      const res = await POST(makeRequest({ ...validBody, reason }));
      expect(res.status).toBe(201);
      expect(mockReportCreate).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ reason }) })
      );
    }
  );

  it("returns 400 when reporting your own profile", async () => {
    const res = await POST(
      makeRequest({ targetType: "profile", targetId: PROFILE_ID, reason: "abuse" })
    );
    expect(res.status).toBe(400);
    expect(mockReportCreate).not.toHaveBeenCalled();
  });

  it("returns 400 when reporting your own need", async () => {
    mockNeedFindUnique.mockResolvedValue({ title: "My need", posterId: PROFILE_ID });
    const res = await POST(makeRequest(validBody));
    expect(res.status).toBe(400);
    expect(mockReportCreate).not.toHaveBeenCalled();
  });

  it("returns 400 when reporting your own message", async () => {
    mockNeedMessageFindUnique.mockResolvedValue({ senderId: PROFILE_ID });
    const res = await POST(
      makeRequest({ targetType: "message", targetId: NEED_ID, reason: "harassment" })
    );
    expect(res.status).toBe(400);
    expect(mockReportCreate).not.toHaveBeenCalled();
  });

  it("creates a report with sanitized details", async () => {
    const res = await POST(makeRequest(validBody));
    expect(res.status).toBe(201);

    const body = await res.json();
    expect(body.report).toEqual({ id: "report-1", status: "open" });
    expect(mockReportCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        reporterId: PROFILE_ID,
        reason: "scam",
        details: "asked for money up front",
      }),
    });
  });

  it("fires the reporter confirmation and the admin alert on creation", async () => {
    const res = await POST(makeRequest(validBody));
    expect(res.status).toBe(201);

    expect(mockSendReportReceived).toHaveBeenCalledWith(
      "reporter@example.com",
      'the need "Moving help"'
    );
    expect(mockSendAdminAlert).toHaveBeenCalledWith("New report: scam (need)", [
      "Reporter: ANT-123456",
      `Target: need ${NEED_ID}`,
      "Reason: scam",
    ]);
  });

  it("still creates the report when the emails fail", async () => {
    mockSendAdminAlert.mockRejectedValue(new Error("resend down"));
    const res = await POST(makeRequest(validBody));
    expect(res.status).toBe(201);
  });

  it("returns a friendly duplicate message and refreshes an open report", async () => {
    mockReportFindUnique.mockResolvedValue({ id: "report-1", status: "open" });
    mockReportUpdate.mockResolvedValue({ id: "report-1", status: "open" });

    const res = await POST(makeRequest(validBody));
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.duplicate).toBe(true);
    expect(body.message).toMatch(/already reported/i);
    expect(mockReportUpdate).toHaveBeenCalledWith({
      where: { id: "report-1" },
      data: expect.objectContaining({ reason: "scam" }),
    });
    expect(mockSendAdminAlert).not.toHaveBeenCalled();
  });

  it("does not re-open an already-reviewed report", async () => {
    mockReportFindUnique.mockResolvedValue({ id: "report-1", status: "resolved" });

    const res = await POST(makeRequest(validBody));
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.duplicate).toBe(true);
    expect(body.message).toMatch(/reviewed/i);
    expect(mockReportUpdate).not.toHaveBeenCalled();
    expect(mockReportCreate).not.toHaveBeenCalled();
    expect(mockSendAdminAlert).not.toHaveBeenCalled();
  });
});
