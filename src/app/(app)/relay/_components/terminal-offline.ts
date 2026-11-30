/**
 * Relay outbox — store-and-forward for when the internet drops.
 *
 * Mirrors how a mesh node behaves: transmissions made while off the grid are
 * queued locally and sent when a link returns. The queue is per-member,
 * persisted in localStorage so a closed tab doesn't lose traffic, and flushed
 * in order on reconnect.
 *
 * Attachments are not queued (files need a live upload) — the composer blocks
 * them while offline with a clear message instead.
 */

export interface QueuedTransmission {
  id: string;
  kind: "channel" | "dm";
  /** Channel id, or the DM peer's user id. */
  targetId: string;
  /** Channel name / peer name — for display while queued. */
  targetName: string;
  content: string;
  queuedAt: number;
}

const KEY_PREFIX = "antidosis-relay-outbox:";
const MAX_QUEUED = 50;

function key(userId: string): string {
  return KEY_PREFIX + userId;
}

export function loadOutbox(userId: string): QueuedTransmission[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(key(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is QueuedTransmission =>
        item &&
        typeof item.id === "string" &&
        (item.kind === "channel" || item.kind === "dm") &&
        typeof item.targetId === "string" &&
        typeof item.content === "string" &&
        typeof item.queuedAt === "number"
    );
  } catch {
    return [];
  }
}

export function saveOutbox(userId: string, queue: QueuedTransmission[]): void {
  if (typeof window === "undefined") return;
  try {
    if (queue.length === 0) {
      window.localStorage.removeItem(key(userId));
    } else {
      window.localStorage.setItem(key(userId), JSON.stringify(queue.slice(-MAX_QUEUED)));
    }
  } catch {
    // Storage full/blocked — the in-memory copy still flushes this session.
  }
}

export function enqueueTransmission(
  userId: string,
  item: Omit<QueuedTransmission, "id" | "queuedAt">
): QueuedTransmission[] {
  const queue = loadOutbox(userId);
  queue.push({
    ...item,
    id:
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `q-${Date.now()}-${queue.length}`,
    queuedAt: Date.now(),
  });
  const trimmed = queue.slice(-MAX_QUEUED);
  saveOutbox(userId, trimmed);
  return trimmed;
}

export function removeTransmission(userId: string, id: string): QueuedTransmission[] {
  const queue = loadOutbox(userId).filter((item) => item.id !== id);
  saveOutbox(userId, queue);
  return queue;
}

// ─── Flush engine ────────────────────────────────────────────

export type FlushSendResult = { ok: true } | { ok: false; status: number; error?: string };

export interface FlushOutcome {
  item: QueuedTransmission;
  result: "sent" | "dropped";
  /** HTTP status behind a permanent refusal. */
  status?: number;
  /** Server-provided error message behind a permanent refusal. */
  error?: string;
}

export interface FlushSummary {
  /** Transmissions still waiting after the flush (unattempted after an abort). */
  remaining: QueuedTransmission[];
  sent: number;
  dropped: number;
  /** True when the flush stopped early on a transient failure. */
  aborted: boolean;
  /** Per-item outcomes in send order. */
  outcomes: FlushOutcome[];
}

// Permanent refusals (bad payload, no access, target gone) are dropped rather
// than retried forever; everything else non-OK (401/408/429/5xx) is transient.
const PERMANENT_REFUSAL_STATUSES = new Set([400, 403, 404]);

/**
 * Send every queued transmission in order through the injected `send`. Pure
 * with respect to storage — the caller persists `remaining`. Stops at the
 * first transient failure (network throw or non-permanent status) and keeps
 * that item plus everything after it in `remaining` for the next flush.
 */
export async function flushOutboxQueue({
  items,
  send,
  onOutcome,
}: {
  items: QueuedTransmission[];
  send: (item: QueuedTransmission) => Promise<FlushSendResult>;
  onOutcome?: (outcome: FlushOutcome) => void;
}): Promise<FlushSummary> {
  const outcomes: FlushOutcome[] = [];
  let sent = 0;
  let dropped = 0;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    let result: FlushSendResult;
    try {
      result = await send(item);
    } catch {
      // Still no link — keep the rest of the queue for the next reconnect.
      return { remaining: items.slice(i), sent, dropped, aborted: true, outcomes };
    }
    if (result.ok) {
      sent += 1;
      const outcome: FlushOutcome = { item, result: "sent" };
      outcomes.push(outcome);
      onOutcome?.(outcome);
      continue;
    }
    if (PERMANENT_REFUSAL_STATUSES.has(result.status)) {
      // Permanent refusal (channel gone, no access) — drop it rather than retry forever.
      dropped += 1;
      const outcome: FlushOutcome = {
        item,
        result: "dropped",
        status: result.status,
        error: result.error,
      };
      outcomes.push(outcome);
      onOutcome?.(outcome);
      continue;
    }
    // Transient (401/408/429/5xx) — keep the rest of the queue for the next flush.
    return { remaining: items.slice(i), sent, dropped, aborted: true, outcomes };
  }
  return { remaining: [], sent, dropped, aborted: false, outcomes };
}

/**
 * Serialise flush runs: overlapping triggers (mount flush + online event in
 * the same tick) must not double-send. A call made while a run is in flight
 * resolves immediately without running; the lock always releases, even when
 * the run throws.
 */
export function createFlushGuard(): <T>(run: () => Promise<T>) => Promise<T | undefined> {
  let inProgress = false;
  return async <T>(run: () => Promise<T>): Promise<T | undefined> => {
    if (inProgress) return undefined;
    inProgress = true;
    try {
      return await run();
    } finally {
      inProgress = false;
    }
  };
}
