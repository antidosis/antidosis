import { describe, expect, it, vi, beforeEach } from "vitest";

import { CONTRACT_EVENT_ACTIONS, getContractEvents, logContractEvent } from "./contract-events";

const mockCreate = vi.fn();
const mockFindMany = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    contractEvent: {
      create: (...args: unknown[]) => mockCreate(...args),
      findMany: (...args: unknown[]) => mockFindMany(...args),
    },
  },
}));

const mockLoggerError = vi.fn();
vi.mock("@/lib/logger", () => ({
  logger: { error: (...args: unknown[]) => mockLoggerError(...args) },
}));

describe("logContractEvent", () => {
  beforeEach(() => vi.clearAllMocks());

  it("writes an append-only event with actor, detail and status transition", async () => {
    mockCreate.mockResolvedValue({});
    await logContractEvent({
      contractId: "c1",
      actorId: "p1",
      action: "signed",
      detail: { party: "initiator", ip: "1.2.3.4" },
      statusBefore: "terms_agreed",
      statusAfter: "signed",
    });
    expect(mockCreate).toHaveBeenCalledWith({
      data: {
        contractId: "c1",
        actorId: "p1",
        action: "signed",
        detail: { party: "initiator", ip: "1.2.3.4" },
        statusBefore: "terms_agreed",
        statusAfter: "signed",
      },
    });
  });

  it("defaults actor to null (system) and detail/status to null", async () => {
    mockCreate.mockResolvedValue({});
    await logContractEvent({ contractId: "c1", action: "created" });
    expect(mockCreate).toHaveBeenCalledWith({
      data: {
        contractId: "c1",
        actorId: null,
        action: "created",
        detail: undefined,
        statusBefore: null,
        statusAfter: null,
      },
    });
  });

  it("never throws — audit failures are swallowed to the error log", async () => {
    mockCreate.mockRejectedValue(new Error("db down"));
    await expect(logContractEvent({ contractId: "c1", action: "signed" })).resolves.toBeUndefined();
    expect(mockLoggerError).toHaveBeenCalledWith(
      "Failed to write contract audit event",
      expect.any(Error),
      expect.objectContaining({ contractId: "c1", action: "signed" })
    );
  });

  it("covers the full lifecycle action vocabulary", () => {
    // The audit trail must be able to record every lifecycle transition the
    // contract flow can produce — including direct-agreement invites.
    for (const action of [
      "created",
      "invited",
      "invite_claimed",
      "terms_submitted",
      "terms_agreed",
      "signed",
      "completed",
      "cancelled",
      "review_submitted",
    ]) {
      expect(CONTRACT_EVENT_ACTIONS).toContain(action);
    }
  });
});

describe("getContractEvents", () => {
  beforeEach(() => vi.clearAllMocks());

  it("loads the trail newest-first with actor names", async () => {
    mockFindMany.mockResolvedValue([{ id: "e2" }, { id: "e1" }]);
    const events = await getContractEvents("c1");
    expect(events).toHaveLength(2);
    expect(mockFindMany).toHaveBeenCalledWith({
      where: { contractId: "c1" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 200,
      include: { actor: { select: { id: true, fullName: true } } },
    });
  });

  it("respects a custom limit", async () => {
    mockFindMany.mockResolvedValue([]);
    await getContractEvents("c1", 10);
    expect(mockFindMany).toHaveBeenCalledWith(expect.objectContaining({ take: 10 }));
  });
});
