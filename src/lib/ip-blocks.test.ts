import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import { blockIp, unblockIp, isIpBlocked, clearIpBlockCache } from "./ip-blocks";

const mockFindMany = vi.fn();
const mockFindUnique = vi.fn();
const mockUpsert = vi.fn();
const mockDelete = vi.fn();
const mockAuditLog = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    ipBlock: {
      findMany: (...args: unknown[]) => mockFindMany(...args),
      findUnique: (...args: unknown[]) => mockFindUnique(...args),
      upsert: (...args: unknown[]) => mockUpsert(...args),
      delete: (...args: unknown[]) => mockDelete(...args),
    },
  },
}));

vi.mock("@/lib/audit", () => ({
  auditLog: (...args: unknown[]) => mockAuditLog(...args),
}));

vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}));

describe("isIpBlocked", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearIpBlockCache();
    mockFindMany.mockResolvedValue([{ ip: "203.0.113.10" }]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns true for a blocked IP and false for others", async () => {
    expect(await isIpBlocked("203.0.113.10")).toBe(true);
    expect(await isIpBlocked("198.51.100.2")).toBe(false);
  });

  it("ignores empty and unknown IPs", async () => {
    expect(await isIpBlocked("")).toBe(false);
    expect(await isIpBlocked("unknown")).toBe(false);
    expect(mockFindMany).not.toHaveBeenCalled();
  });

  it("only loads non-expired blocks", async () => {
    await isIpBlocked("203.0.113.10");
    expect(mockFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { OR: [{ expiresAt: null }, { expiresAt: { gt: expect.any(Date) } }] },
      })
    );
  });

  it("caches the block list across calls within the TTL", async () => {
    await isIpBlocked("203.0.113.10");
    await isIpBlocked("198.51.100.2");
    expect(mockFindMany).toHaveBeenCalledTimes(1);
  });

  it("reloads after the cache TTL expires", async () => {
    vi.useFakeTimers();
    await isIpBlocked("203.0.113.10");
    vi.advanceTimersByTime(31_000);
    await isIpBlocked("203.0.113.10");
    expect(mockFindMany).toHaveBeenCalledTimes(2);
  });

  it("fails open when the database check errors", async () => {
    mockFindMany.mockRejectedValue(new Error("db down"));
    expect(await isIpBlocked("203.0.113.10")).toBe(false);
  });
});

describe("blockIp", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearIpBlockCache();
    mockUpsert.mockResolvedValue({ id: "block-1" });
    mockAuditLog.mockResolvedValue(undefined);
  });

  it("upserts the block and writes an IP_BLOCKED audit entry", async () => {
    const expiresAt = new Date("2027-01-01T00:00:00Z");
    await blockIp({
      ip: "203.0.113.10",
      reason: "credential stuffing",
      accountId: "profile-9",
      blockedBy: "admin-1",
      expiresAt,
    });

    expect(mockUpsert).toHaveBeenCalledWith({
      where: { ip: "203.0.113.10" },
      create: {
        ip: "203.0.113.10",
        reason: "credential stuffing",
        accountId: "profile-9",
        blockedBy: "admin-1",
        expiresAt,
      },
      update: {
        reason: "credential stuffing",
        accountId: "profile-9",
        blockedBy: "admin-1",
        expiresAt,
      },
    });
    expect(mockAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "IP_BLOCKED",
        userId: "admin-1",
        ip: "203.0.113.10",
        severity: "warning",
        metadata: expect.objectContaining({ reason: "credential stuffing" }),
      })
    );
  });

  it("records lifetime blocks when expiresAt is omitted", async () => {
    await blockIp({ ip: "203.0.113.10", blockedBy: "admin-1" });
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ expiresAt: null }),
      })
    );
    expect(mockAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: expect.objectContaining({ expiresAt: "lifetime" }),
      })
    );
  });

  it("invalidates the cache so the new block applies immediately", async () => {
    mockFindMany.mockResolvedValue([]);
    expect(await isIpBlocked("203.0.113.10")).toBe(false);

    await blockIp({ ip: "203.0.113.10", blockedBy: "admin-1" });

    mockFindMany.mockResolvedValue([{ ip: "203.0.113.10" }]);
    expect(await isIpBlocked("203.0.113.10")).toBe(true);
    expect(mockFindMany).toHaveBeenCalledTimes(2);
  });
});

describe("unblockIp", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearIpBlockCache();
    mockAuditLog.mockResolvedValue(undefined);
  });

  it("deletes the block and writes an IP_UNBLOCKED audit entry", async () => {
    mockFindUnique.mockResolvedValue({ id: "block-1", ip: "203.0.113.10", reason: "spam" });

    const removed = await unblockIp("203.0.113.10", "admin-1");

    expect(removed).toBe(true);
    expect(mockDelete).toHaveBeenCalledWith({ where: { ip: "203.0.113.10" } });
    expect(mockAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ event: "IP_UNBLOCKED", userId: "admin-1", ip: "203.0.113.10" })
    );
  });

  it("returns false when no block exists", async () => {
    mockFindUnique.mockResolvedValue(null);
    expect(await unblockIp("203.0.113.10")).toBe(false);
    expect(mockDelete).not.toHaveBeenCalled();
    expect(mockAuditLog).not.toHaveBeenCalled();
  });
});
