"use client";

import { useCallback, useEffect, useState } from "react";

import { CheckCircle2, FileText, Loader2, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";

type PendingCancellation = {
  id: string;
  status: string;
  cancelRequestedAt: string;
  cancelEscalatedAt: string | null;
  cancelReason: string | null;
  need: { id: string; title: string } | null;
  partyA: { id: string; fullName: string | null; email: string; avatarUrl: string | null };
  partyB: { id: string; fullName: string | null; email: string; avatarUrl: string | null };
};

/** Escalated / pending contract cancellations awaiting an admin decision. */
export function DisputesSection() {
  const { toast } = useToast();
  const [contracts, setContracts] = useState<PendingCancellation[]>([]);
  const [loading, setLoading] = useState(true);
  const [forceCancellingId, setForceCancellingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/admin/contracts/pending-cancellation");
      if (!res.ok) throw new Error("Dispute queue could not be loaded");
      const data = await res.json();
      setContracts(data.contracts || []);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Dispute queue could not be loaded", "error");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch on mount; setState lives inside the async loader
    load();
  }, [load]);

  async function forceCancelContract(id: string) {
    if (!confirm("Force-cancel this contract? Both parties' active agreement will be cancelled.")) {
      return;
    }
    setForceCancellingId(id);
    try {
      const response = await fetch(`/api/v1/admin/contracts/${id}/force-cancel`, {
        method: "POST",
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Contract cancellation failed");
      }
      setContracts((previous) => previous.filter((contract) => contract.id !== id));
      toast("Contract cancelled", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Contract cancellation failed", "error");
    } finally {
      setForceCancellingId(null);
    }
  }

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-ash">
        <Loader2 className="h-6 w-6 animate-spin mx-auto mb-4" />
        loading disputes...
      </div>
    );
  }

  return (
    <section>
      <p className="text-xs text-ash mb-2">
        $ ls ~/pending_contract_cancellations/ ({contracts.length})
      </p>
      <h2 className="text-lg heading-display text-gold mb-4">contract disputes</h2>

      {contracts.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="h-8 w-8 text-ok" />}
          title="all caught up"
          description="no pending contract cancellations"
        />
      ) : (
        <div className="space-y-4">
          {contracts.map((c) => (
            <div key={c.id} className="vessel p-4 sm:p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-2">
                    <FileText className="h-4 w-4 text-sun shrink-0" />
                    <p className="text-sm font-medium text-gold">
                      {c.need?.title || "direct agreement"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ash mb-2">
                    <span>{c.partyA.fullName || "Unknown"}</span>
                    <span>vs</span>
                    <span>{c.partyB?.fullName || "Unknown"}</span>
                  </div>
                  <div className="text-xs text-ash space-y-1">
                    {c.cancelRequestedAt && (
                      <p>
                        Requested:{" "}
                        {new Date(c.cancelRequestedAt).toLocaleDateString("en-AU", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    )}
                    {c.cancelEscalatedAt && (
                      <p className="text-sun">
                        Escalated:{" "}
                        {new Date(c.cancelEscalatedAt).toLocaleDateString("en-AU", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    )}
                    {c.cancelReason && <p>Reason: {c.cancelReason}</p>}
                  </div>
                </div>
                <div className="shrink-0">
                  <Button
                    size="sm"
                    onClick={() => forceCancelContract(c.id)}
                    disabled={forceCancellingId === c.id}
                    className="bg-bad text-white hover:bg-bad/90"
                  >
                    {forceCancellingId === c.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 mr-1" />
                    )}
                    Force Cancel
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
