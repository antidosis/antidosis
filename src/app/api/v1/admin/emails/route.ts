import { type NextRequest, NextResponse } from "next/server";

import type { Prisma } from "@prisma/client";

import { requireAdmin } from "@/lib/admin";
import { withApiHandler } from "@/lib/api-handler";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const STATUSES = new Set(["sent", "failed", "skipped"]);
const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;

/**
 * Admin email log over EmailLog: paginated, filterable by template/status,
 * with a today-stats strip for deliverability at a glance.
 */
export const GET = withApiHandler(async (req: NextRequest) => {
  const auth = await requireAdmin();
  if (!auth.authorized) return auth.response;

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status")?.trim() || "";
  const template = searchParams.get("template")?.trim() || "";
  const page = Math.max(1, parseInt(searchParams.get("page") || "1") || 1);
  const pageSize = Math.min(
    Math.max(
      1,
      parseInt(searchParams.get("pageSize") || String(DEFAULT_PAGE_SIZE)) || DEFAULT_PAGE_SIZE
    ),
    MAX_PAGE_SIZE
  );

  const where: Prisma.EmailLogWhereInput = {};
  if (STATUSES.has(status)) where.status = status;
  if (template) where.template = template;

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const [total, emails, sentToday, failedToday, skippedToday, templateRows] = await Promise.all([
    prisma.emailLog.count({ where }),
    prisma.emailLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        to: true,
        subject: true,
        template: true,
        status: true,
        error: true,
        resendId: true,
        createdAt: true,
      },
    }),
    prisma.emailLog.count({ where: { status: "sent", createdAt: { gte: startOfToday } } }),
    prisma.emailLog.count({ where: { status: "failed", createdAt: { gte: startOfToday } } }),
    prisma.emailLog.count({ where: { status: "skipped", createdAt: { gte: startOfToday } } }),
    prisma.emailLog.findMany({
      distinct: ["template"],
      select: { template: true },
      orderBy: { template: "asc" },
    }),
  ]);

  return NextResponse.json({
    emails,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    stats: { sentToday, failedToday, skippedToday },
    templates: templateRows.map((row) => row.template),
  });
});
