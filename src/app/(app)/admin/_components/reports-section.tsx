"use client";

import { useEffect, useState } from "react";

import { CheckCircle2, Flag, Loader2, XCircle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";

type ReportItem = {
  id: string;
  targetType: string;
  targetId: string;
  reason: string;
  details: string | null;
  status: string;
  createdAt: string;
  reporter: {
    id: string;
    fullName: string | null;
    email: string;
    memberCode: string | null;
    reportScore: number;
    goodReports: number;
    badReports: number;
  };
};

type PendingAction = { id: string; outcome: "upheld" | "dismissed" } | null;

const REASON_VARIANT: Record<string, string> = {
  safety: "text-bad",
  illegal: "text-bad",
  phishing: "text-bad",
  prohibited_item: "text-bad",
  scam: "text-sun",
  harassment: "text-sun",
  abuse: "text-sun",
  malicious_listing: "text-sun",
  adult_content: "text-orchid",
  spam: "text-ash",
  other: "text-ash",
};

export function ReportsSection() {
  const { toast } = useToast();
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [actioning, setActioning] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingAction>(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/v1/admin/reports?status=open");
        if (!res.ok) throw new Error("Reports could not be loaded");
        const data = await res.json();
        setReports(data.reports || []);
      } catch (err) {
        toast(err instanceof Error ? err.message : "Reports could not be loaded", "error");
      }
      setLoading(false);
    }
    load();
  }, [toast]);

  async function resolve(id: string, outcome: "upheld" | "dismissed") {
    setActioning(id);
    try {
      const response = await fetch(`/api/v1/admin/reports/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outcome, note: note.trim() || undefined }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Report update failed");
      }
      setReports((previous) => previous.filter((report) => report.id !== id));
      setPending(null);
      setNote("");
      toast(
        outcome === "upheld" ? "Report upheld — reporter +2 trust" : "Report dismissed",
        "success"
      );
    } catch (error) {
      toast(error instanceof Error ? error.message : "Report update failed", "error");
    } finally {
      setActioning(null);
    }
  }

  return (
    <section>
      <p className="text-xs text-ash mb-6">$ ls ~/open_reports/ ({reports.length})</p>

      {loading ? (
        <div className="py-8 text-center text-sm text-ash">
          <Loader2 className="h-5 w-5 animate-spin mx-auto mb-3" />
          loading reports...
        </div>
      ) : reports.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="h-8 w-8 text-ok" />}
          title="all caught up"
          description="no open reports"
        />
      ) : (
        <div className="space-y-4">
          {reports.map((report) => (
            <div
              key={report.id}
              className="vessel rounded-lg p-4 transition-colors hover:bg-raise sm:p-5"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-2">
                    <Flag className={`h-4 w-4 ${REASON_VARIANT[report.reason] || "text-ash"}`} />
                    <Badge variant="outline">{report.reason}</Badge>
                    <span className="text-xs text-ash">
                      {report.targetType} · {report.targetId}
                    </span>
                  </div>
                  <p className="text-xs text-ash mb-1">
                    reported by {report.reporter.fullName || "unnamed user"} (
                    {report.reporter.memberCode ?? report.reporter.email}) ·{" "}
                    {new Date(report.createdAt).toLocaleDateString("en-AU", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span
                      className={
                        report.reporter.reportScore < 0
                          ? "inline-flex items-center gap-1 rounded border border-bad/40 bg-bad/10 px-1.5 py-0.5 text-bad"
                          : "inline-flex items-center gap-1 rounded border border-line/70 bg-inset/60 px-1.5 py-0.5 text-ash"
                      }
                    >
                      reporter trust {report.reporter.reportScore > 0 ? "+" : ""}
                      {report.reporter.reportScore}
                    </span>
                    <span className="text-ash/80">
                      {report.reporter.goodReports} upheld · {report.reporter.badReports} dismissed
                    </span>
                    {report.reporter.reportScore < 0 && (
                      <span className="text-bad">
                        — pattern of bad-faith reports, weigh carefully
                      </span>
                    )}
                  </p>
                  {report.details && <p className="text-sm text-gold mt-2">{report.details}</p>}
                </div>
                <div className="flex shrink-0 gap-2 sm:flex-col">
                  <Button
                    size="sm"
                    onClick={() => {
                      setPending({ id: report.id, outcome: "upheld" });
                      setNote("");
                    }}
                    disabled={actioning === report.id}
                    className="bg-ok text-onaccent hover:bg-ok/90"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                    uphold
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setPending({ id: report.id, outcome: "dismissed" });
                      setNote("");
                    }}
                    disabled={actioning === report.id}
                    className="text-ash"
                  >
                    <XCircle className="h-3.5 w-3.5 mr-1" />
                    dismiss
                  </Button>
                </div>
              </div>

              {pending?.id === report.id && (
                <div className="mt-4 rounded-md border border-line/70 bg-inset/50 p-3">
                  <p className="text-xs text-ash mb-2">
                    {pending.outcome === "upheld"
                      ? "Uphold this report — the reporter earns +2 trust points and is emailed."
                      : "Dismiss as frivolous or abusive — the reporter loses 2 trust points and is emailed."}{" "}
                    Optional note (shared with the reporter):
                  </p>
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    rows={2}
                    maxLength={2000}
                    placeholder="resolution note (optional)"
                    className="w-full bg-inset border border-line text-gold text-sm px-3 py-2 outline-none focus:border-sun rounded mb-2 resize-none"
                  />
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => resolve(report.id, pending.outcome)}
                      disabled={actioning === report.id}
                      className={
                        pending.outcome === "upheld"
                          ? "bg-ok text-onaccent hover:bg-ok/90"
                          : "bg-bad text-white hover:bg-bad/90"
                      }
                    >
                      {actioning === report.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                      ) : null}
                      confirm {pending.outcome === "upheld" ? "uphold" : "dismissal"}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setPending(null)}
                      disabled={actioning === report.id}
                    >
                      cancel
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
