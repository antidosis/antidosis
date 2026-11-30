"use client";

import { useState } from "react";

import { CheckCircle2, ChevronLeft, ChevronRight, Loader2, Mail, XCircle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useApi } from "@/lib/swr-config";
import { cn } from "@/lib/utils";

type EmailLogItem = {
  id: string;
  to: string;
  subject: string;
  template: string;
  status: string;
  error: string | null;
  resendId: string | null;
  createdAt: string;
};

type EmailLogResponse = {
  emails: EmailLogItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  stats: { sentToday: number; failedToday: number; skippedToday: number };
  templates: string[];
};

const STATUS_FILTERS = ["all", "sent", "failed", "skipped"] as const;

function StatusBadge({ status }: { status: string }) {
  if (status === "sent") return <Badge variant="success">sent</Badge>;
  if (status === "failed") return <Badge variant="destructive">failed</Badge>;
  return <Badge variant="outline">skipped</Badge>;
}

function formatWhen(value: string): string {
  return new Date(value).toLocaleString("en-AU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Transactional email log over EmailLog: deliverability at a glance. */
export function EmailsSection() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<(typeof STATUS_FILTERS)[number]>("all");
  const [template, setTemplate] = useState("");

  const params = new URLSearchParams({ page: String(page), pageSize: "25" });
  if (status !== "all") params.set("status", status);
  if (template) params.set("template", template);

  const { data, isLoading } = useApi<EmailLogResponse>(`/api/v1/admin/emails?${params}`, {
    revalidateOnFocus: false,
  });

  return (
    <section>
      <p className="text-xs text-ash mb-2">$ ls ~/email_log/ ({data?.total ?? "…"})</p>
      <h2 className="text-lg heading-display text-gold mb-4">email delivery log</h2>

      {/* Today stats */}
      <div className="mb-6 grid grid-cols-3 gap-2 md:gap-3">
        <div className="vessel rounded-lg p-3 sm:p-4">
          <div className="flex items-center gap-2 mb-1">
            <CheckCircle2 className="h-4 w-4 text-ok" />
            <span className="text-[10px] sm:text-xs text-ash uppercase tracking-wide">
              sent today
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-bold text-gold">{data?.stats.sentToday ?? "—"}</p>
        </div>
        <div className="vessel rounded-lg p-3 sm:p-4">
          <div className="flex items-center gap-2 mb-1">
            <XCircle className="h-4 w-4 text-bad" />
            <span className="text-[10px] sm:text-xs text-ash uppercase tracking-wide">
              failed today
            </span>
          </div>
          <p
            className={cn(
              "text-xl sm:text-2xl font-bold",
              (data?.stats.failedToday ?? 0) > 0 ? "text-bad" : "text-gold"
            )}
          >
            {data?.stats.failedToday ?? "—"}
          </p>
        </div>
        <div className="vessel rounded-lg p-3 sm:p-4">
          <div className="flex items-center gap-2 mb-1">
            <Mail className="h-4 w-4 text-ash" />
            <span className="text-[10px] sm:text-xs text-ash uppercase tracking-wide">
              skipped today
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-bold text-gold">
            {data?.stats.skippedToday ?? "—"}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex gap-1" role="tablist" aria-label="Status filter">
          {STATUS_FILTERS.map((option) => (
            <button
              key={option}
              type="button"
              role="tab"
              aria-selected={status === option}
              onClick={() => {
                setStatus(option);
                setPage(1);
              }}
              className={cn(
                "min-h-11 rounded-md px-3 py-1.5 text-xs sm:min-h-0",
                status === option
                  ? "bg-sun/10 text-sun"
                  : "text-ash hover:bg-surface hover:text-parchment"
              )}
            >
              {option}
            </button>
          ))}
        </div>
        <select
          value={template}
          onChange={(event) => {
            setTemplate(event.target.value);
            setPage(1);
          }}
          aria-label="Template filter"
          className="min-h-11 rounded-md border border-line bg-raise px-2.5 py-1.5 text-xs text-gold outline-none focus:border-sun sm:min-h-0"
        >
          <option value="">all templates</option>
          {(data?.templates ?? []).map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>

      {isLoading && !data ? (
        <div className="py-8 text-center text-sm text-ash">
          <Loader2 className="h-5 w-5 animate-spin mx-auto mb-3" />
          loading email log...
        </div>
      ) : !data || data.emails.length === 0 ? (
        <EmptyState
          icon={<Mail className="h-8 w-8 text-ash" />}
          title="no emails"
          description="nothing logged for this filter"
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ash">
                  <th className="py-2 pr-4">when</th>
                  <th className="py-2 pr-4">to</th>
                  <th className="py-2 pr-4">subject</th>
                  <th className="py-2 pr-4">template</th>
                  <th className="py-2 text-right">status</th>
                </tr>
              </thead>
              <tbody>
                {data.emails.map((email) => (
                  <tr key={email.id} className="border-b border-line/50 align-top">
                    <td className="whitespace-nowrap py-2.5 pr-4 text-xs text-ash">
                      {formatWhen(email.createdAt)}
                    </td>
                    <td className="max-w-[180px] truncate py-2.5 pr-4 text-parchment">
                      {email.to}
                    </td>
                    <td className="max-w-[240px] py-2.5 pr-4">
                      <p className="truncate text-gold">{email.subject}</p>
                      {email.error && (
                        <p className="mt-0.5 truncate text-xs text-bad" title={email.error}>
                          {email.error}
                        </p>
                      )}
                    </td>
                    <td className="py-2.5 pr-4">
                      <span className="font-mono text-xs text-ash">{email.template}</span>
                    </td>
                    <td className="py-2.5 text-right">
                      <StatusBadge status={email.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <ul className="space-y-3 md:hidden">
            {data.emails.map((email) => (
              <li key={email.id} className="vessel rounded-lg p-4">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-ash">{email.template}</span>
                  <StatusBadge status={email.status} />
                </div>
                <p className="text-sm font-medium text-gold break-words">{email.subject}</p>
                <p className="mt-0.5 text-xs text-parchment break-all">{email.to}</p>
                {email.error && <p className="mt-1 text-xs text-bad break-words">{email.error}</p>}
                <p className="mt-1.5 text-[11px] text-ash/70">{formatWhen(email.createdAt)}</p>
              </li>
            ))}
          </ul>

          {/* Pagination */}
          <div className="mt-4 flex items-center justify-between gap-2">
            <Button
              size="sm"
              variant="ghost"
              disabled={page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              className="min-h-11 sm:min-h-0"
            >
              <ChevronLeft className="h-4 w-4 mr-1" /> prev
            </Button>
            <span className="text-xs text-ash">
              page {data.page} of {data.totalPages}
            </span>
            <Button
              size="sm"
              variant="ghost"
              disabled={page >= data.totalPages}
              onClick={() => setPage((current) => current + 1)}
              className="min-h-11 sm:min-h-0"
            >
              next <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
