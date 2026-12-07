import { z } from "zod";

import { uuidSchema } from "./common";

export const reportTargetTypes = ["need", "profile", "message"] as const;
export const reportReasons = [
  "scam",
  "phishing",
  "malicious_listing",
  "prohibited_item",
  "adult_content",
  "safety",
  "harassment",
  "abuse",
  "illegal",
  "spam",
  "other",
] as const;

export const createReportSchema = z.object({
  targetType: z.enum(reportTargetTypes),
  targetId: uuidSchema,
  reason: z.enum(reportReasons),
  details: z.string().max(2000).optional(),
});

export const reportOutcomes = ["upheld", "dismissed"] as const;

export const updateReportSchema = z
  .object({
    outcome: z.enum(reportOutcomes).optional(),
    // Legacy alias kept for older admin clients — mapped onto outcome.
    status: z.enum(["resolved", "dismissed"]).optional(),
    note: z.string().max(2000).optional(),
  })
  .refine((data) => data.outcome || data.status, {
    message: "An outcome is required",
    path: ["outcome"],
  });

export type CreateReportInput = z.infer<typeof createReportSchema>;
export type UpdateReportInput = z.infer<typeof updateReportSchema>;
export type ReportOutcome = (typeof reportOutcomes)[number];
