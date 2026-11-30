import { auditLog } from "@/lib/audit";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";

/**
 * IP blocking for trust-and-safety enforcement.
 *
 * Enforcement lives in `src/proxy.ts` (the Next.js middleware entry). The
 * proxy runs on the Node.js runtime — it already reaches Prisma through
 * `@/lib/audit` — so the block check queries the database directly rather
 * than round-tripping through an internal route.
 *
 * The active-block set is cached in memory briefly so a burst of requests
 * from one address doesn't hammer the database. The cache is per-instance:
 * a newly created block propagates to other instances within CACHE_TTL_MS.
 */

const CACHE_TTL_MS = 30_000;

interface BlockCache {
  ips: Set<string>;
  loadedAt: number;
}

let cache: BlockCache | null = null;

/** Drop the cached block list (called after any mutation, and by tests). */
export function clearIpBlockCache(): void {
  cache = null;
}

/**
 * Whether an IP is currently blocked. Expired blocks are ignored.
 *
 * Fails OPEN: if the database check errors we allow the request and log
 * loudly — a DB hiccup must never lock the whole site out.
 */
export async function isIpBlocked(ip: string): Promise<boolean> {
  if (!ip || ip === "unknown") return false;

  const now = Date.now();
  if (!cache || now - cache.loadedAt > CACHE_TTL_MS) {
    try {
      const rows = await prisma.ipBlock.findMany({
        where: { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date(now) } }] },
        select: { ip: true },
      });
      cache = { ips: new Set(rows.map((row) => row.ip)), loadedAt: now };
    } catch (error) {
      logger.error(
        "IP block check failed — failing open (request allowed)",
        error instanceof Error ? error : new Error(String(error)),
        { ip }
      );
      return false;
    }
  }

  return cache.ips.has(ip);
}

export interface BlockIpInput {
  ip: string;
  reason?: string | null;
  accountId?: string | null;
  blockedBy?: string | null;
  /** null/undefined = lifetime block */
  expiresAt?: Date | null;
}

/** Create (or replace) a block for an IP. Admin-gated by the caller. */
export async function blockIp(input: BlockIpInput) {
  const block = await prisma.ipBlock.upsert({
    where: { ip: input.ip },
    create: {
      ip: input.ip,
      reason: input.reason ?? null,
      accountId: input.accountId ?? null,
      blockedBy: input.blockedBy ?? null,
      expiresAt: input.expiresAt ?? null,
    },
    update: {
      reason: input.reason ?? null,
      accountId: input.accountId ?? null,
      blockedBy: input.blockedBy ?? null,
      expiresAt: input.expiresAt ?? null,
    },
  });

  clearIpBlockCache();

  await auditLog({
    event: "IP_BLOCKED",
    userId: input.blockedBy ?? null,
    ip: input.ip,
    severity: "warning",
    metadata: {
      reason: input.reason ?? undefined,
      accountId: input.accountId ?? undefined,
      expiresAt: input.expiresAt?.toISOString() ?? "lifetime",
    },
  });

  return block;
}

/** Remove a block by IP. Returns true when a block existed. */
export async function unblockIp(ip: string, unblockedBy?: string | null): Promise<boolean> {
  const existing = await prisma.ipBlock.findUnique({ where: { ip } });
  if (!existing) return false;

  await prisma.ipBlock.delete({ where: { ip } });
  clearIpBlockCache();

  await auditLog({
    event: "IP_UNBLOCKED",
    userId: unblockedBy ?? null,
    ip,
    metadata: { previousReason: existing.reason ?? undefined },
  });

  return true;
}
