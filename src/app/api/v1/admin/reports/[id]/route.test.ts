import { type NextRequest } from "next/server";

import { describe, it, expect, vi, beforeEach } from "vitest";

import { PATCH } from "./route";

const mockFindUnique = vi.fn();
const mockUpdate = vi.fn();
const mockProfileFindUnique = vi.fn();
const mockProfileUpdate = vi.fn();
const mockRequireAdmin = vi.fn();
const mockApplyReportOutcome = vi.fn();
const mockSendReportResolved = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    report: {
      findUnique: (...args: unknown[]) => mockFindUnique(...args),
      update: (...args: unknown[]) => mockUpdate(...args),
    },
    profile: {
      findUnique: (...args: unknown[]) => mockProfileFindUnique(...args),
      update: (...args: unknown[]) => mockProfileUpdate(...args),
    },
  },
}));

vi.mock("@/lib/admin", () => ({
  requireAdmin: () => mockRequireAdmin(),
}));

vi.mock("@/lib/report-points", () => ({
  applyReportOutcome: (...args: unknown[]) => mockApplyReportOutcome(...args),
}));

vi.mock("@/lib/email", () => ({
  sendReportResolvedEmail: (...args: unknown[]) => mockSendReportResolved(...args),
}));

vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}));

const ctx = { params: { id: "report-1" } };

function makeRequest(body?: Record<string, unknown>): NextRequest {
  return new Request("http://localhost/api/v1/admin/reports/report-1", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  }) as NextRequest;
}

describe("PATCH /api/v1/admin/reports/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAdmin.mockResolvedValue({ authorized: true, user: { id: "admin-1" } });
    mockFindUnique.mockResolvedValue({
      id: "report-1",
      status: "open",
      reporterId: "reporter-1",
    });
    mockUpdate.mockImplementation(({ data }: { data: Record<string, unknown> }) =>
      Promise.resolve({ id: "report-1", ...data })
    );
    mockProfileFindUnique.mockResolvedValue({ email: "reporter@example.com" });
    mockApplyReportOutcome.mockResolvedValue({ previous: 0, next: 2, delta: 2 });
    mockSendReportResolved.mockResolvedValue(undefined);
  });

  it("returns the admin's response when not authorized", async () => {
    const { NextResponse } = await import("next/server");
    mockRequireAdmin.mockResolvedValue({
      authorized: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    });

    const res = await PATCH(makeRequest({ outcome: "upheld" }), ctx);
    expect(res.status).toBe(403);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("returns 400 when no outcome is given", async () => {
    const res = await PATCH(makeRequest({}), ctx);
    expect(res.status).toBe(400);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("returns 404 when the report does not exist", async () => {
    mockFindUnique.mockResolvedValue(null);
    const res = await PATCH(makeRequest({ outcome: "upheld" }), ctx);
    expect(res.status).toBe(404);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("stores the resolution audit fields when upholding", async () => {
    const res = await PATCH(makeRequest({ outcome: "upheld", note: "confirmed scam" }), ctx);
    expect(res.status).toBe(200);

    expect(mockUpdate).toHaveBeenCalledWith({
      where: { id: "report-1" },
      data: expect.objectContaining({
        status: "resolved",
        resolvedBy: "admin-1",
        resolvedAt: expect.any(Date),
        resolutionNote: "confirmed scam",
      }),
    });

    const body = await res.json();
    expect(body.report.outcome).toBe("upheld");
  });

  it("rewards the reporter and emails them when a report is upheld", async () => {
    const res = await PATCH(makeRequest({ outcome: "upheld", note: "confirmed scam" }), ctx);
    expect(res.status).toBe(200);

    expect(mockApplyReportOutcome).toHaveBeenCalledWith("reporter-1", "upheld");
    expect(mockProfileUpdate).toHaveBeenCalledWith({
      where: { id: "reporter-1" },
      data: { goodReports: { increment: 1 } },
    });
    expect(mockSendReportResolved).toHaveBeenCalledWith(
      "reporter@example.com",
      true,
      "confirmed scam"
    );
  });

  it("penalises the reporter and emails them when a report is dismissed", async () => {
    mockApplyReportOutcome.mockResolvedValue({ previous: 0, next: -2, delta: -2 });

    const res = await PATCH(makeRequest({ outcome: "dismissed" }), ctx);
    expect(res.status).toBe(200);

    expect(mockUpdate).toHaveBeenCalledWith({
      where: { id: "report-1" },
      data: expect.objectContaining({ status: "dismissed", resolutionNote: null }),
    });
    expect(mockApplyReportOutcome).toHaveBeenCalledWith("reporter-1", "dismissed");
    expect(mockProfileUpdate).toHaveBeenCalledWith({
      where: { id: "reporter-1" },
      data: { badReports: { increment: 1 } },
    });
    expect(mockSendReportResolved).toHaveBeenCalledWith("reporter@example.com", false, undefined);
  });

  it("maps the legacy status alias onto an outcome", async () => {
    const res = await PATCH(makeRequest({ status: "resolved" }), ctx);
    expect(res.status).toBe(200);
    expect(mockApplyReportOutcome).toHaveBeenCalledWith("reporter-1", "upheld");
  });

  it("rejects re-resolution so the score is adjusted exactly once", async () => {
    mockFindUnique.mockResolvedValue({
      id: "report-1",
      status: "resolved",
      reporterId: "reporter-1",
    });

    const res = await PATCH(makeRequest({ outcome: "dismissed" }), ctx);
    expect(res.status).toBe(409);
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockApplyReportOutcome).not.toHaveBeenCalled();
    expect(mockSendReportResolved).not.toHaveBeenCalled();
  });

  it("still resolves when the notification email fails", async () => {
    mockSendReportResolved.mockRejectedValue(new Error("resend down"));
    const res = await PATCH(makeRequest({ outcome: "upheld" }), ctx);
    expect(res.status).toBe(200);
    expect(mockApplyReportOutcome).toHaveBeenCalled();
  });
});
