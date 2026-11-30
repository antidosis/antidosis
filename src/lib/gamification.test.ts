import { describe, it, expect, vi, beforeEach } from "vitest";

import { awardXp, computeBadges, XP_TABLE } from "./gamification";

// ─── Prisma mocks ───
const mockXpEventCreate = vi.fn();
const mockProfileUpdate = vi.fn();
const mockProfileFindUnique = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    xpEvent: {
      create: (...args: unknown[]) => mockXpEventCreate(...args),
    },
    profile: {
      update: (...args: unknown[]) => mockProfileUpdate(...args),
      findUnique: (...args: unknown[]) => mockProfileFindUnique(...args),
    },
  },
}));

vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}));

describe("XP_TABLE", () => {
  it("matches the decided server amounts", () => {
    expect(XP_TABLE).toEqual({ post_need: 50, complete_deal: 50, leave_review: 10 });
  });
});

describe("awardXp", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockXpEventCreate.mockResolvedValue({ id: "evt-1" });
    mockProfileUpdate.mockResolvedValue({ xp: 50 });
  });

  it("creates an XpEvent and increments Profile.xp by the table amount", async () => {
    const result = await awardXp("profile-1", "post_need", "need-1");

    expect(result).toEqual({ awarded: true, xp: 50 });
    expect(mockXpEventCreate).toHaveBeenCalledWith({
      data: { profileId: "profile-1", action: "post_need", refId: "need-1", amount: 50 },
    });
    expect(mockProfileUpdate).toHaveBeenCalledWith({
      where: { id: "profile-1" },
      data: { xp: { increment: 50 } },
      select: { xp: true },
    });
  });

  it("uses the correct amount per action", async () => {
    await awardXp("profile-1", "complete_deal", "contract-1");
    expect(mockXpEventCreate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ amount: 50 }) })
    );
    expect(mockProfileUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ data: { xp: { increment: 50 } } })
    );

    vi.clearAllMocks();
    mockXpEventCreate.mockResolvedValue({ id: "evt-2" });
    mockProfileUpdate.mockResolvedValue({ xp: 60 });
    await awardXp("profile-1", "leave_review", "review-1");
    expect(mockXpEventCreate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ amount: 10 }) })
    );
    expect(mockProfileUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ data: { xp: { increment: 10 } } })
    );
  });

  it("is idempotent: a P2002 unique violation no-ops and returns current xp", async () => {
    mockXpEventCreate.mockRejectedValue({ code: "P2002" });
    mockProfileFindUnique.mockResolvedValue({ xp: 50 });

    const result = await awardXp("profile-1", "post_need", "need-1");

    expect(result).toEqual({ awarded: false, xp: 50 });
    expect(mockProfileUpdate).not.toHaveBeenCalled();
  });

  it("a second award with the same refId does not double-pay", async () => {
    // First call succeeds
    const first = await awardXp("profile-1", "complete_deal", "contract-1");
    expect(first.awarded).toBe(true);

    // Retry hits the unique constraint
    mockXpEventCreate.mockRejectedValue({ code: "P2002" });
    mockProfileFindUnique.mockResolvedValue({ xp: 50 });
    const second = await awardXp("profile-1", "complete_deal", "contract-1");

    expect(second).toEqual({ awarded: false, xp: 50 });
    expect(mockProfileUpdate).toHaveBeenCalledTimes(1);
  });

  it("never throws: unexpected create errors are logged and reported as not awarded", async () => {
    mockXpEventCreate.mockRejectedValue(new Error("connection lost"));

    const result = await awardXp("profile-1", "post_need", "need-1");

    expect(result).toEqual({ awarded: false, xp: 0 });
    expect(mockProfileUpdate).not.toHaveBeenCalled();
  });

  it("never throws: increment errors after a recorded event are swallowed", async () => {
    mockProfileUpdate.mockRejectedValue(new Error("db gone"));

    const result = await awardXp("profile-1", "post_need", "need-1");

    expect(result).toEqual({ awarded: false, xp: 0 });
  });
});

describe("computeBadges", () => {
  function makeStats(overrides: Partial<Parameters<typeof computeBadges>[0]> = {}) {
    return {
      needsPosted: 0,
      dealsCompleted: 0,
      reviewsReceived: 0,
      ratingAvg: null,
      isVerified: false,
      ...overrides,
    };
  }

  it("returns no badges for a fresh profile", () => {
    expect(computeBadges(makeStats())).toEqual([]);
  });

  it("awards 🌱 Seedling for the first need posted", () => {
    expect(computeBadges(makeStats({ needsPosted: 1 }))).toContain("🌱 Seedling");
    expect(computeBadges(makeStats({ needsPosted: 0 }))).not.toContain("🌱 Seedling");
  });

  it("awards 🤝 Dealmaker at 5 deals", () => {
    expect(computeBadges(makeStats({ dealsCompleted: 5 }))).toContain("🤝 Dealmaker");
    expect(computeBadges(makeStats({ dealsCompleted: 4 }))).not.toContain("🤝 Dealmaker");
  });

  it("awards 🏆 Centurion at 20 deals", () => {
    expect(computeBadges(makeStats({ dealsCompleted: 20 }))).toContain("🏆 Centurion");
    expect(computeBadges(makeStats({ dealsCompleted: 19 }))).not.toContain("🏆 Centurion");
  });

  it("awards ⭐ Critic at 5 reviews received", () => {
    expect(computeBadges(makeStats({ reviewsReceived: 5 }))).toContain("⭐ Critic");
    expect(computeBadges(makeStats({ reviewsReceived: 4 }))).not.toContain("⭐ Critic");
  });

  it("awards 🏅 Trusted at rating ≥ 9 with ≥ 5 deals", () => {
    expect(computeBadges(makeStats({ dealsCompleted: 5, ratingAvg: 9.5 }))).toContain("🏅 Trusted");
    expect(computeBadges(makeStats({ dealsCompleted: 5, ratingAvg: 8 }))).not.toContain(
      "🏅 Trusted"
    );
    expect(computeBadges(makeStats({ dealsCompleted: 4, ratingAvg: 9.5 }))).not.toContain(
      "🏅 Trusted"
    );
  });

  it("awards 🛡️ Verified for verified profiles", () => {
    expect(computeBadges(makeStats({ isVerified: true }))).toContain("🛡️ Verified");
    expect(computeBadges(makeStats({ isVerified: false }))).not.toContain("🛡️ Verified");
  });

  it("awards 🔥 Streak Starter at a 7-day streak and ⚡ Streak Master at 30", () => {
    expect(computeBadges(makeStats({ streakDays: 7 }))).toContain("🔥 Streak Starter");
    expect(computeBadges(makeStats({ streakDays: 6 }))).not.toContain("🔥 Streak Starter");
    expect(computeBadges(makeStats({ streakDays: 30 }))).toContain("⚡ Streak Master");
    expect(computeBadges(makeStats({ streakDays: 29 }))).not.toContain("⚡ Streak Master");
  });

  it("omits streak badges when streakDays is not provided (server-side)", () => {
    const badges = computeBadges(makeStats({ needsPosted: 1 }));
    expect(badges).not.toContain("🔥 Streak Starter");
    expect(badges).not.toContain("⚡ Streak Master");
  });

  it("stacks multiple badges from combined stats", () => {
    const badges = computeBadges(
      makeStats({
        needsPosted: 3,
        dealsCompleted: 20,
        reviewsReceived: 6,
        ratingAvg: 9.2,
        isVerified: true,
      })
    );
    expect(badges).toEqual([
      "🌱 Seedling",
      "🤝 Dealmaker",
      "🏆 Centurion",
      "⭐ Critic",
      "🏅 Trusted",
      "🛡️ Verified",
    ]);
  });
});
