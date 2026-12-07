"use client";

import { Suspense, useEffect, useState } from "react";

import { useRouter, useSearchParams } from "next/navigation";

import { Loader2, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { useApi } from "@/lib/swr-config";
import { cn } from "@/lib/utils";

import { ADMIN_TABS, parseAdminTab, type AdminTabId } from "./_components/admin-nav";
import type { AdminAlerts } from "./_components/admin-types";
import { DisputesSection } from "./_components/disputes-section";
import { EmailsSection } from "./_components/emails-section";
import { FlaggedNeedsSection } from "./_components/flagged-needs-section";
import { MeshSection } from "./_components/mesh-section";
import { OverviewSection } from "./_components/overview-section";
import { ReportsSection } from "./_components/reports-section";
import SecuritySection from "./_components/security-section";
import { SerrSection } from "./_components/serr-section";
import { SupportSection } from "./_components/support-section";
import { UserManagementSection } from "./_components/user-management-section";
import { VerificationsSection } from "./_components/verifications-section";

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <div className="py-24 text-center text-sm text-ash">
          <Loader2 className="h-6 w-6 animate-spin mx-auto mb-4" />
          loading admin...
        </div>
      }
    >
      <AdminPageInner />
    </Suspense>
  );
}

function AdminPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [supabase] = useState(() => createClient());
  const [authChecked, setAuthChecked] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTabId>(() =>
    parseAdminTab(searchParams.get("tab"))
  );
  const [visitedTabs, setVisitedTabs] = useState<ReadonlySet<AdminTabId>>(
    () => new Set([activeTab])
  );

  const {
    data: alerts,
    error: alertsError,
    isLoading: alertsLoading,
    mutate: refreshAlerts,
  } = useApi<AdminAlerts>(authChecked ? "/api/v1/admin/alerts" : null, {
    refreshInterval: 30_000,
    revalidateOnFocus: false,
  });

  // Non-admins bounce to the dashboard (same gate as the old single-page admin).
  useEffect(() => {
    if (alertsError && ["Forbidden", "Unauthorized"].includes(alertsError.message)) {
      router.replace("/dashboard");
    }
  }, [alertsError, router]);

  useEffect(() => {
    let active = true;
    async function init() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!active) return;
      if (!user) {
        router.replace("/login?next=/admin");
        return;
      }
      setAuthChecked(true);
    }
    void init();
    return () => {
      active = false;
    };
  }, [router, supabase]);

  function selectTab(nextTab: AdminTabId) {
    setVisitedTabs((previous) =>
      previous.has(nextTab) ? previous : new Set(previous).add(nextTab)
    );
    setActiveTab(nextTab);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", nextTab);
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }

  const counts = alerts?.counts;
  const badgeFor = (tab: AdminTabId): number => {
    if (!counts) return 0;
    switch (tab) {
      case "reports":
        return counts.openReports + counts.escalatedDisputes;
      case "verifications":
        return counts.pendingVerifications;
      case "support":
        return counts.openSupportTickets;
      default:
        return 0;
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 pb-12 md:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-2 font-mono text-xs text-ash">Trust & safety workspace</p>
          <h1 className="heading-display text-2xl text-gold md:text-3xl">Admin control room</h1>
        </div>
        <Button variant="secondary" size="sm" onClick={() => refreshAlerts()}>
          <RefreshCw className="h-4 w-4" /> Refresh queues
        </Button>
      </div>

      {/* Tab strip — horizontal snap-scroll on mobile, wrapped row on desktop */}
      <nav aria-label="Admin workspaces" className="mb-6 -mx-4 md:mx-0">
        <div
          role="tablist"
          className="flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 pb-2 md:mx-0 md:flex-wrap md:overflow-visible md:px-0 md:pb-0"
        >
          {ADMIN_TABS.map((tab) => {
            const badge = badgeFor(tab.id);
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => selectTab(tab.id)}
                className={cn(
                  "flex min-h-11 shrink-0 snap-start items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm transition-colors",
                  activeTab === tab.id
                    ? "border-sun/30 bg-sun/[0.07] text-sun"
                    : "border-transparent text-ash hover:bg-surface hover:text-gold"
                )}
              >
                <tab.icon className="h-4 w-4" /> {tab.label}
                {badge > 0 && (
                  <span className="rounded bg-raise px-1.5 font-mono text-[10px]">{badge}</span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Panels stay mounted once visited so section state survives tab switches */}
      {visitedTabs.has("overview") && (
        <div role="tabpanel" hidden={activeTab !== "overview"}>
          <OverviewSection alerts={alerts} alertsLoading={alertsLoading} onNavigate={selectTab} />
        </div>
      )}
      {visitedTabs.has("reports") && (
        <div role="tabpanel" hidden={activeTab !== "reports"}>
          <ReportsSection />
          <div className="divider my-8" />
          <FlaggedNeedsSection />
          <div className="divider my-8" />
          <DisputesSection />
        </div>
      )}
      {visitedTabs.has("verifications") && (
        <div role="tabpanel" hidden={activeTab !== "verifications"}>
          <VerificationsSection />
        </div>
      )}
      {visitedTabs.has("support") && (
        <div role="tabpanel" hidden={activeTab !== "support"}>
          <SupportSection />
        </div>
      )}
      {visitedTabs.has("security") && (
        <div role="tabpanel" hidden={activeTab !== "security"}>
          <SecuritySection />
        </div>
      )}
      {visitedTabs.has("emails") && (
        <div role="tabpanel" hidden={activeTab !== "emails"}>
          <EmailsSection />
        </div>
      )}
      {visitedTabs.has("mesh") && (
        <div role="tabpanel" hidden={activeTab !== "mesh"}>
          <MeshSection />
        </div>
      )}
      {visitedTabs.has("serr") && (
        <div role="tabpanel" hidden={activeTab !== "serr"}>
          <SerrSection />
        </div>
      )}
      {visitedTabs.has("users") && (
        <div role="tabpanel" hidden={activeTab !== "users"}>
          <UserManagementSection />
        </div>
      )}
    </div>
  );
}
