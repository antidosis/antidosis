"use client";

import {
  asKeyedArray,
  type ApiAcceptance,
  type ApiContract,
  type ApiNeed,
  type ApiNeedsResponse,
} from "@/lib/api-types";

import { parseStructuredQuery, buildQueryUrl } from "../terminal-input-engine";
import {
  contractPipeline,
  fmtTable,
  fmtStatus,
  fmtExchangeMode,
  fmtRating,
  truncate,
  shortId,
  getTrophyArt,
  getCelebrationBanner,
} from "../terminal-render";
import { addXp, refreshBadges } from "../terminal-session";
import { createWizard, createEditNeedWizard, createReviewWizard } from "../terminal-wizard";
import type { HandlerContext, HandlerResult } from "./types";
import { apiGet, apiPost, apiPatch, apiDelete, friendlyError } from "./utils";

/** Same shape handleNeed accepts: full UUIDs or the short prefixes printed in tables. */
const ID_PATTERN = /^[a-f0-9-]{4,36}$/i;

function isValidId(id: string): boolean {
  return ID_PATTERN.test(id);
}

const INVALID_ID_MSG =
  "Invalid ID. Use a full ID or the short prefix from the list tables (/needs, /contracts, /interests).";

/** Contract detail as returned by GET /api/v1/contracts/[id] (signed state comes from the *SignedAt timestamps). */
type ContractDetail = ApiContract & {
  partyASignedAt?: string | null;
  partyBSignedAt?: string | null;
  updatedAt?: string;
};

/** acceptances/mine rows; poster-side completed deals arrive flagged asPoster. */
type MineAcceptance = ApiAcceptance & {
  asPoster?: boolean;
  need?: { id: string; title: string; posterId?: string } | null;
};

/** Resolve an id (full or unique prefix) against the caller's contracts and acceptances. */
async function findDeal(
  id: string
): Promise<{ contract?: ApiContract; acceptance?: MineAcceptance }> {
  const [contracts, acceptances] = await Promise.all([
    apiGet<unknown>("/api/v1/contracts/mine").then((d) =>
      asKeyedArray<ApiContract>(d, "contracts")
    ),
    apiGet<unknown>("/api/v1/acceptances/mine").then((d) =>
      asKeyedArray<MineAcceptance>(d, "acceptances")
    ),
  ]);
  const pick = <T extends { id: string }>(list: T[]): T | undefined => {
    const exact = list.find((x) => x.id === id);
    if (exact) return exact;
    const matches = list.filter((x) => x.id.startsWith(id));
    return matches.length === 1 ? matches[0] : undefined;
  };
  return { contract: pick(contracts), acceptance: pick(acceptances) };
}

/**
 * Poster-side fallback for completeDeal: acceptances/mine only lists a
 * poster's incoming acceptances once the deal is completed (it is scoped for
 * reviews), so before completion the poster resolves the fulfiller's
 * acceptance through their own needs instead — the same poster view
 * handleInterests uses.
 */
async function findPosterAcceptance(id: string): Promise<MineAcceptance | undefined> {
  const data = await apiGet<unknown>("/api/v1/needs/mine");
  const needs = asKeyedArray<ApiNeed>(data, "needs");
  for (const listed of needs) {
    if (!(listed._count?.acceptances ?? 0)) continue;
    const detail = await apiGet<{ need?: ApiNeed } & ApiNeed>(`/api/v1/needs/${listed.id}`).catch(
      () => null
    );
    const need = detail?.need ?? detail;
    const acceptances = (need?.acceptances ?? []) as MineAcceptance[];
    const exact = acceptances.find((a) => a.id === id);
    const matches = exact ? [exact] : acceptances.filter((a) => a.id.startsWith(id));
    if (matches.length === 1) {
      return {
        ...matches[0],
        asPoster: true,
        need: { id: listed.id, title: listed.title, posterId: need?.posterId },
      };
    }
  }
  return undefined;
}

async function grantCompletionXp(ctx: HandlerContext): Promise<void> {
  const xpSession = addXp(ctx.session, "complete_deal");
  ctx.setSession(xpSession);
  const { session: updatedSession, newBadges } = await refreshBadges(xpSession, ctx.myProfile);
  if (newBadges.length > 0) {
    ctx.setSession(updatedSession);
    ctx.addSys(
      `🏅 New badge${newBadges.length > 1 ? "s" : ""} earned: ${newBadges.join(" ")}`,
      "success"
    );
  }
}

/** Shared completion flow for /mark-complete and /complete — contracts and free-form deals. */
async function completeDeal(ctx: HandlerContext, id: string): Promise<void> {
  const { contract, acceptance } = await findDeal(id);

  if (contract) {
    const res = await apiPost<{ contract?: ContractDetail }>(
      `/api/v1/contracts/${contract.id}/complete`
    );
    const c = res.contract;
    if (c?.status === "completed") {
      const isPartyA = c.partyAId === ctx.myProfile?.id;
      ctx.addSys(
        getTrophyArt() +
          "\n\n" +
          getCelebrationBanner("Deal Complete!") +
          "\n\n" +
          contractPipeline(
            c.status,
            isPartyA,
            c.partyASignedAt != null,
            c.partyBSignedAt != null,
            c.aMarkedComplete,
            c.bMarkedComplete
          ),
        "success"
      );
      await grantCompletionXp(ctx);
    } else {
      // Both parties earn XP for their own mark — the API refuses re-marks,
      // so this can't double-grant.
      ctx.addSys("✅ Marked complete — waiting on them. +50 XP", "success");
      await grantCompletionXp(ctx);
    }
    return;
  }

  const deal = acceptance ?? (await findPosterAcceptance(id));
  if (deal) {
    const res = await apiPost<{ acceptance?: { status?: string }; bothComplete?: boolean }>(
      `/api/v1/acceptances/${deal.id}/complete`
    );
    if (res.bothComplete) {
      ctx.addSys(getTrophyArt() + "\n\n" + getCelebrationBanner("Deal Complete!"), "success");
      await grantCompletionXp(ctx);
    } else {
      // Both parties earn XP for their own mark — the API refuses re-marks,
      // so this can't double-grant.
      ctx.addSys("✅ Marked complete — waiting on them. +50 XP", "success");
      await grantCompletionXp(ctx);
    }
    return;
  }

  ctx.addSys("No contract or deal found with that ID.", "error");
}

export async function handleNeeds(ctx: HandlerContext): Promise<HandlerResult> {
  try {
    let url = "/api/v1/needs";
    const queryText = ctx.args.join(" ");

    // Structured query language support
    if (queryText) {
      const structured = parseStructuredQuery(queryText);
      if (structured) {
        url = buildQueryUrl("/api/v1/needs", structured);
      } else if (queryText.toLowerCase() === "mine") {
        url = "/api/v1/needs/mine";
      }
    }

    const data = await apiGet<unknown>(url);
    // /api/v1/needs/mine returns a bare array; the browse route wraps in { needs }.
    const needs = asKeyedArray<ApiNeed>(data, "needs");
    if (!needs.length) {
      ctx.addSys(
        queryText
          ? `No needs match "${queryText}". Try broadening your search.`
          : "No needs posted yet. Be the first! Use /post to create one.",
        "info"
      );
      return { handled: true };
    }
    ctx.addSys(
      `📋 Needs${queryText ? ` matching "${queryText}"` : ""} (${needs.length})\n` +
        fmtTable(
          ["ID", "Title", "Type", "Status"],
          needs
            .slice(0, 15)
            .map((n) => [
              shortId(n.id),
              truncate(n.title, 36),
              fmtExchangeMode(n.needCategory),
              fmtStatus(n.status),
            ])
        ) +
        `\n\n💡 /need <id> for details  |  /accept <id> to express interest` +
        (queryText
          ? `\n   Query syntax: status:open skill:gardening location:"Woy Woy" recent`
          : ""),
      "info"
    );
  } catch (err) {
    ctx.addSys(friendlyError(err, "Couldn't load needs."), "error");
  }
  return { handled: true };
}

export async function handleNeed(ctx: HandlerContext): Promise<HandlerResult> {
  let id = ctx.args[0];
  if (!id) {
    const last = ctx.session.lastViewed?.needId;
    if (last) {
      id = last;
      ctx.addSys(`📎 Re-opening last viewed need (${shortId(id)})...`, "info");
    } else {
      ctx.addSys(
        `Usage: /need <id>\n\n` +
          `💡 Browse needs first with /needs, then just type /need to re-open the last one you viewed.`,
        "error"
      );
      return { handled: true };
    }
  }
  if (!/^[a-f0-9-]{4,36}$/i.test(id)) {
    ctx.addSys(
      `Invalid need ID. Use a full ID or the short prefix from /needs tables.\n` +
        `💡 Use /needs to browse, or /need with no argument to re-open the last one you viewed.`,
      "error"
    );
    return { handled: true };
  }
  ctx.router.push(`/needs/${id}`);
  ctx.setSession({ ...ctx.session, lastViewed: { ...ctx.session.lastViewed, needId: id } });
  ctx.addSys(`Opening need ${shortId(id)}...`, "info");
  return { handled: true };
}

export async function handleRecommended(ctx: HandlerContext): Promise<HandlerResult> {
  try {
    const data = await apiGet<ApiNeedsResponse>("/api/v1/needs/recommended");
    const needs = data.needs ?? [];
    if (!needs.length) {
      ctx.addSys("No recommended needs right now. Check back later!", "info");
      return { handled: true };
    }
    ctx.addSys(
      `📋 Recommended For You (${needs.length})\n` +
        fmtTable(
          ["ID", "Title", "Type"],
          needs
            .slice(0, 10)
            .map((n) => [shortId(n.id), truncate(n.title, 36), fmtExchangeMode(n.needCategory)])
        ) +
        `\n\n💡 /accept <id> to express interest`,
      "info"
    );
  } catch (err) {
    ctx.addSys(friendlyError(err, "Couldn't load recommendations."), "error");
  }
  return { handled: true };
}

export async function handleNearby(ctx: HandlerContext): Promise<HandlerResult> {
  try {
    const loc = ctx.myProfile?.locationName;
    const url = loc
      ? `/api/v1/needs?location=${encodeURIComponent(loc)}&limit=10`
      : "/api/v1/needs?limit=10";
    const data = await apiGet<ApiNeedsResponse>(url);
    const needs = data.needs ?? [];
    if (!needs.length) {
      ctx.addSys("No nearby needs. Widen your search or post your own!", "info");
      return { handled: true };
    }
    ctx.addSys(
      `📍 Nearby Needs (${needs.length})\n` +
        fmtTable(
          ["ID", "Title", "Location"],
          needs
            .slice(0, 10)
            .map((n) => [shortId(n.id), truncate(n.title, 36), n.locationName || "—"])
        ) +
        `\n\n💡 /accept <id> to express interest`,
      "info"
    );
  } catch (err) {
    ctx.addSys(friendlyError(err, "Couldn't load nearby needs."), "error");
  }
  return { handled: true };
}

export async function handleAcceptNeed(ctx: HandlerContext): Promise<HandlerResult> {
  const id = ctx.args[0];
  const message = ctx.args.slice(1).join(" ");
  if (!id) {
    ctx.addSys("Usage: /accept <need-id> [message]", "error");
    return { handled: true };
  }
  if (!isValidId(id)) {
    ctx.addSys(INVALID_ID_MSG, "error");
    return { handled: true };
  }
  if (message.length > 1000) {
    ctx.addSys("❌ Message must be under 1000 characters.", "error");
    return { handled: true };
  }
  try {
    await apiPost("/api/v1/acceptances", { needId: id, message: message || undefined });
    ctx.addSys("✅ Interest expressed! The poster will be notified.", "success");
  } catch (err) {
    ctx.addSys(friendlyError(err, "Failed to accept need."), "error");
  }
  return { handled: true };
}

export async function handleInterests(ctx: HandlerContext): Promise<HandlerResult> {
  try {
    const data = await apiGet<unknown>("/api/v1/needs/mine");
    const needs = asKeyedArray<ApiNeed>(data, "needs");
    const withInterests = needs.filter((n) => (n._count?.acceptances || 0) > 0).slice(0, 10);
    if (!withInterests.length) {
      ctx.addSys("No interests on your needs yet.", "info");
      return { handled: true };
    }
    // needs/mine only carries acceptance ids — fetch each need (poster view)
    // for statuses and names, like the web Interested panel does.
    const details = await Promise.all(
      withInterests.map((n) =>
        apiGet<{ need?: ApiNeed } & ApiNeed>(`/api/v1/needs/${n.id}`)
          .then((d) => d.need ?? d)
          .catch(() => null)
      )
    );
    let out = "📋 Interests on Your Needs\n";
    let listed = 0;
    for (const need of details) {
      if (!need) continue;
      const acceptances = (need.acceptances || []).filter(
        (a) => a.status === "pending" || a.status === "accepted"
      );
      if (!acceptances.length) continue;
      out += `\n  #${shortId(need.id)} ${truncate(need.title, 30)}\n`;
      for (const a of acceptances.slice(0, 5)) {
        out += `    • ${a.user?.fullName || "Someone"} (${a.status}) — /select ${shortId(a.id)}\n`;
        listed++;
      }
    }
    if (!listed) {
      ctx.addSys("No pending or accepted interests on your needs right now.", "info");
      return { handled: true };
    }
    ctx.addSys(out + `\n💡 /select <id> to accept  |  /decline <id> to decline`, "info");
  } catch (err) {
    ctx.addSys(friendlyError(err, "Couldn't load interests."), "error");
  }
  return { handled: true };
}

export async function handleSelectInterest(ctx: HandlerContext): Promise<HandlerResult> {
  const id = ctx.args[0];
  if (!id) {
    ctx.addSys("Usage: /select <acceptance-id>", "error");
    return { handled: true };
  }
  if (!isValidId(id)) {
    ctx.addSys(INVALID_ID_MSG, "error");
    return { handled: true };
  }
  try {
    // Mirror the web two-step: accept the interest first, then form the
    // contract for requiresContract needs. Free-form needs activate on accept
    // and reject the select step — that rejection is the success path there.
    await apiPatch(`/api/v1/acceptances/${id}`, { status: "accepted" });
    try {
      const data = await apiPatch<{ contract?: { id: string } }>(`/api/v1/acceptances/${id}`, {
        status: "selected",
      });
      if (data.contract) {
        ctx.addSys(
          `✅ Contract formed! ID: ${shortId(data.contract.id)}\n💡 /contract ${shortId(data.contract.id)} to view`,
          "success"
        );
      } else {
        ctx.addSys("✅ Interest selected.", "success");
      }
    } catch (selectErr) {
      const msg = selectErr instanceof Error ? selectErr.message : "";
      if (msg.includes("does not require a formal contract")) {
        ctx.addSys("✅ Interest accepted. Deal is now active!", "success");
      } else {
        ctx.addSys(msg || "Failed to select interest.", "error");
      }
    }
  } catch (err) {
    ctx.addSys(friendlyError(err, "Failed to select interest."), "error");
  }
  return { handled: true };
}

export async function handleDeclineInterest(ctx: HandlerContext): Promise<HandlerResult> {
  // Accept both `/decline <id>` and the documented `/decline interest <id>`.
  const args = ctx.args[0]?.toLowerCase() === "interest" ? ctx.args.slice(1) : ctx.args;
  const id = args[0];
  if (!id) {
    ctx.addSys("Usage: /decline interest <acceptance-id>", "error");
    return { handled: true };
  }
  if (!isValidId(id)) {
    ctx.addSys(INVALID_ID_MSG, "error");
    return { handled: true };
  }
  try {
    await apiPatch(`/api/v1/acceptances/${id}`, { status: "declined" });
    ctx.addSys("✅ Interest declined.", "success");
  } catch (err) {
    ctx.addSys(friendlyError(err, "Failed to decline interest."), "error");
  }
  return { handled: true };
}

export async function handleMarkComplete(ctx: HandlerContext): Promise<HandlerResult> {
  const id = ctx.args[0];
  if (!id) {
    ctx.addSys("Usage: /mark-complete <contract-or-deal-id>", "error");
    return { handled: true };
  }
  if (!isValidId(id)) {
    ctx.addSys(INVALID_ID_MSG, "error");
    return { handled: true };
  }
  try {
    await completeDeal(ctx, id);
  } catch (err) {
    ctx.addSys(friendlyError(err, "Failed to mark complete."), "error");
  }
  return { handled: true };
}

export async function handleRepost(ctx: HandlerContext): Promise<HandlerResult> {
  const id = ctx.args[0];
  if (!id) {
    ctx.addSys("Usage: /repost <need-id>", "error");
    return { handled: true };
  }
  if (!isValidId(id)) {
    ctx.addSys(INVALID_ID_MSG, "error");
    return { handled: true };
  }
  try {
    await apiPost(`/api/v1/needs/${id}/repost`);
    ctx.addSys("✅ Need reposted!", "success");
  } catch (err) {
    ctx.addSys(friendlyError(err, "Failed to repost."), "error");
  }
  return { handled: true };
}

export async function handleNeedClose(ctx: HandlerContext): Promise<HandlerResult> {
  const id = ctx.args[0];
  if (!id) {
    ctx.addSys("Usage: /need-close <need-id>", "error");
    return { handled: true };
  }
  if (!isValidId(id)) {
    ctx.addSys(INVALID_ID_MSG, "error");
    return { handled: true };
  }
  // Destructive actions confirm in chat, not a browser popup — the prompt and
  // the outcome both stay visible in the scrollback.
  if (ctx.args[1]?.toLowerCase() !== "confirm") {
    ctx.addSys(
      `⚠️ This archives need ${id} — it comes off the board but stays in your records.\nType /need-close ${id} confirm to go ahead.`,
      "info"
    );
    return { handled: true };
  }
  try {
    await apiPatch(`/api/v1/needs/${id}`, { status: "archived" });
    ctx.addSys(`✅ Need ${id} archived.`, "success");
  } catch (err) {
    ctx.addSys(friendlyError(err, "Failed to archive need."), "error");
  }
  return { handled: true };
}

export async function handleNeedDelete(ctx: HandlerContext): Promise<HandlerResult> {
  const id = ctx.args[0];
  if (!id) {
    ctx.addSys("Usage: /need-delete <need-id>", "error");
    return { handled: true };
  }
  if (!isValidId(id)) {
    ctx.addSys(INVALID_ID_MSG, "error");
    return { handled: true };
  }
  if (ctx.args[1]?.toLowerCase() !== "confirm") {
    ctx.addSys(
      `⚠️ This permanently deletes need ${id}. Type /need-delete ${id} confirm to go ahead.`,
      "info"
    );
    return { handled: true };
  }
  try {
    await apiDelete(`/api/v1/needs/${id}`);
    ctx.addSys(`✅ Need ${id} deleted.`, "success");
  } catch (err) {
    ctx.addSys(friendlyError(err, "Failed to delete need."), "error");
  }
  return { handled: true };
}

export async function handleContracts(ctx: HandlerContext): Promise<HandlerResult> {
  const filter = ctx.args[0]?.toLowerCase();
  if (filter && !["active", "completed", "cancelled"].includes(filter)) {
    ctx.addSys("Usage: /contracts [active|completed|cancelled]", "error");
    return { handled: true };
  }
  try {
    // contracts/mine ignores query params — filter client-side.
    const data = await apiGet<ApiContract[]>("/api/v1/contracts/mine");
    let contracts = asKeyedArray<ApiContract>(data, "contracts");
    if (filter) {
      contracts = contracts.filter((c) => c.status === filter);
    }
    if (!contracts.length) {
      ctx.addSys(
        filter ? `No ${filter} contracts found.` : "No contracts yet. Accept a need to start one!",
        "info"
      );
      return { handled: true };
    }
    const rows = contracts
      .slice(0, 15)
      .map((c) => [
        shortId(c.id),
        truncate(c.need?.title || "—", 30),
        fmtStatus(c.status),
        c.partyA?.fullName || "—",
        c.partyB?.fullName || "—",
      ]);
    ctx.addSys(
      `📜 Your Contracts${filter ? ` (${filter})` : ""} (${contracts.length})\n` +
        fmtTable(["ID", "Need", "Status", "Party A", "Party B"], rows) +
        `\n\n💡 /contract <id> for details  |  /sign <id>  |  /complete <id>`,
      "info"
    );
  } catch (err) {
    ctx.addSys(friendlyError(err, "Couldn't load contracts."), "error");
  }
  return { handled: true };
}

export async function handleContract(ctx: HandlerContext): Promise<HandlerResult> {
  let id = ctx.args[0];
  if (!id) {
    const last = ctx.session.lastViewed?.contractId;
    if (last) {
      id = last;
      ctx.addSys(`📎 Re-opening last viewed contract (${shortId(id)})...`, "info");
    } else {
      ctx.addSys(
        `Usage: /contract <id>\n\n` +
          `💡 List your contracts with /contracts, then just type /contract to re-open the last one you viewed.`,
        "error"
      );
      return { handled: true };
    }
  }
  if (!/^[a-f0-9-]{4,36}$/i.test(id)) {
    ctx.addSys(
      `Invalid contract ID. Use a full ID or the short prefix from /contracts tables.\n` +
        `💡 Use /contracts to browse, or /contract with no argument to re-open the last one you viewed.`,
      "error"
    );
    return { handled: true };
  }
  ctx.router.push(`/contracts/${id}`);
  ctx.setSession({ ...ctx.session, lastViewed: { ...ctx.session.lastViewed, contractId: id } });
  ctx.addSys(`Opening contract ${shortId(id)}...`, "info");
  return { handled: true };
}

export async function handleSign(ctx: HandlerContext): Promise<HandlerResult> {
  const id = ctx.args[0];
  // Strip surrounding quotes so /sign <id> "Jane Citizen" signs as Jane Citizen
  const signature =
    ctx.args
      .slice(1)
      .join(" ")
      .replace(/^(['"])([\s\S]*)\1$/, "$2") || undefined;
  if (!id) {
    ctx.addSys("Usage: /sign <contract-id> [signature]", "error");
    return { handled: true };
  }
  if (!isValidId(id)) {
    ctx.addSys(INVALID_ID_MSG, "error");
    return { handled: true };
  }
  if (signature && (signature.length < 2 || signature.length > 200)) {
    ctx.addSys("❌ Signature must be 2–200 characters.", "error");
    return { handled: true };
  }
  try {
    await apiPost(`/api/v1/contracts/${id}/sign`, signature ? { signature } : undefined);
    const contract = await apiGet<{ contract?: ContractDetail } & ContractDetail>(
      `/api/v1/contracts/${id}`
    );
    const c = contract.contract ?? contract;
    const isPartyA = c.partyAId === ctx.myProfile?.id;
    ctx.addSys(
      getCelebrationBanner("Contract Signed! ✅") +
        "\n\n" +
        contractPipeline(
          c.status,
          isPartyA,
          c.partyASignedAt != null,
          c.partyBSignedAt != null,
          c.aMarkedComplete,
          c.bMarkedComplete
        ),
      "success"
    );
  } catch (err) {
    ctx.addSys(friendlyError(err, "Failed to sign contract."), "error");
  }
  return { handled: true };
}

export async function handleComplete(ctx: HandlerContext): Promise<HandlerResult> {
  const id = ctx.args[0];
  if (!id) {
    ctx.addSys("Usage: /complete <contract-or-deal-id>", "error");
    return { handled: true };
  }
  if (!isValidId(id)) {
    ctx.addSys(INVALID_ID_MSG, "error");
    return { handled: true };
  }
  try {
    await completeDeal(ctx, id);
  } catch (err) {
    ctx.addSys(friendlyError(err, "Failed to complete contract."), "error");
  }
  return { handled: true };
}

export async function handleCancel(ctx: HandlerContext): Promise<HandlerResult> {
  const id = ctx.args[0];
  const reason = ctx.args.slice(1).join(" ") || "Cancelled via Relay";
  if (!id) {
    ctx.addSys("Usage: /cancel <contract-id> [reason]", "error");
    return { handled: true };
  }
  if (!isValidId(id)) {
    ctx.addSys(INVALID_ID_MSG, "error");
    return { handled: true };
  }
  if (reason.length > 500) {
    ctx.addSys("❌ Reason must be under 500 characters.", "error");
    return { handled: true };
  }
  try {
    await apiPost(`/api/v1/contracts/${id}/cancel`, { cancelReason: reason });
    ctx.addSys("✅ Contract cancelled.", "success");
  } catch (err) {
    ctx.addSys(friendlyError(err, "Failed to cancel contract."), "error");
  }
  return { handled: true };
}

export async function handleRequestCancel(ctx: HandlerContext): Promise<HandlerResult> {
  const id = ctx.args[0];
  const reason = ctx.args.slice(1).join(" ") || "Cancel request via Relay";
  if (!id) {
    ctx.addSys("Usage: /request-cancel <contract-id> [reason]", "error");
    return { handled: true };
  }
  if (!isValidId(id)) {
    ctx.addSys(INVALID_ID_MSG, "error");
    return { handled: true };
  }
  if (reason.length > 500) {
    ctx.addSys("❌ Reason must be under 500 characters.", "error");
    return { handled: true };
  }
  try {
    await apiPost(`/api/v1/contracts/${id}/request-cancel`, { reason });
    ctx.addSys("✅ Cancellation requested. The other party will be notified.", "success");
  } catch (err) {
    ctx.addSys(friendlyError(err, "Failed to request cancel."), "error");
  }
  return { handled: true };
}

export async function handleRespondCancel(ctx: HandlerContext): Promise<HandlerResult> {
  const id = ctx.args[0];
  const action = ctx.args[1]?.toLowerCase();
  const agree =
    action === "approve" || action === "agree"
      ? true
      : action === "reject" || action === "decline"
        ? false
        : null;
  if (!id || agree === null) {
    ctx.addSys("Usage: /respond-cancel <contract-id> agree|decline", "error");
    return { handled: true };
  }
  if (!isValidId(id)) {
    ctx.addSys(INVALID_ID_MSG, "error");
    return { handled: true };
  }
  try {
    await apiPost(`/api/v1/contracts/${id}/respond-cancel`, { agree });
    ctx.addSys(`✅ Cancellation ${agree ? "approved" : "rejected"}.`, "success");
  } catch (err) {
    ctx.addSys(friendlyError(err, "Failed to respond."), "error");
  }
  return { handled: true };
}

export async function handleRemind(ctx: HandlerContext): Promise<HandlerResult> {
  const id = ctx.args[0];
  if (!id) {
    ctx.addSys("Usage: /remind <contract-id>", "error");
    return { handled: true };
  }
  if (!isValidId(id)) {
    ctx.addSys(INVALID_ID_MSG, "error");
    return { handled: true };
  }
  try {
    await apiPost(`/api/v1/contracts/${id}/remind-sign`);
    ctx.addSys("✅ Reminder sent.", "success");
  } catch (err) {
    ctx.addSys(friendlyError(err, "Failed to send reminder."), "error");
  }
  return { handled: true };
}

export async function handleTerms(ctx: HandlerContext): Promise<HandlerResult> {
  const action = ctx.args[0]?.toLowerCase();
  if (action === "submit") {
    const id = ctx.args[1];
    if (!id) {
      ctx.addSys("Usage: /terms submit <contract-id>", "error");
      return { handled: true };
    }
    if (!isValidId(id)) {
      ctx.addSys(INVALID_ID_MSG, "error");
      return { handled: true };
    }
    try {
      await apiPatch(`/api/v1/contracts/${id}`, { submitTerms: true });
      ctx.addSys("✅ Terms submitted.", "success");
    } catch (err) {
      ctx.addSys(friendlyError(err, "Failed to submit terms."), "error");
    }
    return { handled: true };
  }
  if (action === "agree") {
    const id = ctx.args[1];
    if (!id) {
      ctx.addSys("Usage: /terms agree <contract-id>", "error");
      return { handled: true };
    }
    if (!isValidId(id)) {
      ctx.addSys(INVALID_ID_MSG, "error");
      return { handled: true };
    }
    try {
      // updatedAt drives the server's TERMS_CHANGED race check.
      const data = await apiGet<{ contract?: ContractDetail } & ContractDetail>(
        `/api/v1/contracts/${id}`
      );
      const c = data.contract ?? data;
      await apiPatch(`/api/v1/contracts/${c.id}`, { agree: true, updatedAt: c.updatedAt });
      ctx.addSys("✅ Terms agreed.", "success");
    } catch (err) {
      ctx.addSys(friendlyError(err, "Failed to agree to terms."), "error");
    }
    return { handled: true };
  }
  const id = ctx.args[0];
  const text = ctx.args.slice(1).join(" ");
  if (!id || !text) {
    ctx.addSys("Usage: /terms <contract-id> <terms text> OR /terms submit|agree <id>", "error");
    return { handled: true };
  }
  if (!isValidId(id)) {
    ctx.addSys(INVALID_ID_MSG, "error");
    return { handled: true };
  }
  if (text.length > 5000) {
    ctx.addSys("❌ Terms text must be under 5000 characters.", "error");
    return { handled: true };
  }
  try {
    // Proposals write the caller's own party field — the shared legacy `terms`
    // JSON resets every signature and is invisible on the web.
    const data = await apiGet<{ contract?: ContractDetail } & ContractDetail>(
      `/api/v1/contracts/${id}`
    );
    const c = data.contract ?? data;
    const isPartyA = c.partyAId === ctx.myProfile?.id;
    await apiPatch(
      `/api/v1/contracts/${c.id}`,
      isPartyA ? { partyATerms: text } : { partyBTerms: text }
    );
    ctx.addSys("✅ Terms proposed.", "success");
  } catch (err) {
    ctx.addSys(friendlyError(err, "Failed to propose terms."), "error");
  }
  return { handled: true };
}

export async function handleEscalate(ctx: HandlerContext): Promise<HandlerResult> {
  const id = ctx.args[0];
  if (!id) {
    ctx.addSys("Usage: /escalate <contract-id>", "error");
    return { handled: true };
  }
  if (!isValidId(id)) {
    ctx.addSys(INVALID_ID_MSG, "error");
    return { handled: true };
  }
  try {
    await apiPost(`/api/v1/contracts/${id}/escalate-cancel`);
    ctx.addSys("🛡️ Contract escalated to dispute resolution. An admin will review.", "success");
  } catch (err) {
    ctx.addSys(friendlyError(err, "Failed to escalate."), "error");
  }
  return { handled: true };
}

export async function handleReviews(ctx: HandlerContext): Promise<HandlerResult> {
  const p = ctx.myProfile;
  ctx.addSys(
    `⭐ Your Reputation\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
      `   Rating:    ${fmtRating(p?.ratingAvg, p?.ratingCount)}\n` +
      `   Jobs Done: ${p?.jobsCompleted ?? 0}\n\n` +
      `💡 /review <contract-id> <rating 1-10> [comment] to leave a review`,
    "info"
  );
  return { handled: true };
}

export async function handleReview(ctx: HandlerContext): Promise<HandlerResult> {
  const id = ctx.args[0];
  const rating = parseInt(ctx.args[1] || "0", 10);
  const comment = ctx.args.slice(2).join(" ");
  if (id && (!rating || rating < 1 || rating > 10)) {
    ctx.addSys("Usage: /review <contract-or-acceptance-id> <rating 1-10> [comment]", "error");
    return { handled: true };
  }
  if (comment.length > 2000) {
    ctx.addSys("❌ Comment must be under 2000 characters.", "error");
    return { handled: true };
  }
  if (!id) {
    // Start review wizard if no args provided
    const [contractsData, acceptancesData] = await Promise.all([
      apiGet<ApiContract[]>("/api/v1/contracts/mine").then((d) =>
        asKeyedArray<ApiContract>(d, "contracts")
      ),
      apiGet<ApiAcceptance[]>("/api/v1/acceptances/mine").then((d) =>
        asKeyedArray<MineAcceptance>(d, "acceptances")
      ),
    ]);
    const completedContracts = contractsData.filter((c) => c.status === "completed");
    // Only completed deals can be reviewed — the API refuses anything else.
    const completedAcceptances = acceptancesData.filter((a) => a.status === "completed");
    const choices = [
      ...completedContracts.map((c) => ({
        value: c.id,
        label: `Contract: ${c.need?.title || c.id.slice(0, 8)}`,
      })),
      ...completedAcceptances.map((a) => ({
        value: a.id,
        label: `Acceptance: ${a.need?.title || a.id.slice(0, 8)}`,
      })),
    ];
    if (choices.length === 0) {
      ctx.addSys("No completed deals to review yet. Complete a deal first!", "info");
      return { handled: true };
    }
    const wizard = createReviewWizard(choices);
    ctx.setWizard(wizard);
    ctx.addSys(wizard.prompt, "info");
    return { handled: true };
  }
  try {
    const [contracts, acceptances] = await Promise.all([
      apiGet<ApiContract[]>("/api/v1/contracts/mine").then((d) =>
        asKeyedArray<ApiContract>(d, "contracts")
      ),
      apiGet<ApiAcceptance[]>("/api/v1/acceptances/mine").then((d) =>
        asKeyedArray<MineAcceptance>(d, "acceptances")
      ),
    ]);
    const contract =
      contracts.find((c) => c.id === id) ??
      (() => {
        const matches = contracts.filter((c) => c.id.startsWith(id));
        return matches.length === 1 ? matches[0] : undefined;
      })();
    if (contract) {
      const isPartyA = contract.partyAId === ctx.myProfile?.id;
      const receiverId = isPartyA ? contract.partyBId : contract.partyAId;
      await apiPost("/api/v1/reviews", { contractId: contract.id, receiverId, rating, comment });
      ctx.addSys("✅ Review submitted!", "success");
      ctx.setSession(addXp(ctx.session, "leave_review"));
      return { handled: true };
    }
    const acceptance =
      acceptances.find((a) => a.id === id) ??
      (() => {
        const matches = acceptances.filter((a) => a.id.startsWith(id));
        return matches.length === 1 ? matches[0] : undefined;
      })();
    if (acceptance) {
      // Poster-side rows arrive flagged asPoster; older rows only carry the
      // fulfiller's userId, so fall back to fetching the need for its posterId.
      let posterId = acceptance.need?.posterId;
      if (!posterId) {
        const needData = await apiGet<{ need?: ApiNeed } & ApiNeed>(
          `/api/v1/needs/${acceptance.need?.id || acceptance.id}`
        );
        posterId = (needData.need ?? needData).posterId;
      }
      const callerId = ctx.myProfile?.id;
      const isPosterSide =
        acceptance.asPoster === true ||
        (!!posterId && posterId === callerId && acceptance.userId !== callerId);
      const receiverId = isPosterSide ? acceptance.userId : posterId;
      if (!receiverId) {
        ctx.addSys("Could not determine who to review for that deal.", "error");
        return { handled: true };
      }
      await apiPost("/api/v1/reviews", {
        acceptanceId: acceptance.id,
        receiverId,
        rating,
        comment,
      });
      ctx.addSys("✅ Review submitted!", "success");
      ctx.setSession(addXp(ctx.session, "leave_review"));
      return { handled: true };
    }
    ctx.addSys("No completed contract or deal found with that ID.", "error");
  } catch (err) {
    ctx.addSys(friendlyError(err, "Failed to submit review."), "error");
  }
  return { handled: true };
}

export async function handleNeedEdit(ctx: HandlerContext): Promise<HandlerResult> {
  const id = ctx.args[0];
  if (!id) {
    ctx.addSys("Usage: /need-edit <need-id>", "error");
    return { handled: true };
  }
  if (!isValidId(id)) {
    ctx.addSys(INVALID_ID_MSG, "error");
    return { handled: true };
  }
  try {
    const data = await apiGet<{ need?: ApiNeed } & ApiNeed>(`/api/v1/needs/${id}`);
    const need = data.need ?? data;
    if (!need) {
      ctx.addSys("Need not found.", "error");
      return { handled: true };
    }
    const wizard = createEditNeedWizard(need);
    ctx.setWizard(wizard);
    ctx.addSys(wizard.prompt, "info");
  } catch (err) {
    ctx.addSys(friendlyError(err, "Failed to load need for editing."), "error");
  }
  return { handled: true };
}

export async function handlePost(ctx: HandlerContext): Promise<HandlerResult> {
  // Pre-flight: posting requires a verified mobile — say so up front instead
  // of failing at wizard submit.
  if (ctx.myProfile && !ctx.myProfile.mobileVerified) {
    ctx.addSys(
      "📵 You need a verified mobile number before posting a need.\n" +
        "Verify it at /verify-mobile (or Dashboard → Settings), then run /post again.",
      "error"
    );
    return { handled: true };
  }
  const wizard = createWizard("post");
  ctx.setWizard(wizard);
  ctx.addSys(wizard.prompt, "info");
  return { handled: true };
}
