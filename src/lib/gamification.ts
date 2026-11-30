import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";

/**
 * Server-side gamification mirror. XP previously lived in the Relay's
 * localStorage session; it now persists on Profile.xp with an XpEvent audit
 * row per award. The unique (profileId, action, refId) constraint is the
 * idempotency anchor — re-marks, retries, and duplicate submissions cannot
 * double-pay.
 */
export const XP_TABLE = {
  post_need: 50,
  complete_deal: 50,
  leave_review: 10,
} as const;

export type XpAction = keyof typeof XP_TABLE;

function isUniqueViolation(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: string }).code === "P2002";
}

/**
 * Award XP for an action. Idempotent per (profileId, action, refId): a repeat
 * award is a silent no-op. Never throws into the request path — unexpected
 * failures are logged and reported as not awarded.
 */
export async function awardXp(
  profileId: string,
  action: XpAction,
  refId: string
): Promise<{ awarded: boolean; xp: number }> {
  const amount = XP_TABLE[action];
  try {
    await prisma.xpEvent.create({
      data: { profileId, action, refId, amount },
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      const profile = await prisma.profile.findUnique({
        where: { id: profileId },
        select: { xp: true },
      });
      return { awarded: false, xp: profile?.xp ?? 0 };
    }
    logger.error(
      `awardXp failed to record ${action} for profile ${profileId}`,
      err instanceof Error ? err : undefined
    );
    return { awarded: false, xp: 0 };
  }

  try {
    const profile = await prisma.profile.update({
      where: { id: profileId },
      data: { xp: { increment: amount } },
      select: { xp: true },
    });
    return { awarded: true, xp: profile.xp };
  } catch (err) {
    logger.error(
      `awardXp recorded ${action} for profile ${profileId} but failed to increment xp`,
      err instanceof Error ? err : undefined
    );
    return { awarded: false, xp: 0 };
  }
}

export interface BadgeStats {
  needsPosted: number;
  dealsCompleted: number;
  reviewsReceived: number;
  ratingAvg: number | null;
  isVerified: boolean;
  /** Login streak is a Relay-local concept; omit server-side. */
  streakDays?: number;
}

/**
 * Compute earned badges from live stats. Mirrors the Relay's checkBadges
 * rules exactly (same thresholds, same emoji strings) so the server mirror
 * and any local session agree.
 */
export function computeBadges(stats: BadgeStats): string[] {
  const badges: string[] = [];

  if (stats.needsPosted >= 1) badges.push("🌱 Seedling");
  if (stats.dealsCompleted >= 5) badges.push("🤝 Dealmaker");
  if (stats.dealsCompleted >= 20) badges.push("🏆 Centurion");
  if (stats.reviewsReceived >= 5) badges.push("⭐ Critic");
  if (stats.ratingAvg && stats.ratingAvg >= 9 && stats.dealsCompleted >= 5) {
    badges.push("🏅 Trusted");
  }
  if (stats.isVerified) badges.push("🛡️ Verified");
  const streak = stats.streakDays ?? 0;
  if (streak >= 7) badges.push("🔥 Streak Starter");
  if (streak >= 30) badges.push("⚡ Streak Master");

  return badges;
}
