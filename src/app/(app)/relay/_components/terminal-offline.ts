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
