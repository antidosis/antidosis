import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { sendDirectMessageSchema, sendTerminalMessageSchema } from "@/lib/schemas";

import {
  createFlushGuard,
  enqueueTransmission,
  flushOutboxQueue,
  loadOutbox,
  removeTransmission,
  saveOutbox,
  type FlushSendResult,
  type QueuedTransmission,
} from "./terminal-offline";

const USER = "user-1";

const CHANNEL_ID = "11111111-1111-4111-8111-111111111111";
const CHANNEL2_ID = "33333333-3333-4333-8333-333333333333";
const PEER_ID = "22222222-2222-4222-8222-222222222222";

function makeItem(overrides: Partial<QueuedTransmission> = {}): QueuedTransmission {
  return {
    id: crypto.randomUUID(),
    kind: "channel",
    targetId: CHANNEL_ID,
    targetName: "general",
    content: "hello",
    queuedAt: Date.now(),
    ...overrides,
  };
}

function deferred() {
  let resolve!: () => void;
  let reject!: (e?: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("relay outbox", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    // Simulation data must not persist — wipe all storage between tests.
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("starts empty", () => {
    expect(loadOutbox(USER)).toEqual([]);
  });

  it("enqueues and reloads transmissions in order", () => {
    enqueueTransmission(USER, {
      kind: "channel",
      targetId: "ch1",
      targetName: "general",
      content: "first",
    });
    enqueueTransmission(USER, {
      kind: "dm",
      targetId: "u2",
      targetName: "Marco",
      content: "second",
    });
    const queue = loadOutbox(USER);
    expect(queue).toHaveLength(2);
    expect(queue[0].content).toBe("first");
    expect(queue[1].content).toBe("second");
    expect(queue[0].id).toBeTruthy();
    expect(queue[0].queuedAt).toBeGreaterThan(0);
  });

  it("removes a flushed transmission and clears storage when empty", () => {
    const queue = enqueueTransmission(USER, {
      kind: "channel",
      targetId: "ch1",
      targetName: "general",
      content: "hello",
    });
    const after = removeTransmission(USER, queue[0].id);
    expect(after).toEqual([]);
    expect(window.localStorage.getItem("antidosis-relay-outbox:" + USER)).toBeNull();
  });

  it("keeps queues separate per member", () => {
    enqueueTransmission("user-a", {
      kind: "channel",
      targetId: "ch1",
      targetName: "general",
      content: "a's message",
    });
    expect(loadOutbox("user-b")).toEqual([]);
    expect(loadOutbox("user-a")).toHaveLength(1);
  });

  it("caps the queue at 50 transmissions", () => {
    for (let i = 0; i < 60; i++) {
      enqueueTransmission(USER, {
        kind: "channel",
        targetId: "ch1",
        targetName: "general",
        content: `msg ${i}`,
      });
    }
    const queue = loadOutbox(USER);
    expect(queue).toHaveLength(50);
    expect(queue[0].content).toBe("msg 10");
    expect(queue[49].content).toBe("msg 59");
  });

  it("survives corrupted storage", () => {
    window.localStorage.setItem("antidosis-relay-outbox:" + USER, "not json{");
    expect(loadOutbox(USER)).toEqual([]);
    window.localStorage.setItem("antidosis-relay-outbox:" + USER, JSON.stringify({ nope: 1 }));
    expect(loadOutbox(USER)).toEqual([]);
    window.localStorage.setItem(
      "antidosis-relay-outbox:" + USER,
      JSON.stringify([{ bad: "shape" }, null])
    );
    expect(loadOutbox(USER)).toEqual([]);
  });

  it("saveOutbox with an empty queue removes the key", () => {
    enqueueTransmission(USER, {
      kind: "dm",
      targetId: "u2",
      targetName: "Marco",
      content: "hi",
    });
    saveOutbox(USER, []);
    expect(window.localStorage.getItem("antidosis-relay-outbox:" + USER)).toBeNull();
  });
});

describe("flushOutboxQueue", () => {
  afterEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("sends every item strictly in order, one at a time", async () => {
    const items = [
      makeItem({ content: "first" }),
      makeItem({ content: "second" }),
      makeItem({ content: "third" }),
    ];
    let inFlight = 0;
    let maxInFlight = 0;
    const order: string[] = [];
    const send = vi.fn(async (item: QueuedTransmission): Promise<FlushSendResult> => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      order.push(item.content);
      await new Promise((r) => setTimeout(r, 5));
      inFlight -= 1;
      return { ok: true };
    });

    const summary = await flushOutboxQueue({ items, send });

    expect(order).toEqual(["first", "second", "third"]);
    expect(maxInFlight).toBe(1);
    expect(summary.sent).toBe(3);
    expect(summary.dropped).toBe(0);
    expect(summary.aborted).toBe(false);
    expect(summary.remaining).toEqual([]);
    expect(summary.outcomes.map((o) => o.result)).toEqual(["sent", "sent", "sent"]);
    expect(summary.outcomes.map((o) => o.item.id)).toEqual(items.map((i) => i.id));
  });

  it("a mid-flush network failure keeps the failed item and everything after it", async () => {
    const items = [
      makeItem({ content: "sent-ok" }),
      makeItem({ content: "link-died" }),
      makeItem({ content: "never-attempted" }),
    ];
    const send = vi.fn(async (item: QueuedTransmission): Promise<FlushSendResult> => {
      if (item.content === "link-died") throw new TypeError("fetch failed");
      return { ok: true };
    });

    const summary = await flushOutboxQueue({ items, send });

    expect(summary.sent).toBe(1);
    expect(summary.dropped).toBe(0);
    expect(summary.aborted).toBe(true);
    expect(summary.remaining.map((i) => i.content)).toEqual(["link-died", "never-attempted"]);
    // Only the completed send produced an outcome — the throw did not.
    expect(summary.outcomes).toHaveLength(1);
    expect(summary.outcomes[0].result).toBe("sent");
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("a 401 keeps the whole queue for the next flush", async () => {
    const items = [
      makeItem({ content: "one" }),
      makeItem({ content: "two" }),
      makeItem({ content: "three" }),
    ];
    const send = vi.fn(async (): Promise<FlushSendResult> => ({
      ok: false,
      status: 401,
      error: "Unauthorized",
    }));

    const summary = await flushOutboxQueue({ items, send });

    expect(summary.sent).toBe(0);
    expect(summary.dropped).toBe(0);
    expect(summary.aborted).toBe(true);
    expect(summary.remaining).toEqual(items);
    expect(summary.outcomes).toEqual([]);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it.each([400, 403, 404])(
    "a permanent %i refusal drops only that item and the flush continues",
    async (status) => {
      const items = [
        makeItem({ content: "before" }),
        makeItem({ kind: "dm", targetId: PEER_ID, targetName: "Marco", content: "refused" }),
        makeItem({ content: "after" }),
      ];
      const send = vi.fn(async (item: QueuedTransmission): Promise<FlushSendResult> => {
        if (item.content === "refused") return { ok: false, status, error: "No access" };
        return { ok: true };
      });

      const summary = await flushOutboxQueue({ items, send });

      expect(summary.sent).toBe(2);
      expect(summary.dropped).toBe(1);
      expect(summary.aborted).toBe(false);
      expect(summary.remaining).toEqual([]);
      expect(summary.outcomes.map((o) => o.result)).toEqual(["sent", "dropped", "sent"]);
      const dropped = summary.outcomes[1];
      expect(dropped.item.content).toBe("refused");
      expect(dropped.status).toBe(status);
      expect(dropped.error).toBe("No access");
    }
  );

  it.each([408, 429, 500, 503])(
    "a transient %i aborts the flush and keeps the queue from that item on",
    async (status) => {
      const items = [
        makeItem({ content: "sent-ok" }),
        makeItem({ content: "transient" }),
        makeItem({ content: "queued-behind" }),
      ];
      const send = vi.fn(async (item: QueuedTransmission): Promise<FlushSendResult> => {
        if (item.content === "transient") return { ok: false, status };
        return { ok: true };
      });

      const summary = await flushOutboxQueue({ items, send });

      expect(summary.sent).toBe(1);
      expect(summary.dropped).toBe(0);
      expect(summary.aborted).toBe(true);
      expect(summary.remaining.map((i) => i.content)).toEqual(["transient", "queued-behind"]);
      expect(send).toHaveBeenCalledTimes(2);
    }
  );

  it("reports every outcome through onOutcome in send order", async () => {
    const items = [
      makeItem({ content: "ok" }),
      makeItem({ content: "gone" }),
      makeItem({ content: "ok-again" }),
    ];
    const seen: string[] = [];
    const send = vi.fn(async (item: QueuedTransmission): Promise<FlushSendResult> => {
      if (item.content === "gone") return { ok: false, status: 404, error: "Channel not found" };
      return { ok: true };
    });

    const summary = await flushOutboxQueue({
      items,
      send,
      onOutcome: (outcome) => seen.push(`${outcome.result}:${outcome.item.content}`),
    });

    expect(seen).toEqual(["sent:ok", "dropped:gone", "sent:ok-again"]);
    expect(summary.outcomes.map((o) => `${o.result}:${o.item.content}`)).toEqual(seen);
  });

  it("an empty queue is a no-op", async () => {
    const send = vi.fn(async (): Promise<FlushSendResult> => ({ ok: true }));
    const summary = await flushOutboxQueue({ items: [], send });
    expect(send).not.toHaveBeenCalled();
    expect(summary).toEqual({ remaining: [], sent: 0, dropped: 0, aborted: false, outcomes: [] });
  });

  it("a payload the real API schema rejects is dropped as a permanent refusal", async () => {
    // The send below mirrors the client: it validates against the real Zod
    // schemas exactly as the API routes do, and answers 400 on failure.
    const send = vi.fn(async (item: QueuedTransmission): Promise<FlushSendResult> => {
      const parsed =
        item.kind === "channel"
          ? sendTerminalMessageSchema.safeParse({ channelId: item.targetId, content: item.content })
          : sendDirectMessageSchema.safeParse({ userId: item.targetId, content: item.content });
      if (!parsed.success) return { ok: false, status: 400, error: "Invalid payload" };
      return { ok: true };
    });
    const items = [
      makeItem({ content: "valid message" }),
      makeItem({ content: "   " }), // fails the content-required refine
    ];

    const summary = await flushOutboxQueue({ items, send });

    expect(summary.sent).toBe(1);
    expect(summary.dropped).toBe(1);
    expect(summary.remaining).toEqual([]);
    expect(summary.outcomes[1].result).toBe("dropped");
    expect(summary.outcomes[1].status).toBe(400);
  });
});

describe("createFlushGuard", () => {
  it("skips a run that overlaps an in-flight flush", async () => {
    const guard = createFlushGuard();
    const gate = deferred();
    let firstRan = false;
    const first = guard(async () => {
      firstRan = true;
      await gate.promise;
    });

    let secondRan = false;
    const second = await guard(async () => {
      secondRan = true;
    });

    expect(second).toBeUndefined();
    expect(secondRan).toBe(false);
    expect(firstRan).toBe(true);
    gate.resolve();
    await first;
  });

  it("allows the next run once the previous one finished", async () => {
    const guard = createFlushGuard();
    expect(await guard(async () => "first")).toBe("first");
    expect(await guard(async () => "second")).toBe("second");
  });

  it("releases the lock even when the run throws", async () => {
    const guard = createFlushGuard();
    await expect(
      guard(async () => {
        throw new Error("boom");
      })
    ).rejects.toThrow("boom");
    expect(await guard(async () => "recovered")).toBe("recovered");
  });
});

describe("store-and-forward simulation", () => {
  afterEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("three offline transmissions flush in order with API-valid payloads", async () => {
    const onLine = vi.spyOn(window.navigator, "onLine", "get");
    onLine.mockReturnValue(false);

    // Off the grid: the member composes across a channel and a DM.
    enqueueTransmission(USER, {
      kind: "channel",
      targetId: CHANNEL_ID,
      targetName: "general",
      content: "anyone got a ladder I can borrow?",
    });
    enqueueTransmission(USER, {
      kind: "dm",
      targetId: PEER_ID,
      targetName: "Marco",
      content: "I can drop one off Saturday morning",
    });
    enqueueTransmission(USER, {
      kind: "channel",
      targetId: CHANNEL2_ID,
      targetName: "trades",
      content: "offering $20 for an hour of fence help in Woy Woy",
    });
    expect(loadOutbox(USER)).toHaveLength(3);

    // The link returns. The send below mirrors the real API routes: it builds
    // the exact body the client posts and validates it against the real Zod
    // schemas the routes enforce.
    onLine.mockReturnValue(true);
    const sent: { url: string; body: unknown }[] = [];
    const send = vi.fn(async (item: QueuedTransmission): Promise<FlushSendResult> => {
      const body =
        item.kind === "channel"
          ? { channelId: item.targetId, content: item.content }
          : { userId: item.targetId, content: item.content };
      const parsed =
        item.kind === "channel"
          ? sendTerminalMessageSchema.safeParse(body)
          : sendDirectMessageSchema.safeParse(body);
      if (!parsed.success) return { ok: false, status: 400, error: "Invalid payload" };
      sent.push({
        url: item.kind === "channel" ? "/api/v1/terminal/messages" : "/api/v1/terminal/dm/messages",
        body: parsed.data,
      });
      return { ok: true };
    });

    // The mount-flush path: a queue restored while online flushes without
    // waiting for an "online" event.
    const restored = loadOutbox(USER);
    const summary = await flushOutboxQueue({ items: restored, send });
    saveOutbox(USER, summary.remaining);

    expect(summary.sent).toBe(3);
    expect(summary.aborted).toBe(false);
    expect(summary.remaining).toEqual([]);
    expect(loadOutbox(USER)).toEqual([]);

    expect(sent.map((s) => s.url)).toEqual([
      "/api/v1/terminal/messages",
      "/api/v1/terminal/dm/messages",
      "/api/v1/terminal/messages",
    ]);
    expect(sent.map((s) => s.body)).toEqual([
      { channelId: CHANNEL_ID, content: "anyone got a ladder I can borrow?" },
      { userId: PEER_ID, content: "I can drop one off Saturday morning" },
      { channelId: CHANNEL2_ID, content: "offering $20 for an hour of fence help in Woy Woy" },
    ]);
  });

  it("a queue restored on mount flushes without an online event", async () => {
    // Previous session ended with two transmissions still queued.
    enqueueTransmission(USER, {
      kind: "channel",
      targetId: CHANNEL_ID,
      targetName: "general",
      content: "stale one",
    });
    enqueueTransmission(USER, {
      kind: "dm",
      targetId: PEER_ID,
      targetName: "Marco",
      content: "stale two",
    });

    // Fresh mount: restore from storage and flush immediately.
    const restored = loadOutbox(USER);
    expect(restored).toHaveLength(2);
    const send = vi.fn(async (): Promise<FlushSendResult> => ({ ok: true }));
    const summary = await flushOutboxQueue({ items: restored, send });
    saveOutbox(USER, summary.remaining);

    expect(send).toHaveBeenCalledTimes(2);
    expect(summary.sent).toBe(2);
    expect(loadOutbox(USER)).toEqual([]);
  });

  it("flushing one member's queue never touches another member's", async () => {
    enqueueTransmission("user-a", {
      kind: "channel",
      targetId: CHANNEL_ID,
      targetName: "general",
      content: "a's message",
    });
    enqueueTransmission("user-b", {
      kind: "channel",
      targetId: CHANNEL_ID,
      targetName: "general",
      content: "b's message",
    });

    const send = vi.fn(async (): Promise<FlushSendResult> => ({ ok: true }));
    const summary = await flushOutboxQueue({ items: loadOutbox("user-a"), send });
    saveOutbox("user-a", summary.remaining);

    expect(summary.sent).toBe(1);
    expect(loadOutbox("user-a")).toEqual([]);
    expect(loadOutbox("user-b")).toHaveLength(1);
    expect(loadOutbox("user-b")[0].content).toBe("b's message");
  });

  it("a transient failure mid-story preserves order for the retry", async () => {
    enqueueTransmission(USER, {
      kind: "channel",
      targetId: CHANNEL_ID,
      targetName: "general",
      content: "first",
    });
    enqueueTransmission(USER, {
      kind: "dm",
      targetId: PEER_ID,
      targetName: "Marco",
      content: "second",
    });
    enqueueTransmission(USER, {
      kind: "channel",
      targetId: CHANNEL2_ID,
      targetName: "trades",
      content: "third",
    });

    // First flush: the DM hits a 429 rate limit — channel send lands, rest stay.
    const firstAttempt = vi.fn(async (item: QueuedTransmission): Promise<FlushSendResult> => {
      if (item.kind === "dm") return { ok: false, status: 429, error: "Rate limit exceeded" };
      return { ok: true };
    });
    const first = await flushOutboxQueue({ items: loadOutbox(USER), send: firstAttempt });
    saveOutbox(USER, first.remaining);

    expect(first.sent).toBe(1);
    expect(first.aborted).toBe(true);
    expect(loadOutbox(USER).map((i) => i.content)).toEqual(["second", "third"]);

    // Retry once the rate limit window passes: order and content intact.
    const secondAttempt = vi.fn(async (_item: QueuedTransmission): Promise<FlushSendResult> => ({
      ok: true,
    }));
    const second = await flushOutboxQueue({ items: loadOutbox(USER), send: secondAttempt });
    saveOutbox(USER, second.remaining);

    expect(second.sent).toBe(2);
    expect(secondAttempt.mock.calls.map((c) => c[0]?.content)).toEqual(["second", "third"]);
    expect(loadOutbox(USER)).toEqual([]);
  });
});
