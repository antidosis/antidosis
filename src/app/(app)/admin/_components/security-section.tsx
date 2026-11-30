"use client";

import { useCallback, useEffect, useState } from "react";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Loader2,
  Play,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";
import { useForm } from "react-hook-form";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { type CreateIpBlockInput, createIpBlockSchema } from "@/lib/schemas/security";

type CheckResult = {
  name: string;
  status: "pass" | "warn" | "fail";
  detail: string;
};

type IpBlockItem = {
  id: string;
  ip: string;
  reason: string | null;
  accountId: string | null;
  blockedBy: string | null;
  expiresAt: string | null;
  createdAt: string;
};

type BannedUser = {
  id: string;
  fullName: string | null;
  email: string;
  mobile: string | null;
  bannedAt: string;
  bannedReason: string | null;
};

const CHECK_ICON: Record<CheckResult["status"], typeof CheckCircle2> = {
  pass: CheckCircle2,
  warn: AlertTriangle,
  fail: XCircle,
};

const CHECK_CLASS: Record<CheckResult["status"], string> = {
  pass: "text-ok",
  warn: "text-sun",
  fail: "text-bad",
};

const EXPIRY_OPTIONS = [
  { value: "", label: "lifetime" },
  { value: "1", label: "1 day" },
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
];

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function SecuritySection() {
  const { toast } = useToast();

  const [checks, setChecks] = useState<CheckResult[] | null>(null);
  const [checksRanAt, setChecksRanAt] = useState<string | null>(null);
  const [runningChecks, setRunningChecks] = useState(false);

  const [blocks, setBlocks] = useState<IpBlockItem[]>([]);
  const [blocksLoading, setBlocksLoading] = useState(true);
  const [removing, setRemoving] = useState<string | null>(null);

  const [bannedUsers, setBannedUsers] = useState<BannedUser[]>([]);
  const [bannedLoading, setBannedLoading] = useState(true);

  const form = useForm<CreateIpBlockInput>({
    resolver: zodResolver(createIpBlockSchema),
    defaultValues: { ip: "", reason: "", accountId: "", expiresInDays: null },
  });

  const loadBlocks = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/admin/security/ip-blocks");
      if (!res.ok) throw new Error("IP blocks could not be loaded");
      const data = await res.json();
      setBlocks(data.blocks || []);
    } catch (err) {
      toast(err instanceof Error ? err.message : "IP blocks could not be loaded", "error");
    }
    setBlocksLoading(false);
  }, [toast]);

  const loadBannedUsers = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/admin/security/banned-users");
      if (!res.ok) throw new Error("Banned users could not be loaded");
      const data = await res.json();
      setBannedUsers(data.users || []);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Banned users could not be loaded", "error");
    }
    setBannedLoading(false);
  }, [toast]);

  useEffect(() => {
    loadBlocks();
    loadBannedUsers();
  }, [loadBlocks, loadBannedUsers]);

  async function runChecks() {
    setRunningChecks(true);
    try {
      const res = await fetch("/api/v1/admin/security/checks");
      if (!res.ok) throw new Error("Self-checks could not be run");
      const data = await res.json();
      setChecks(data.checks || []);
      setChecksRanAt(data.ranAt || new Date().toISOString());
    } catch (err) {
      toast(err instanceof Error ? err.message : "Self-checks could not be run", "error");
    }
    setRunningChecks(false);
  }

  async function onBlockSubmit(values: CreateIpBlockInput) {
    try {
      const res = await fetch("/api/v1/admin/security/ip-blocks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Block could not be created");
      }
      toast(`Blocked ${values.ip}`, "success");
      form.reset({ ip: "", reason: "", accountId: "", expiresInDays: null });
      await loadBlocks();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Block could not be created", "error");
    }
  }

  async function removeBlock(block: IpBlockItem) {
    setRemoving(block.id);
    try {
      const res = await fetch(`/api/v1/admin/security/ip-blocks/${block.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Block could not be removed");
      }
      setBlocks((previous) => previous.filter((item) => item.id !== block.id));
      toast(`Unblocked ${block.ip}`, "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Block could not be removed", "error");
    }
    setRemoving(null);
  }

  return (
    <section className="mt-8 space-y-10">
      {/* Self-checks */}
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-ash">$ security --self-check</p>
          <Button
            size="sm"
            onClick={runChecks}
            disabled={runningChecks}
            className="min-h-[40px] bg-gold text-onaccent hover:bg-gold/90"
          >
            {runningChecks ? (
              <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="mr-1 h-3.5 w-3.5" />
            )}
            {checks ? "re-run checks" : "run checks"}
          </Button>
        </div>
        <p className="mb-4 text-xs text-ash/80">
          Continuous self-verification of the live deployment — these probes confirm our own
          defences (headers, auth gates, rate limits, health, env) are switched on. They are not a
          penetration test and touch nothing user-facing.
        </p>

        {checks === null ? (
          <div className="vessel rounded-lg p-4 text-center text-sm text-ash sm:p-5">
            <ShieldCheck className="mx-auto mb-2 h-6 w-6 text-ash" />
            no checks run yet this session
          </div>
        ) : (
          <div className="space-y-2">
            {checks.map((check) => {
              const Icon = CHECK_ICON[check.status];
              return (
                <div key={check.name} className="vessel flex items-start gap-3 rounded-lg p-3">
                  <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${CHECK_CLASS[check.status]}`} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm text-gold">{check.name}</span>
                      <Badge variant="outline" className={CHECK_CLASS[check.status]}>
                        {check.status}
                      </Badge>
                    </div>
                    <p className="mt-1 break-words text-xs text-ash">{check.detail}</p>
                  </div>
                </div>
              );
            })}
            {checksRanAt && (
              <p className="text-[11px] text-ash/70">
                last run {new Date(checksRanAt).toLocaleString("en-AU")}
              </p>
            )}
          </div>
        )}
      </div>

      {/* IP blocks */}
      <div>
        <p className="mb-4 text-xs text-ash">$ cat ~/ip_blocks/ ({blocks.length})</p>

        <form
          onSubmit={form.handleSubmit(onBlockSubmit)}
          className="vessel mb-4 rounded-lg p-4 sm:p-5"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Input
                placeholder="IP address (e.g. 203.0.113.10)"
                aria-label="IP address"
                className="min-h-[40px]"
                {...form.register("ip")}
              />
              {form.formState.errors.ip && (
                <p className="mt-1 text-xs text-bad">{form.formState.errors.ip.message}</p>
              )}
            </div>
            <Input
              placeholder="reason (optional)"
              aria-label="Reason"
              className="min-h-[40px]"
              {...form.register("reason")}
            />
            <select
              aria-label="Block duration"
              className="flex min-h-[40px] w-full border border-line bg-inset px-3 py-2 text-sm text-gold focus-visible:border-sun focus-visible:outline-none"
              {...form.register("expiresInDays", {
                setValueAs: (value) => (value === "" || value == null ? null : Number(value)),
              })}
            >
              {EXPIRY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <Button
              type="submit"
              size="sm"
              disabled={form.formState.isSubmitting}
              className="min-h-[40px] bg-bad text-onaccent hover:bg-bad/90"
            >
              {form.formState.isSubmitting ? (
                <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Ban className="mr-1 h-3.5 w-3.5" />
              )}
              block IP
            </Button>
          </div>
        </form>

        {blocksLoading ? (
          <div className="py-6 text-center text-sm text-ash">
            <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />
            loading blocks...
          </div>
        ) : blocks.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck className="h-8 w-8 text-ok" />}
            title="no blocked IPs"
            description="blocked addresses are rejected at the edge with a 403"
          />
        ) : (
          <div className="space-y-2">
            {blocks.map((block) => {
              const expired = block.expiresAt !== null && new Date(block.expiresAt) < new Date();
              return (
                <div
                  key={block.id}
                  className="vessel flex flex-col gap-3 rounded-lg p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="break-all font-mono text-sm text-gold">{block.ip}</span>
                      {expired ? (
                        <Badge variant="outline" className="text-ash">
                          expired
                        </Badge>
                      ) : block.expiresAt ? (
                        <Badge variant="outline" className="text-sun">
                          until {formatDate(block.expiresAt)}
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-bad">
                          lifetime
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-ash">
                      {block.reason || "no reason recorded"} · added {formatDate(block.createdAt)}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => removeBlock(block)}
                    disabled={removing === block.id}
                    className="min-h-[40px] shrink-0 text-ash"
                  >
                    {removing === block.id ? (
                      <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="mr-1 h-3.5 w-3.5" />
                    )}
                    remove
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Banned users */}
      <div>
        <p className="mb-4 text-xs text-ash">$ cat ~/banned_users/ ({bannedUsers.length})</p>

        {bannedLoading ? (
          <div className="py-6 text-center text-sm text-ash">
            <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />
            loading banned users...
          </div>
        ) : bannedUsers.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 className="h-8 w-8 text-ok" />}
            title="no banned users"
            description="account bans will appear here"
          />
        ) : (
          <div className="space-y-2">
            {bannedUsers.map((user) => (
              <div key={user.id} className="vessel rounded-lg p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm text-gold">{user.fullName || "unnamed user"}</span>
                  <Badge variant="outline" className="text-bad">
                    lifetime ban
                  </Badge>
                </div>
                <p className="mt-1 break-words text-xs text-ash">
                  {user.email}
                  {user.mobile ? ` · ${user.mobile}` : ""} · banned {formatDate(user.bannedAt)}
                </p>
                {user.bannedReason && <p className="mt-1 text-xs text-sun">{user.bannedReason}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
