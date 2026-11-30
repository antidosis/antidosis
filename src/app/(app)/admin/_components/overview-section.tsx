"use client";

import {
  AlertTriangle,
  Award,
  Ban,
  Briefcase,
  Clock,
  FileText,
  Flag,
  LifeBuoy,
  Loader2,
  Radio,
  ShieldCheck,
  Users,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { useApi } from "@/lib/swr-config";
import { cn } from "@/lib/utils";

import type { AdminTabId } from "./admin-nav";
import type { AdminAlerts, AdminStats } from "./admin-types";

function timeAgo(value: string | null): string {
  if (!value) return "—";
  const ms = Date.now() - new Date(value).getTime();
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

/**
 * Admin alert center: every queue that needs action, with counts, the latest
 * items, and deep links into the right tab. Also carries the trust & safety
 * pulse from /api/v1/admin/stats.
 */
export function OverviewSection({
  alerts,
  alertsLoading,
  onNavigate,
}: {
  alerts: AdminAlerts | undefined;
  alertsLoading: boolean;
  onNavigate: (tab: AdminTabId) => void;
}) {
  const { data: stats } = useApi<AdminStats>("/api/v1/admin/stats", {
    revalidateOnFocus: false,
  });

  if (alertsLoading && !alerts) {
    return (
      <div className="py-12 text-center text-sm text-ash">
        <Loader2 className="h-6 w-6 animate-spin mx-auto mb-4" />
        loading alert center...
      </div>
    );
  }

  const counts = alerts?.counts;

  return (
    <div className="space-y-8">
      {/* Platform stats */}
      {stats && (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
          <StatCard icon={Users} label="users" value={stats.totalUsers} />
          <StatCard icon={ShieldCheck} label="verified" value={stats.totalVerified} />
          <StatCard icon={Briefcase} label="needs" value={stats.totalNeeds} />
          <StatCard icon={FileText} label="contracts" value={stats.totalContracts} />
          <StatCard icon={Award} label="credentials" value={stats.totalCredentials} />
          <StatCard
            icon={Clock}
            label="pending verifications"
            value={stats.pendingVerifications}
            accent
          />
          <StatCard icon={Briefcase} label="needs (7d)" value={stats.recentNeeds} />
          <StatCard icon={FileText} label="contracts (7d)" value={stats.recentContracts} />
        </div>
      )}

      {/* Action queues */}
      <section aria-label="Action queues">
        <h2 className="text-lg heading-display text-gold mb-4">needs action</h2>
        <div className="grid gap-3 md:grid-cols-2">
          <AlertQueue
            icon={Flag}
            label="open reports"
            count={counts?.openReports ?? 0}
            onOpen={() => onNavigate("reports")}
          >
            {alerts?.reports.map((report) => (
              <AlertRow
                key={report.id}
                title={`${report.reason} · ${report.targetType}`}
                meta={`${report.reporter.fullName || report.reporter.email} · ${timeAgo(report.createdAt)}`}
              />
            ))}
          </AlertQueue>

          <AlertQueue
            icon={ShieldCheck}
            label="pending verifications"
            count={counts?.pendingVerifications ?? 0}
            onOpen={() => onNavigate("verifications")}
          >
            {alerts?.verifications.map((credential) => (
              <AlertRow
                key={credential.id}
                title={credential.title}
                meta={`${credential.profile.fullName || credential.profile.email} · ${timeAgo(credential.createdAt)}`}
              />
            ))}
          </AlertQueue>

          <AlertQueue
            icon={LifeBuoy}
            label="open support tickets"
            count={counts?.openSupportTickets ?? 0}
            onOpen={() => onNavigate("support")}
          >
            {alerts?.supportTickets.map((ticket) => (
              <AlertRow
                key={ticket.id}
                title={`${ticket.reference} · ${ticket.subject.replace(/_/g, " ")}`}
                meta={`${ticket.profile.fullName || ticket.profile.handle || "member"} · ${timeAgo(ticket.createdAt)}`}
              />
            ))}
          </AlertQueue>

          <AlertQueue
            icon={FileText}
            label="escalated disputes"
            count={counts?.escalatedDisputes ?? 0}
            onOpen={() => onNavigate("reports")}
          >
            {alerts?.disputes.map((dispute) => (
              <AlertRow
                key={dispute.id}
                title={dispute.need?.title || "direct agreement"}
                meta={`escalated ${timeAgo(dispute.cancelEscalatedAt)}`}
              />
            ))}
          </AlertQueue>

          <AlertQueue
            icon={Ban}
            label="banned (7d)"
            count={counts?.recentBans ?? 0}
            onOpen={() => onNavigate("users")}
          >
            {alerts?.bans.map((ban) => (
              <AlertRow
                key={ban.id}
                title={ban.fullName || ban.email}
                meta={`${timeAgo(ban.bannedAt)}${ban.bannedReason ? ` · ${ban.bannedReason}` : ""}`}
              />
            ))}
          </AlertQueue>

          <AlertQueue
            icon={AlertTriangle}
            label="regulated work — missing credential"
            count={counts?.regulatedAlerts ?? 0}
            onOpen={() => onNavigate("verifications")}
          >
            {alerts?.regulated.map((alert) => (
              <AlertRow
                key={alert.needId}
                title={alert.needTitle}
                meta={`${alert.posterName} · needs ${alert.missing.join(" or ")}`}
              />
            ))}
          </AlertQueue>
        </div>
      </section>

      {/* Trust & safety pulse */}
      {stats && (
        <section aria-label="Trust and safety pulse">
          <h2 className="text-lg heading-display text-gold mb-4">trust &amp; safety pulse</h2>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3 mb-4">
            <StatCard icon={Flag} label="reports (7d)" value={stats.trust.reports7d} />
            <StatCard icon={Flag} label="reports (30d)" value={stats.trust.reports30d} />
            <div className="vessel rounded-lg p-3 sm:p-4">
              <div className="flex items-center gap-2 mb-2">
                <Clock className="h-4 w-4 text-ash" />
                <span className="text-xs text-ash uppercase tracking-wide">avg resolution</span>
              </div>
              <p className="text-2xl font-bold text-gold">
                {stats.trust.avgResolutionHours === null
                  ? "—"
                  : stats.trust.avgResolutionHours < 48
                    ? `${stats.trust.avgResolutionHours}h`
                    : `${Math.round(stats.trust.avgResolutionHours / 24)}d`}
              </p>
            </div>
            <StatCard
              icon={Ban}
              label="watchlist (score < 0)"
              value={stats.trust.watchlistCount}
              accent={stats.trust.watchlistCount > 0}
            />
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="vessel rounded-lg p-4">
              <p className="text-xs text-ash uppercase tracking-wide mb-3">
                top report reasons (30d)
              </p>
              {stats.trust.topReasons.length === 0 ? (
                <p className="text-sm text-ash">no reports in the last 30 days.</p>
              ) : (
                <ul className="space-y-2">
                  {stats.trust.topReasons.map((row) => (
                    <li key={row.reason} className="flex items-center justify-between gap-2">
                      <Badge variant="outline">{row.reason}</Badge>
                      <span className="font-mono text-sm text-gold">{row.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="vessel rounded-lg p-4">
              <div className="flex items-center justify-between gap-2 mb-3">
                <p className="text-xs text-ash uppercase tracking-wide">
                  reporter watchlist (negative trust score)
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate("users")}
                  className="text-xs text-mercury underline-offset-2 hover:underline"
                >
                  manage users
                </button>
              </div>
              {stats.trust.watchlist.length === 0 ? (
                <p className="text-sm text-ash">no members with a negative report score.</p>
              ) : (
                <ul className="space-y-2">
                  {stats.trust.watchlist.map((member) => (
                    <li
                      key={member.id}
                      className="flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-sm text-gold truncate">
                          {member.fullName || "anonymous"}
                        </p>
                        <p className="text-xs text-ash truncate">{member.email}</p>
                      </div>
                      <span
                        className={cn(
                          "rounded border px-1.5 py-0.5 font-mono text-[11px]",
                          member.reportScore < 0
                            ? "border-bad/40 bg-bad/10 text-bad"
                            : "border-line/70 bg-inset/60 text-ash"
                        )}
                      >
                        {member.reportScore}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      )}

      <p className="flex items-center gap-1.5 text-[10px] text-ash">
        <Radio className="h-3 w-3" />
        queues refresh automatically every 30 seconds.
      </p>
    </div>
  );
}

function AlertQueue({
  icon: Icon,
  label,
  count,
  onOpen,
  children,
}: {
  icon: React.ElementType;
  label: string;
  count: number;
  onOpen: () => void;
  children: React.ReactNode;
}) {
  const items = Array.isArray(children) ? children.filter(Boolean) : children ? [children] : [];
  return (
    <div className={cn("vessel rounded-lg p-4", count > 0 && "border-sun/30")}>
      <button
        type="button"
        onClick={onOpen}
        className="mb-3 flex min-h-11 w-full items-center justify-between gap-2 text-left"
      >
        <span className="flex items-center gap-2">
          <Icon className={cn("h-4 w-4", count > 0 ? "text-sun" : "text-ash")} />
          <span className="text-xs uppercase tracking-wide text-ash">{label}</span>
        </span>
        <span
          className={cn(
            "rounded px-2 py-0.5 font-mono text-sm",
            count > 0 ? "bg-sun/10 text-sun" : "bg-raise text-ash"
          )}
        >
          {count}
        </span>
      </button>
      {count === 0 ? (
        <p className="text-xs text-ash/70">queue clear.</p>
      ) : items.length === 0 ? (
        <p className="text-xs text-ash/70">loading items…</p>
      ) : (
        <ul className="space-y-1.5">{children}</ul>
      )}
    </div>
  );
}

function AlertRow({ title, meta }: { title: string; meta: string }) {
  return (
    <li className="min-w-0 border-t border-line/30 pt-1.5 first:border-0 first:pt-0">
      <p className="text-xs font-medium text-gold truncate">{title}</p>
      <p className="text-[11px] text-ash truncate">{meta}</p>
    </li>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  accent,
}: {
  icon: React.ElementType;
  label: string;
  value: number;
  accent?: boolean;
}) {
  return (
    <div className={accent ? "vessel-lit rounded-lg p-3 sm:p-4" : "vessel rounded-lg p-3 sm:p-4"}>
      <div className="flex items-center gap-2 mb-2">
        <Icon className={`h-4 w-4 ${accent ? "text-sun" : "text-ash"}`} />
        <span className="text-xs text-ash uppercase tracking-wide">{label}</span>
      </div>
      <p className={`text-2xl font-bold ${accent ? "text-sun" : "text-gold"}`}>{value}</p>
    </div>
  );
}
