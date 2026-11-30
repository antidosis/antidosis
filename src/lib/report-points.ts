import { prisma } from "@/lib/prisma";

/**
 * Reporter trust points (Profile.reportScore). Admins resolve reports as
 * upheld (the report helped keep the platform safe) or dismissed (frivolous
 * or abusive). Upheld reports earn points, dismissed ones lose them; the
 * score is clamped so a single burst can never push a reporter to an
 * extreme. Private — never rendered on public profiles.
 */
export const REPORT_SCORE_FLOOR = -10;
export const REPORT_SCORE_CAP = 50;
export const REPORT_UPHELD_DELTA = 2;
export const REPORT_DISMISSED_DELTA = -2;

export type ReportScoreOutcome = "upheld" | "dismissed";

export function clampReportScore(score: number): number {
  return Math.min(REPORT_SCORE_CAP, Math.max(REPORT_SCORE_FLOOR, score));
}

export function reportScoreDelta(outcome: ReportScoreOutcome): number {
  return outcome === "upheld" ? REPORT_UPHELD_DELTA : REPORT_DISMISSED_DELTA;
}

/** The score after applying an outcome, with floor/cap enforced. */
export function scoreAfterOutcome(score: number, outcome: ReportScoreOutcome): number {
  return clampReportScore(score + reportScoreDelta(outcome));
}

/**
 * Persist the reporter's adjusted trust score for a resolved report.
 * Callers must guarantee once-only application — only invoke when a report
 * transitions out of "open", never on a re-resolution.
 */
export async function applyReportOutcome(
  reporterId: string,
  outcome: ReportScoreOutcome
): Promise<{ previous: number; next: number; delta: number }> {
  const profile = await prisma.profile.findUnique({
    where: { id: reporterId },
    select: { reportScore: true },
  });
  const previous = profile?.reportScore ?? 0;
  const next = scoreAfterOutcome(previous, outcome);
  await prisma.profile.update({
    where: { id: reporterId },
    data: { reportScore: next },
  });
  return { previous, next, delta: next - previous };
}
