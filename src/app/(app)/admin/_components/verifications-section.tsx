"use client";

import { useCallback, useEffect, useState } from "react";

import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  Loader2,
  MessageSquare,
  Smartphone,
  XCircle,
} from "lucide-react";

import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";

type PendingCredential = {
  id: string;
  type: string;
  subType: string | null;
  title: string;
  description: string | null;
  documentNumber: string | null;
  issuedBy: string | null;
  issuedAt: string | null;
  expiresAt: string | null;
  signedUrl: string | null;
  signedBackUrl: string | null;
  isPublic: boolean;
  createdAt: string;
  profile: {
    id: string;
    fullName: string | null;
    email: string;
    avatarUrl: string | null;
    mobile: string | null;
  };
};

/** ID review queue: verify or reject pending credential submissions. */
export function VerificationsSection() {
  const { toast } = useToast();
  const [pending, setPending] = useState<PendingCredential[]>([]);
  const [loading, setLoading] = useState(true);
  const [actioning, setActioning] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/admin/credentials/pending");
      if (!res.ok) throw new Error("Verification queue could not be loaded");
      const data = await res.json();
      setPending(data.credentials || []);
    } catch (error) {
      toast(
        error instanceof Error ? error.message : "Verification queue could not be loaded",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch on mount; setState lives inside the async loader
    load();
  }, [load]);

  async function verifyCredential(id: string) {
    setActioning(id);
    try {
      const response = await fetch(`/api/v1/admin/credentials/${id}/verify`, { method: "POST" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Verification failed");
      }
      setPending((previous) => previous.filter((credential) => credential.id !== id));
      toast("Credential verified", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Verification failed", "error");
    } finally {
      setActioning(null);
    }
  }

  async function rejectCredential(id: string) {
    setActioning(id);
    try {
      const response = await fetch(`/api/v1/admin/credentials/${id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rejectionReason: rejectReason.trim() || undefined }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Rejection failed");
      }
      setPending((previous) => previous.filter((credential) => credential.id !== id));
      setRejectingId(null);
      setRejectReason("");
      toast("Credential rejected with feedback", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Rejection failed", "error");
    } finally {
      setActioning(null);
    }
  }

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-ash">
        <Loader2 className="h-6 w-6 animate-spin mx-auto mb-4" />
        loading verification queue...
      </div>
    );
  }

  return (
    <section>
      <p className="text-xs text-ash mb-6">$ ls ~/pending_verifications/ ({pending.length})</p>

      {pending.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="h-8 w-8 text-ok" />}
          title="all caught up"
          description="no pending credential verifications"
        />
      ) : (
        <div className="space-y-4">
          {pending.map((cred) => {
            const isExpanded = expandedId === cred.id;
            const isRejecting = rejectingId === cred.id;
            return (
              <div key={cred.id} className="vessel p-4 hover:bg-raise transition-colors sm:p-5">
                {/* Header row */}
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-3">
                      <Avatar
                        src={cred.profile.avatarUrl}
                        name={cred.profile.fullName}
                        className="h-8 w-8"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-gold truncate">
                          {cred.profile.fullName || "unnamed user"}
                        </p>
                        <p className="text-xs text-ash truncate">{cred.profile.email}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap mb-2">
                      <p className="text-base font-medium text-gold">{cred.title}</p>
                      <Badge variant="outline">
                        {cred.subType && cred.type === "identification"
                          ? cred.subType.replace(/_/g, " ")
                          : cred.type}
                      </Badge>
                      {cred.isPublic && (
                        <span className="flex items-center gap-1 text-xs text-parchment">
                          <Eye className="h-3 w-3" /> public
                        </span>
                      )}
                    </div>

                    {/* Quick details (always visible) */}
                    <div className="text-xs text-ash space-y-1">
                      {cred.documentNumber && (
                        <p>
                          number: {"*".repeat(Math.max(0, cred.documentNumber.length - 4))}
                          {cred.documentNumber.slice(-4)}
                        </p>
                      )}
                      {cred.issuedBy && <p>issued by: {cred.issuedBy}</p>}
                      {cred.expiresAt && (
                        <p>
                          expires:{" "}
                          {new Date(cred.expiresAt).toLocaleDateString("en-AU", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </p>
                      )}
                    </div>

                    {/* Document links */}
                    <div className="flex items-center gap-3 mt-3 flex-wrap">
                      {cred.signedUrl && (
                        <a
                          href={cred.signedUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-sun hover:underline"
                        >
                          <ExternalLink className="h-3 w-3" /> view document
                        </a>
                      )}
                      {cred.signedBackUrl && (
                        <a
                          href={cred.signedBackUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-sun hover:underline"
                        >
                          <ExternalLink className="h-3 w-3" /> view back
                        </a>
                      )}
                      <button
                        onClick={() => setExpandedId(isExpanded ? null : cred.id)}
                        className="inline-flex items-center gap-1 text-xs text-ash hover:text-gold transition-colors"
                      >
                        {isExpanded ? (
                          <ChevronUp className="h-3 w-3" />
                        ) : (
                          <ChevronDown className="h-3 w-3" />
                        )}
                        {isExpanded ? "less" : "more details"}
                      </button>
                    </div>

                    {/* Expanded details */}
                    {isExpanded && (
                      <div className="mt-3 pt-3 border-t border-line/40 text-xs text-ash space-y-1">
                        {cred.profile.mobile && (
                          <p className="flex items-center gap-1">
                            <Smartphone className="h-3 w-3" />
                            {cred.profile.mobile}
                          </p>
                        )}
                        {cred.issuedAt && (
                          <p>
                            issued:{" "}
                            {new Date(cred.issuedAt).toLocaleDateString("en-AU", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </p>
                        )}
                        {cred.description && <p className="text-ash/70">{cred.description}</p>}
                        <p>
                          uploaded:{" "}
                          {new Date(cred.createdAt).toLocaleDateString("en-AU", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex shrink-0 gap-2 sm:flex-col">
                    <Button
                      size="sm"
                      onClick={() => verifyCredential(cred.id)}
                      disabled={actioning === cred.id}
                      className="bg-ok text-onaccent hover:bg-ok/90"
                    >
                      {actioning === cred.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                      )}
                      verify
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setRejectingId(isRejecting ? null : cred.id);
                        setRejectReason("");
                      }}
                      disabled={actioning === cred.id}
                      className="text-bad"
                    >
                      <XCircle className="h-3.5 w-3.5 mr-1" />
                      {isRejecting ? "cancel" : "reject"}
                    </Button>
                  </div>
                </div>

                {/* Rejection reason form */}
                {isRejecting && (
                  <div className="mt-4 pt-4 border-t border-line/40">
                    <div className="flex items-start gap-2">
                      <MessageSquare className="h-4 w-4 text-bad mt-1" />
                      <div className="flex-1">
                        <p className="text-xs text-gold mb-2">Rejection reason (optional)</p>
                        <textarea
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          placeholder="e.g. Image unclear, expired document, wrong document type..."
                          className="w-full bg-inset border border-line text-gold text-sm px-3 py-2 outline-none focus:border-bad rounded mb-2 resize-none"
                          rows={2}
                        />
                        <div className="flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => rejectCredential(cred.id)}
                            disabled={actioning === cred.id}
                            className="text-bad border border-bad/30 hover:bg-bad/5"
                          >
                            {actioning === cred.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5 mr-1" />
                            )}
                            confirm reject
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setRejectingId(null);
                              setRejectReason("");
                            }}
                          >
                            cancel
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
