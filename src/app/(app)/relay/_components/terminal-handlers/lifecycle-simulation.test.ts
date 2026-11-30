/**
 * Lifecycle simulation — the full deal lifecycle driven through the REAL
 * dispatch layer (dispatchCommand) against a stateful in-memory mock server.
 *
 * The mock mirrors the real /api/v1 routes it stands in for (needs,
 * acceptances, contracts, reviews, profiles/me): same guard ordering, same
 * status transitions, the same server-side gamification awards as
 * src/lib/gamification.ts (post_need 50 / complete_deal 50 / leave_review 10,
 * idempotent per profile+action+refId, badges computed on read), and every
 * mutation body is validated with the REAL Zod schemas from src/lib/schemas —
 * a body the real API would 400 is recorded as a schema violation and fails
 * the test. The two acceptances routes declare their schemas inline (they are
 * not exported from src/lib/schemas), so the mock re-declares those verbatim
 * from the route source.
 *
 * Nothing persists: all state lives in Maps built fresh per test, fetch is a
 * stub with no network, and web storage is cleared in afterEach.
 */
import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { CENTRAL_COAST_SUBURBS, isValidCentralCoastSuburb } from "@/lib/data/central-coast-suburbs";
import {
  cancelContractSchema,
  createNeedSchema,
  createReviewSchema,
  patchContractSchema,
  requestCancelSchema,
  respondCancelSchema,
  signContractSchema,
} from "@/lib/schemas";

import { dispatchCommand } from "./dispatch";
import type { HandlerContext, MyProfile } from "./types";
import { parseCallOut } from "../terminal-agent";
import { loadSession, syncGamification } from "../terminal-session";
import type { TerminalSession, WizardData, WizardState } from "../terminal-session";
import { buildNeedSubmitBody, formatApiError } from "../terminal-submit";
import { advanceWizard, createCallOutWizard } from "../terminal-wizard";

// ─── Mock server ─────────────────────────────────────────────

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Mirrors the route-local schemas in src/app/api/v1/acceptances/route.ts and
// src/app/api/v1/acceptances/[id]/route.ts (declared inline there, not in
// src/lib/schemas — keep verbatim).
const acceptanceCreateSchema = z.object({
  needId: z.string().uuid(),
  message: z.string().max(1000).optional(),
});
const acceptanceUpdateSchema = z.object({
  status: z.enum(["accepted", "declined", "withdrawn", "selected", "removed"]),
});

interface MockProfile {
  id: string;
  userId: string;
  fullName: string;
  mobileVerified: boolean;
  isVerified: boolean;
  jobsCompleted: number;
  ratingAvg: number | null;
  ratingCount: number;
  businessRatingAvg: number | null;
  businessRatingCount: number;
  locationName: string | null;
  /** Server-owned XP mirror (Profile.xp). */
  xp: number;
  /** Idempotency anchor mirroring XpEvent's unique(profileId, action, refId). */
  xpEvents: Set<string>;
}

interface MockNeed {
  id: string;
  posterId: string;
  title: string;
  description: string;
  needCategory: string | null;
  offerType: string;
  offerDescription: string;
  offerValue: number | null;
  isLocal: boolean;
  locationName: string | null;
  destinationName: string | null;
  urgency: number;
  deadline: string | null;
  timeRange: string | null;
  requiredSkills: string[];
  requiresContract: boolean;
  postedAs: string;
  status: string;
  createdAt: string;
}

interface MockAcceptance {
  id: string;
  needId: string;
  userId: string;
  status: string;
  message: string | null;
  posterMarkedComplete: boolean;
  fulfillerMarkedComplete: boolean;
  createdAt: string;
  updatedAt: string;
}

interface MockContract {
  id: string;
  needId: string | null;
  acceptanceId: string | null;
  partyAId: string;
  partyBId: string;
  status: string;
  partyATerms: string | null;
  partyBTerms: string | null;
  partyASubmittedAt: string | null;
  partyBSubmittedAt: string | null;
  partyAAgreedAt: string | null;
  partyBAgreedAt: string | null;
  termsLockedAt: string | null;
  partyASignedAt: string | null;
  partyBSignedAt: string | null;
  aMarkedComplete: boolean;
  bMarkedComplete: boolean;
  cancelRequestedById: string | null;
  cancelRequestedAt: string | null;
  cancelResponse: string | null;
  cancelEscalatedAt: string | null;
  cancelReason: string | null;
  createdAt: string;
  updatedAt: string;
}

interface MockReview {
  id: string;
  contractId: string | null;
  acceptanceId: string | null;
  giverId: string;
  receiverId: string;
  rating: number;
  comment: string | null;
  receiverContext: string;
}

interface CapturedRequest {
  method: string;
  path: string;
  body?: unknown;
}

function jsonResponse(data: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
  } as Response;
}

function err(status: number, message: string): Response {
  return jsonResponse({ error: message }, status);
}

class MockServer {
  profiles = new Map<string, MockProfile>();
  needs = new Map<string, MockNeed>();
  acceptances = new Map<string, MockAcceptance>();
  contracts = new Map<string, MockContract>();
  reviews: MockReview[] = [];
  requests: CapturedRequest[] = [];
  /** Bodies that failed validation against the REAL schemas — must stay empty. */
  schemaViolations: string[] = [];
  /** Requests to routes this mock does not implement — must stay empty. */
  unexpectedCalls: string[] = [];

  private current: MockProfile | null = null;
  private seq = 0;
  private tick = 0;

  newId(): string {
    this.seq += 1;
    return `${String(this.seq).padStart(8, "0")}-0000-4000-8000-${String(this.seq).padStart(12, "0")}`;
  }

  private now(): string {
    this.tick += 1;
    return new Date(1_750_000_000_000 + this.tick * 1000).toISOString();
  }

  addProfile(fullName: string, userId: string): MockProfile {
    const profile: MockProfile = {
      id: this.newId(),
      userId,
      fullName,
      mobileVerified: true,
      isVerified: true,
      jobsCompleted: 0,
      ratingAvg: null,
      ratingCount: 0,
      businessRatingAvg: null,
      businessRatingCount: 0,
      locationName: "woy_woy_2256",
      xp: 0,
      xpEvents: new Set<string>(),
    };
    this.profiles.set(profile.id, profile);
    return profile;
  }

  /**
   * Mirror of src/lib/gamification.ts awardXp: idempotent per
   * (profile, action, refId) — re-marks and retries never double-pay.
   */
  private awardXp(
    p: MockProfile | undefined,
    action: "post_need" | "complete_deal" | "leave_review",
    refId: string,
    amount: number
  ): void {
    if (!p) return;
    const key = `${action}:${refId}`;
    if (p.xpEvents.has(key)) return;
    p.xpEvents.add(key);
    p.xp += amount;
  }

  /** Mirror of computeBadges in src/lib/gamification.ts (streak badges are Relay-local). */
  private badgesFor(p: MockProfile): string[] {
    const needsPosted = [...this.needs.values()].filter((n) => n.posterId === p.id).length;
    const reviewsReceived = this.reviews.filter((r) => r.receiverId === p.id).length;
    const badges: string[] = [];
    if (needsPosted >= 1) badges.push("🌱 Seedling");
    if (p.jobsCompleted >= 5) badges.push("🤝 Dealmaker");
    if (p.jobsCompleted >= 20) badges.push("🏆 Centurion");
    if (reviewsReceived >= 5) badges.push("⭐ Critic");
    if (p.ratingAvg && p.ratingAvg >= 9 && p.jobsCompleted >= 5) badges.push("🏅 Trusted");
    if (p.isVerified) badges.push("🛡️ Verified");
    return badges;
  }

  signIn(profileId: string): void {
    this.current = this.profiles.get(profileId) ?? null;
  }

  private resolve<T extends { id: string }>(map: Map<string, T>, idOrPrefix: string): T | null {
    const exact = map.get(idOrPrefix);
    if (exact) return exact;
    const matches = [...map.values()].filter((x) => x.id.startsWith(idOrPrefix));
    return matches.length === 1 ? matches[0] : null;
  }

  /** safeParse against a REAL schema; failures are recorded and answered 400. */
  private parseOr400<S extends z.ZodTypeAny>(
    schema: S,
    body: unknown,
    label: string
  ): { ok: true; data: z.infer<S> } | { ok: false; response: Response } {
    const parsed = schema.safeParse(body ?? {});
    if (!parsed.success) {
      this.schemaViolations.push(`${label}: ${JSON.stringify(parsed.error.issues)}`);
      return { ok: false, response: jsonResponse({ error: parsed.error.issues }, 400) };
    }
    return { ok: true, data: parsed.data };
  }

  private profileJson(p: MockProfile | undefined) {
    return { id: p?.id ?? null, fullName: p?.fullName ?? null, avatarUrl: null };
  }

  private acceptanceJson(a: MockAcceptance) {
    const need = this.needs.get(a.needId);
    return {
      ...a,
      user: this.profileJson(this.profiles.get(a.userId)),
      need: need ? { id: need.id, title: need.title, posterId: need.posterId } : null,
    };
  }

  private needJson(n: MockNeed, viewerId: string | null) {
    const all = [...this.acceptances.values()].filter((a) => a.needId === n.id);
    // Poster sees all acceptances; a signed-in non-poster sees only their own.
    const visible =
      viewerId === n.posterId
        ? all.filter((a) => a.status !== "removed")
        : viewerId
          ? all.filter((a) => a.userId === viewerId)
          : [];
    return {
      ...n,
      poster: this.profileJson(this.profiles.get(n.posterId)),
      _count: { acceptances: all.length },
      acceptances: visible.map((a) => this.acceptanceJson(a)),
    };
  }

  private contractJson(c: MockContract) {
    const need = c.needId ? this.needs.get(c.needId) : null;
    return {
      ...c,
      termsLocked: c.termsLockedAt != null,
      need: need ? { id: need.id, title: need.title } : null,
      partyA: this.profileJson(this.profiles.get(c.partyAId)),
      partyB: this.profileJson(this.profiles.get(c.partyBId)),
    };
  }

  async handle(input: string | URL | Request, init?: RequestInit): Promise<Response> {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const method = (init?.method ?? "GET").toUpperCase();
    const [path, query = ""] = url.split("?");
    const params = new URLSearchParams(query);
    const body: unknown = init?.body ? JSON.parse(String(init.body)) : undefined;
    this.requests.push({ method, path, body });
    const me = this.current;

    const seg = path.split("/").filter(Boolean); // ["api", "v1", ...]
    const resource = seg[2];
    const sub = seg[3];
    const action = seg[4];

    // ── Needs ──────────────────────────────────────────────
    if (resource === "needs") {
      if (!sub && method === "POST") {
        if (!me) return err(401, "Unauthorized");
        const parsed = this.parseOr400(createNeedSchema, body, "POST /api/v1/needs");
        if (!parsed.ok) return parsed.response;
        const data = parsed.data;
        if (data.allowUrgentContact && !me.mobileVerified) {
          return err(400, "Verify your mobile before offering direct urgent contact.");
        }
        if (!data.isLocal || !data.locationName || !isValidCentralCoastSuburb(data.locationName)) {
          return err(
            400,
            "Only Central Coast NSW locations are available during the trial period."
          );
        }
        const need: MockNeed = {
          id: this.newId(),
          posterId: me.id,
          title: data.title,
          description: data.description,
          needCategory: data.needCategory ?? null,
          offerType: data.offerType,
          offerDescription: data.offerDescription,
          offerValue: data.offerValue ?? null,
          isLocal: data.isLocal,
          locationName: data.locationName ?? null,
          destinationName: data.destinationName ?? null,
          urgency: data.urgency,
          deadline: data.deadline ?? null,
          timeRange: data.timeRange ?? null,
          requiredSkills: data.requiredSkills,
          requiresContract: data.requiresContract,
          postedAs: data.postedAs,
          status: "open",
          createdAt: this.now(),
        };
        this.needs.set(need.id, need);
        this.awardXp(me, "post_need", need.id, 50);
        return jsonResponse({ need: this.needJson(need, me.id) }, 201);
      }

      if (!sub && method === "GET") {
        // Public board — honors only q, skill, type, location, category, page, limit.
        let list = [...this.needs.values()].filter((n) => n.status === "open");
        const q = params.get("q")?.toLowerCase();
        if (q) {
          list = list.filter(
            (n) => n.title.toLowerCase().includes(q) || n.description.toLowerCase().includes(q)
          );
        }
        const skill = params.get("skill")?.toLowerCase();
        if (skill) {
          list = list.filter((n) => n.requiredSkills.some((s) => s.toLowerCase() === skill));
        }
        const type = params.get("type");
        if (type) list = list.filter((n) => n.offerType === type);
        const location = params.get("location");
        if (location) list = list.filter((n) => n.locationName === location);
        const category = params.get("category");
        if (category) list = list.filter((n) => n.needCategory === category);
        const page = Math.max(1, parseInt(params.get("page") || "1", 10) || 1);
        const limit = Math.min(50, Math.max(1, parseInt(params.get("limit") || "12", 10) || 12));
        const total = list.length;
        const paged = list.slice((page - 1) * limit, page * limit);
        return jsonResponse({
          needs: paged.map((n) => this.needJson(n, me?.id ?? null)),
          total,
        });
      }

      if (sub === "mine" && method === "GET") {
        if (!me) return err(401, "Unauthorized");
        const mine = [...this.needs.values()]
          .filter((n) => n.posterId === me.id)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map((n) => {
            const acc = [...this.acceptances.values()].filter((a) => a.needId === n.id);
            return {
              id: n.id,
              title: n.title,
              status: n.status,
              createdAt: n.createdAt,
              _count: { acceptances: acc.length, views: 0, watches: 0 },
              acceptances: acc.filter((a) => a.status === "accepted").map((a) => ({ id: a.id })),
            };
          });
        return jsonResponse(mine);
      }

      if (sub && sub !== "mine" && method === "GET") {
        const need = this.resolve(this.needs, sub);
        if (!need) return err(404, "Need not found");
        return jsonResponse({ need: this.needJson(need, me?.id ?? null) });
      }
    }

    // ── Acceptances ────────────────────────────────────────
    if (resource === "acceptances") {
      if (!me) return err(401, "Unauthorized");

      if (!sub && method === "POST") {
        const raw = (body ?? {}) as { needId?: unknown; message?: unknown };
        // The real route resolves unique id prefixes before schema validation.
        if (typeof raw.needId === "string" && !UUID_RE.test(raw.needId)) {
          const resolved = this.resolve(this.needs, raw.needId);
          if (!resolved) return err(404, "Need not found");
          raw.needId = resolved.id;
        }
        const parsed = this.parseOr400(acceptanceCreateSchema, raw, "POST /api/v1/acceptances");
        if (!parsed.ok) return parsed.response;
        const need = this.needs.get(parsed.data.needId);
        if (!need) return err(404, "Need not found");
        if (need.status !== "open") return err(400, "Need is not open");
        if (need.posterId === me.id) return err(400, "Cannot accept your own need");
        const existing = [...this.acceptances.values()].find(
          (a) => a.needId === need.id && a.userId === me.id
        );
        if (existing) return err(400, "You have already expressed interest in this need");
        const acceptance: MockAcceptance = {
          id: this.newId(),
          needId: need.id,
          userId: me.id,
          status: "pending",
          message: parsed.data.message ?? null,
          posterMarkedComplete: false,
          fulfillerMarkedComplete: false,
          createdAt: this.now(),
          updatedAt: this.now(),
        };
        this.acceptances.set(acceptance.id, acceptance);
        return jsonResponse({ acceptance: this.acceptanceJson(acceptance) }, 201);
      }

      if (sub === "mine" && method === "GET") {
        const rows = [...this.acceptances.values()]
          .filter(
            (a) =>
              a.userId === me.id ||
              (a.status === "completed" && this.needs.get(a.needId)?.posterId === me.id)
          )
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return jsonResponse(
          rows.map((a) => ({ ...this.acceptanceJson(a), asPoster: a.userId !== me.id }))
        );
      }

      if (sub && sub !== "mine" && !action && method === "PATCH") {
        const parsed = this.parseOr400(
          acceptanceUpdateSchema,
          body,
          "PATCH /api/v1/acceptances/[id]"
        );
        if (!parsed.ok) return parsed.response;
        const { status } = parsed.data;
        const acceptance = this.resolve(this.acceptances, sub);
        if (!acceptance) return err(404, "Acceptance not found");
        const need = this.needs.get(acceptance.needId);
        if (!need) return err(404, "Need not found");
        const isPoster = need.posterId === me.id;
        const isCreator = acceptance.userId === me.id;

        if (status === "withdrawn" && !isCreator) return err(403, "Forbidden");
        if (status === "withdrawn" && acceptance.status === "selected") {
          return err(400, "Cannot withdraw after contract formation. Cancel the contract instead.");
        }
        if (
          (status === "accepted" ||
            status === "declined" ||
            status === "selected" ||
            status === "removed") &&
          !isPoster
        ) {
          return err(403, "Forbidden");
        }
        if (status === "removed" && acceptance.status === "selected") {
          return err(400, "Cannot remove after contract formation. Cancel the contract instead.");
        }

        if (status === "selected") {
          if (!need.requiresContract) {
            return err(400, "This post does not require a formal contract.");
          }
          const existingContract = [...this.contracts.values()].find(
            (c) => c.acceptanceId === acceptance.id
          );
          if (existingContract && existingContract.status !== "cancelled") {
            return err(
              409,
              "A contract already exists for this acceptance. Cancel it first to form a new one."
            );
          }
          // createContractFromAcceptance guards:
          if (acceptance.status !== "accepted") {
            return err(400, "Acceptance must be accepted before forming a contract");
          }
          const liveOnNeed = [...this.contracts.values()].find(
            (c) => c.needId === need.id && c.status !== "cancelled"
          );
          if (liveOnNeed) return err(409, "This need already has a contract in progress");
          const contract: MockContract = {
            id: this.newId(),
            needId: need.id,
            acceptanceId: acceptance.id,
            partyAId: need.posterId,
            partyBId: acceptance.userId,
            status: "draft",
            partyATerms: `Need: ${need.title}\nDeadline: not specified\nLocation: ${need.locationName ?? "not specified"}`,
            partyBTerms: null,
            partyASubmittedAt: null,
            partyBSubmittedAt: null,
            partyAAgreedAt: null,
            partyBAgreedAt: null,
            termsLockedAt: null,
            partyASignedAt: null,
            partyBSignedAt: null,
            aMarkedComplete: false,
            bMarkedComplete: false,
            cancelRequestedById: null,
            cancelRequestedAt: null,
            cancelResponse: null,
            cancelEscalatedAt: null,
            cancelReason: null,
            createdAt: this.now(),
            updatedAt: this.now(),
          };
          this.contracts.set(contract.id, contract);
          acceptance.status = "selected";
          acceptance.updatedAt = this.now();
          return jsonResponse({
            acceptance: this.acceptanceJson(acceptance),
            contract: this.contractJson(contract),
          });
        }

        if (status === "accepted") {
          if (!need.requiresContract) {
            const otherAccepted = [...this.acceptances.values()].find(
              (a) => a.needId === need.id && a.status === "accepted" && a.id !== acceptance.id
            );
            if (otherAccepted) {
              return err(
                409,
                "This need already has an accepted offer. Remove or complete it before accepting another."
              );
            }
          }
          acceptance.status = "accepted";
          acceptance.updatedAt = this.now();
          if (need.requiresContract) {
            need.status = "negotiating";
          } else {
            need.status = "active";
            for (const a of this.acceptances.values()) {
              if (
                a.needId === need.id &&
                a.id !== acceptance.id &&
                (a.status === "pending" || a.status === "accepted")
              ) {
                a.status = "declined";
                a.updatedAt = this.now();
              }
            }
          }
          return jsonResponse({ acceptance: this.acceptanceJson(acceptance) });
        }

        // declined / withdrawn / removed
        acceptance.status = status;
        acceptance.updatedAt = this.now();
        return jsonResponse({ acceptance: this.acceptanceJson(acceptance) });
      }

      if (sub && sub !== "mine" && action === "complete" && method === "POST") {
        const acceptance = this.resolve(this.acceptances, sub);
        if (!acceptance) return err(404, "Acceptance not found");
        const need = this.needs.get(acceptance.needId);
        if (!need) return err(404, "Need not found");
        const isPoster = need.posterId === me.id;
        const isFulfiller = acceptance.userId === me.id;
        if (!isPoster && !isFulfiller) return err(403, "Forbidden");
        if (need.requiresContract) {
          return err(
            400,
            "This need requires a contract. Use the contract completion flow instead."
          );
        }
        if (acceptance.status !== "accepted") {
          return err(400, "Acceptance must be in 'accepted' status to mark complete");
        }
        if (isPoster && acceptance.posterMarkedComplete) return err(400, "Already marked complete");
        if (isFulfiller && acceptance.fulfillerMarkedComplete) {
          return err(400, "Already marked complete");
        }
        if (isPoster) acceptance.posterMarkedComplete = true;
        else acceptance.fulfillerMarkedComplete = true;
        acceptance.updatedAt = this.now();
        // Each party's +50 lands on their own mark (XpEvent unique per
        // profile/action/refId makes a re-mark a no-op).
        this.awardXp(me, "complete_deal", acceptance.id, 50);
        let bothComplete = false;
        if (acceptance.posterMarkedComplete && acceptance.fulfillerMarkedComplete) {
          bothComplete = true;
          acceptance.status = "completed";
          need.status = "completed";
          const poster = this.profiles.get(need.posterId);
          const fulfiller = this.profiles.get(acceptance.userId);
          if (poster) poster.jobsCompleted += 1;
          if (fulfiller) fulfiller.jobsCompleted += 1;
        }
        return jsonResponse({
          acceptance: this.acceptanceJson(acceptance),
          bothComplete,
        });
      }
    }

    // ── Contracts ──────────────────────────────────────────
    if (resource === "contracts") {
      if (!me) return err(401, "Unauthorized");

      if (sub === "mine" && method === "GET") {
        const mine = [...this.contracts.values()]
          .filter((c) => c.partyAId === me.id || c.partyBId === me.id)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return jsonResponse(mine.map((c) => this.contractJson(c)));
      }

      if (sub && sub !== "mine") {
        // The cancel-family routes validate the body BEFORE loading the
        // contract — mirror that ordering so schema 400s beat 404s.
        let cancelBody: unknown;
        if (method === "POST" && action === "cancel") {
          const p = this.parseOr400(
            cancelContractSchema,
            body ?? {},
            "POST /contracts/[id]/cancel"
          );
          if (!p.ok) return p.response;
          cancelBody = p.data;
        } else if (method === "POST" && action === "request-cancel") {
          const p = this.parseOr400(
            requestCancelSchema,
            body ?? {},
            "POST /contracts/[id]/request-cancel"
          );
          if (!p.ok) return p.response;
          cancelBody = p.data;
        } else if (method === "POST" && action === "respond-cancel") {
          const p = this.parseOr400(
            respondCancelSchema,
            body,
            "POST /contracts/[id]/respond-cancel"
          );
          if (!p.ok) return p.response;
          cancelBody = p.data;
        }
        const contract = this.resolve(this.contracts, sub);
        if (!contract) return err(404, "Contract not found");
        const isPartyA = contract.partyAId === me.id;
        const isPartyB = contract.partyBId === me.id;
        if (!isPartyA && !isPartyB) return err(403, "Forbidden");

        if (!action && method === "GET") {
          return jsonResponse({ contract: this.contractJson(contract) });
        }

        if (!action && method === "PATCH") {
          if (contract.status !== "draft" && contract.status !== "pending_terms") {
            return err(400, "Contract cannot be edited at this stage");
          }
          const parsed = this.parseOr400(patchContractSchema, body, "PATCH /api/v1/contracts/[id]");
          if (!parsed.ok) return parsed.response;
          const {
            terms,
            agree,
            submitTerms,
            updatedAt: clientUpdatedAt,
            partyATerms,
            partyBTerms,
            partyAUseMessageTerms,
            partyBUseMessageTerms,
          } = parsed.data;
          if (
            (isPartyA && (partyBTerms !== undefined || partyBUseMessageTerms !== undefined)) ||
            (isPartyB && (partyATerms !== undefined || partyAUseMessageTerms !== undefined))
          ) {
            return err(403, "You can only edit your own terms");
          }
          const termFieldsProvided = [
            terms,
            partyATerms,
            partyBTerms,
            partyAUseMessageTerms,
            partyBUseMessageTerms,
          ].some((v) => v !== undefined);

          if (termFieldsProvided) {
            if (contract.termsLockedAt) {
              return err(400, "Terms are locked. Unlock them to make changes.");
            }
            if (terms !== undefined) {
              /* legacy shared terms — accepted but not used by the terminal */
            }
            if (partyATerms !== undefined) contract.partyATerms = partyATerms;
            if (partyBTerms !== undefined) contract.partyBTerms = partyBTerms;
            contract.partyASubmittedAt = null;
            contract.partyBSubmittedAt = null;
            contract.partyAAgreedAt = null;
            contract.partyBAgreedAt = null;
            contract.termsLockedAt = null;
            contract.partyASignedAt = null;
            contract.partyBSignedAt = null;
            contract.status = "draft";
            contract.updatedAt = this.now();
            return jsonResponse({ contract: this.contractJson(contract) });
          }

          if (submitTerms) {
            if (contract.termsLockedAt) return err(400, "Terms are already locked");
            const ownTerms = isPartyA ? contract.partyATerms : contract.partyBTerms;
            if (!ownTerms?.trim()) {
              return err(400, "Write and save your terms before submitting them");
            }
            if (isPartyA) contract.partyASubmittedAt = this.now();
            else contract.partyBSubmittedAt = this.now();
            contract.partyAAgreedAt = null;
            contract.partyBAgreedAt = null;
            contract.updatedAt = this.now();
            return jsonResponse({ contract: this.contractJson(contract) });
          }

          if (agree) {
            if (contract.termsLockedAt) return err(400, "Terms are already locked");
            if (clientUpdatedAt && contract.updatedAt !== clientUpdatedAt) {
              return jsonResponse(
                {
                  error:
                    "Terms have been updated. Please review the latest terms before accepting.",
                  code: "TERMS_CHANGED",
                },
                409
              );
            }
            if (!contract.partyASubmittedAt || !contract.partyBSubmittedAt) {
              return jsonResponse(
                {
                  error: "Both parties must submit their terms before accepting.",
                  code: "NOT_READY_FOR_REVIEW",
                },
                400
              );
            }
            if (isPartyA) contract.partyAAgreedAt = this.now();
            else contract.partyBAgreedAt = this.now();
            if (contract.partyAAgreedAt && contract.partyBAgreedAt && !contract.termsLockedAt) {
              contract.termsLockedAt = this.now();
              contract.status = "pending_terms";
              const need = contract.needId ? this.needs.get(contract.needId) : null;
              if (need) {
                need.status = "contracted";
                for (const a of this.acceptances.values()) {
                  if (
                    a.needId === need.id &&
                    a.id !== contract.acceptanceId &&
                    (a.status === "pending" || a.status === "accepted")
                  ) {
                    a.status = "declined";
                    a.updatedAt = this.now();
                  }
                }
              }
            }
            contract.updatedAt = this.now();
            return jsonResponse({ contract: this.contractJson(contract) });
          }

          return jsonResponse({ contract: this.contractJson(contract) });
        }

        if (action === "sign" && method === "POST") {
          const parsed = this.parseOr400(
            signContractSchema,
            body ?? {},
            "POST /contracts/[id]/sign"
          );
          if (!parsed.ok) {
            return err(400, "Please type your full name to sign (2-200 characters)");
          }
          const normalise = (v: string) => v.trim().replace(/\s+/g, " ").toLowerCase();
          if (normalise(parsed.data.signature) !== normalise(me.fullName)) {
            return err(400, "Type the full name on your profile exactly as shown to sign");
          }
          if (!contract.termsLockedAt) {
            return err(400, "Terms must be agreed and locked before signing");
          }
          if (contract.status !== "draft" && contract.status !== "pending_terms") {
            return err(400, "Contract cannot be signed at this stage");
          }
          if (isPartyA && contract.partyASignedAt) return err(400, "Already signed");
          if (isPartyB && contract.partyBSignedAt) return err(400, "Already signed");
          if (isPartyA) contract.partyASignedAt = this.now();
          else contract.partyBSignedAt = this.now();
          if (
            contract.partyASignedAt &&
            contract.partyBSignedAt &&
            (contract.status as string) !== "active"
          ) {
            contract.status = "active";
            const need = contract.needId ? this.needs.get(contract.needId) : null;
            if (need) need.status = "active";
          }
          contract.updatedAt = this.now();
          return jsonResponse({ contract: this.contractJson(contract) });
        }

        if (action === "complete" && method === "POST") {
          if (contract.status !== "active" && contract.status !== "pending_completion") {
            return err(400, "Contract is not active");
          }
          if (isPartyA && contract.aMarkedComplete) return err(400, "Already marked complete");
          if (isPartyB && contract.bMarkedComplete) return err(400, "Already marked complete");
          if (isPartyA) contract.aMarkedComplete = true;
          else contract.bMarkedComplete = true;
          contract.status = "pending_completion";
          // Each party's +50 lands on their own mark (XpEvent unique per
          // profile/action/refId makes a re-mark a no-op).
          this.awardXp(me, "complete_deal", contract.id, 50);
          if (contract.aMarkedComplete && contract.bMarkedComplete) {
            contract.status = "completed";
            const need = contract.needId ? this.needs.get(contract.needId) : null;
            if (need) need.status = "completed";
            const a = this.profiles.get(contract.partyAId);
            const b = this.profiles.get(contract.partyBId);
            if (a) a.jobsCompleted += 1;
            if (b) b.jobsCompleted += 1;
          }
          contract.updatedAt = this.now();
          return jsonResponse({ contract: this.contractJson(contract) });
        }

        if (action === "cancel" && method === "POST") {
          const { cancelReason } = cancelBody as z.infer<typeof cancelContractSchema>;
          if (
            contract.status !== "draft" &&
            contract.status !== "pending_terms" &&
            contract.status !== "active"
          ) {
            return err(400, "Contract cannot be cancelled at this stage");
          }
          if (contract.termsLockedAt) {
            return err(
              400,
              "This contract requires mutual consent to cancel. Please request cancellation instead."
            );
          }
          contract.status = "cancelled";
          contract.cancelReason = cancelReason ?? null;
          const need = contract.needId ? this.needs.get(contract.needId) : null;
          if (need && ["negotiating", "contracted", "active", "open"].includes(need.status)) {
            need.status = "archived";
          }
          if (contract.acceptanceId) {
            const acceptance = this.acceptances.get(contract.acceptanceId);
            if (acceptance) {
              acceptance.status = "accepted";
              acceptance.updatedAt = this.now();
            }
          }
          if (contract.needId) {
            for (const a of this.acceptances.values()) {
              if (
                a.needId === contract.needId &&
                a.status === "declined" &&
                a.updatedAt >= contract.createdAt
              ) {
                a.status = "pending";
                a.updatedAt = this.now();
              }
            }
          }
          contract.updatedAt = this.now();
          return jsonResponse({ contract: this.contractJson(contract) });
        }

        if (action === "request-cancel" && method === "POST") {
          const { reason } = cancelBody as z.infer<typeof requestCancelSchema>;
          if (contract.status !== "pending_terms" && contract.status !== "active") {
            return err(400, "Cancellation requests can only be made after terms are locked.");
          }
          if (contract.cancelRequestedAt && !contract.cancelResponse) {
            return err(400, "A cancellation request is already pending.");
          }
          contract.cancelRequestedById = me.id;
          contract.cancelRequestedAt = this.now();
          contract.cancelResponse = null;
          contract.cancelEscalatedAt = null;
          contract.cancelReason = reason ?? null;
          contract.updatedAt = this.now();
          return jsonResponse({ contract: this.contractJson(contract) });
        }

        if (action === "respond-cancel" && method === "POST") {
          const { agree } = cancelBody as z.infer<typeof respondCancelSchema>;
          if (contract.cancelRequestedById === me.id) {
            return err(400, "You cannot respond to your own cancellation request.");
          }
          if (contract.status !== "pending_terms" && contract.status !== "active") {
            return err(400, "The contract is no longer in a cancellable stage.");
          }
          if (!contract.cancelRequestedAt || contract.cancelResponse) {
            return err(400, "No pending cancellation request to respond to.");
          }
          if (agree) {
            contract.status = "cancelled";
            contract.cancelResponse = "agreed";
            const need = contract.needId ? this.needs.get(contract.needId) : null;
            if (need && ["negotiating", "contracted", "active", "open"].includes(need.status)) {
              need.status = "archived";
            }
            if (contract.acceptanceId) {
              const acceptance = this.acceptances.get(contract.acceptanceId);
              if (acceptance) {
                acceptance.status = "accepted";
                acceptance.updatedAt = this.now();
              }
            }
          } else {
            contract.cancelResponse = "declined";
          }
          contract.updatedAt = this.now();
          return jsonResponse({ contract: this.contractJson(contract) });
        }

        if (action === "escalate-cancel" && method === "POST") {
          if (contract.cancelRequestedById !== me.id) {
            return err(403, "Only the party who requested cancellation can escalate.");
          }
          if (contract.status !== "pending_terms" && contract.status !== "active") {
            return err(400, "The contract is no longer in a cancellable stage.");
          }
          if (contract.cancelResponse !== "declined") {
            return err(
              400,
              "You can only escalate after the other party has declined your cancellation request."
            );
          }
          if (contract.cancelEscalatedAt) {
            return err(400, "This cancellation has already been escalated to admin.");
          }
          contract.cancelEscalatedAt = this.now();
          contract.updatedAt = this.now();
          return jsonResponse({ contract: this.contractJson(contract) });
        }
      }
    }

    // ── Reviews ────────────────────────────────────────────
    if (resource === "reviews" && !sub && method === "POST") {
      if (!me) return err(401, "Unauthorized");
      const raw = (body ?? {}) as { contractId?: unknown; acceptanceId?: unknown };
      // The real route resolves unique id prefixes before schema validation.
      if (typeof raw.contractId === "string" && !UUID_RE.test(raw.contractId)) {
        raw.contractId = this.resolve(this.contracts, raw.contractId)?.id ?? null;
      }
      if (typeof raw.acceptanceId === "string" && !UUID_RE.test(raw.acceptanceId)) {
        raw.acceptanceId = this.resolve(this.acceptances, raw.acceptanceId)?.id ?? null;
      }
      const parsed = this.parseOr400(createReviewSchema, raw, "POST /api/v1/reviews");
      if (!parsed.ok) return parsed.response;
      const { contractId, acceptanceId, receiverId, rating, comment } = parsed.data;
      if (!contractId && !acceptanceId) {
        return err(400, "Either contractId or acceptanceId is required");
      }

      let review: MockReview;
      if (contractId) {
        const contract = this.contracts.get(contractId);
        if (!contract) return err(404, "Contract not found");
        if (contract.status !== "completed") {
          return err(400, "Contract must be completed before reviewing");
        }
        const isPartyA = contract.partyAId === me.id;
        const isPartyB = contract.partyBId === me.id;
        if (!isPartyA && !isPartyB) return err(403, "Forbidden");
        const otherPartyId = isPartyA ? contract.partyBId : contract.partyAId;
        if (receiverId !== otherPartyId) return err(400, "Invalid review recipient");
        const existing = this.reviews.find(
          (r) => r.giverId === me.id && r.contractId === contractId
        );
        if (existing) return err(400, "You have already reviewed this contract");
        review = {
          id: this.newId(),
          contractId,
          acceptanceId: null,
          giverId: me.id,
          receiverId,
          rating,
          comment: comment ?? null,
          receiverContext: "personal",
        };
      } else {
        const acceptance = this.acceptances.get(acceptanceId!);
        if (!acceptance) return err(404, "Acceptance not found");
        const need = this.needs.get(acceptance.needId);
        if (!need) return err(404, "Need not found");
        if (need.requiresContract) {
          return err(400, "This need requires a contract. Use contract review instead.");
        }
        if (acceptance.status !== "completed") {
          return err(400, "Deal must be completed before reviewing");
        }
        const isPoster = need.posterId === me.id;
        const isFulfiller = acceptance.userId === me.id;
        if (!isPoster && !isFulfiller) return err(403, "Forbidden");
        const otherPartyId = isPoster ? acceptance.userId : need.posterId;
        if (receiverId !== otherPartyId) return err(400, "Invalid review recipient");
        const existing = this.reviews.find(
          (r) => r.giverId === me.id && r.acceptanceId === acceptance.id
        );
        if (existing) return err(400, "You have already reviewed this deal");
        review = {
          id: this.newId(),
          contractId: null,
          acceptanceId: acceptance.id,
          giverId: me.id,
          receiverId,
          rating,
          comment: comment ?? null,
          receiverContext: "personal",
        };
      }
      this.reviews.push(review);
      this.awardXp(me, "leave_review", review.contractId ?? review.acceptanceId!, 10);
      // Recompute the receiver's personal reputation bucket, as the route does.
      const receiver = this.profiles.get(receiverId);
      if (receiver) {
        const personal = this.reviews.filter(
          (r) => r.receiverId === receiverId && r.receiverContext === "personal"
        );
        receiver.ratingCount = personal.length;
        receiver.ratingAvg =
          personal.length > 0
            ? personal.reduce((sum, r) => sum + r.rating, 0) / personal.length
            : 0;
      }
      return jsonResponse({ review }, 201);
    }

    // ── Profiles ───────────────────────────────────────────
    if (resource === "profiles" && sub === "me" && method === "GET") {
      if (!me) return err(401, "Unauthorized");
      // The real route returns the profile with server-owned xp and
      // computed badges (see src/lib/gamification.ts).
      return jsonResponse({ ...me, xp: me.xp, badges: this.badgesFor(me), reviewsReceived: [] });
    }

    this.unexpectedCalls.push(`${method} ${path}`);
    return err(404, `No mock route for ${method} ${path}`);
  }
}

// ─── Actor / driver ──────────────────────────────────────────

interface Actor {
  profile: MockProfile;
  session: TerminalSession;
  sys: { text: string; type?: "info" | "error" | "success" | "command" }[];
  wizard: WizardState | null;
  pushed: string[];
}

interface World {
  server: MockServer;
  poster: Actor;
  fulfiller: Actor;
  bystander: Actor;
  run: (actor: Actor, input: string) => Promise<void>;
}

function makeActor(server: MockServer, fullName: string, userId: string): Actor {
  const profile = server.addProfile(fullName, userId);
  return { profile, session: loadSession(userId), sys: [], wizard: null, pushed: [] };
}

/**
 * Mirror of terminal-client's refreshGamification: refetch profiles/me from
 * the mock server, sync the session's xp/badges mirror, celebrate new badges.
 */
async function refreshActorGamification(actor: Actor): Promise<void> {
  const res = await fetch("/api/v1/profiles/me");
  if (!res.ok) return;
  const profile = (await res.json()) as { xp: number; badges: string[] };
  const { session: synced, newBadges } = syncGamification(actor.session, profile);
  actor.session = synced;
  if (newBadges.length > 0) {
    actor.sys.push({
      text: `🏅 New badge${newBadges.length > 1 ? "s" : ""} earned: ${newBadges.join(" ")}`,
      type: "success",
    });
  }
}

function makeWorld(): World {
  const server = new MockServer();
  vi.stubGlobal(
    "fetch",
    vi.fn((input: string | URL | Request, init?: RequestInit) => server.handle(input, init))
  );
  const poster = makeActor(server, "Pat Poster", "user-poster");
  const fulfiller = makeActor(server, "Fred Fulfiller", "user-fulfiller");
  const bystander = makeActor(server, "Casey Curious", "user-bystander");

  function ctxFor(actor: Actor): HandlerContext {
    return {
      args: [],
      router: {
        push: (p: string) => {
          actor.pushed.push(p);
        },
      } as unknown as AppRouterInstance,
      myProfile: {
        id: actor.profile.id,
        fullName: actor.profile.fullName,
        avatarUrl: null,
        bio: null,
        isVerified: actor.profile.isVerified,
        mobileVerified: actor.profile.mobileVerified,
        ratingAvg: actor.profile.ratingAvg,
        ratingCount: actor.profile.ratingCount,
        jobsCompleted: actor.profile.jobsCompleted,
        locationName: actor.profile.locationName,
        skills: [],
        showInDirectory: true,
      } satisfies MyProfile,
      user: { id: actor.profile.userId },
      isAdmin: false,
      channels: [{ id: "ch1", name: "general" }] as unknown as HandlerContext["channels"],
      setActiveContext: vi.fn(),
      activeContext: { type: "channel", id: "ch1" } as unknown as HandlerContext["activeContext"],
      session: actor.session,
      setSession: (s: TerminalSession) => {
        actor.session = s;
      },
      refreshGamification: () => refreshActorGamification(actor),
      setMessages: vi.fn(),
      setSysMessages: vi.fn(),
      addSys: (text, type) => {
        actor.sys.push({ text, type });
      },
      onlineUsers: [],
      dmThreads: [],
      setWizard: (w: WizardState | null) => {
        actor.wizard = w;
      },
      setPendingChoices: vi.fn(),
      cmdHistory: [],
    };
  }

  async function run(actor: Actor, input: string): Promise<void> {
    const trimmed = input.trim().replace(/^\//, "");
    const [cmd, ...args] = trimmed.split(/\s+/);
    server.signIn(actor.profile.id);
    await dispatchCommand(cmd.toLowerCase(), args, ctxFor(actor));
  }

  return { server, poster, fulfiller, bystander, run };
}

// ─── Assertions & flow helpers ───────────────────────────────

function sysDump(actor: Actor): string {
  return actor.sys.map((m) => `[${m.type ?? "?"}] ${m.text}`).join("\n");
}

function expectSys(actor: Actor, needle: string, type?: string): string {
  const msg = [...actor.sys].reverse().find((m) => m.text.includes(needle));
  expect(
    msg,
    `expected a system message containing "${needle}" for ${actor.profile.fullName}, got:\n${sysDump(actor)}`
  ).toBeDefined();
  if (type) expect(msg!.type).toBe(type);
  return msg!.text;
}

function lastSys(actor: Actor): string {
  expect(actor.sys.length, `expected system output for ${actor.profile.fullName}`).toBeGreaterThan(
    0
  );
  return actor.sys[actor.sys.length - 1].text;
}

/** Extract the short id the terminal printed after a marker, e.g. "/select 0000000a". */
function printedId(text: string, marker: string): string {
  const re = new RegExp(`${marker} ([0-9a-f]{8})\\b`);
  const match = text.match(re);
  expect(match, `expected "${marker} <short-id>" in:\n${text}`).not.toBeNull();
  return match![1];
}

function shortOf(id: string): string {
  return id.slice(0, 8);
}

/** Drive an active wizard with answers until it completes; returns its data. */
function driveWizard(actor: Actor, answers: string[]): WizardData {
  let w = actor.wizard;
  expect(w, `expected an active wizard for ${actor.profile.fullName}`).not.toBeNull();
  for (const answer of answers) {
    const res = advanceWizard(w!, answer);
    expect(res.cancelled, "wizard was cancelled unexpectedly").toBe(false);
    w = res.state;
    if (res.done) return w.data;
  }
  throw new Error(
    `wizard did not complete after ${answers.length} answers; last prompt:\n${w!.prompt}`
  );
}

/**
 * Mirror of terminal-client's submitWizard for a finished post wizard: build
 * the body with the REAL buildNeedSubmitBody and POST it. On success the mock
 * API has awarded post_need server-side, so the actor resyncs its mirror from
 * profiles/me exactly like the client does.
 */
async function submitPostWizard(world: World, actor: Actor, data: WizardData): Promise<void> {
  const body = buildNeedSubmitBody("post", data);
  world.server.signIn(actor.profile.id);
  const res = await fetch("/api/v1/needs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = (await res.json()) as { need?: MockNeed };
  if (res.ok) {
    actor.sys.push({ text: "Need posted successfully! +50 XP", type: "success" });
    await refreshActorGamification(actor);
    expect(result.need?.id).toBeTruthy();
  } else {
    actor.sys.push({ text: formatApiError(result, "Failed to post need."), type: "error" });
  }
}

/** /post through dispatch, then the full detailed wizard (requiresContract: yes). */
async function postDetailedNeed(world: World, actor: Actor, title: string): Promise<MockNeed> {
  await world.run(actor, "/post");
  const data = driveWizard(actor, [
    "detailed", // postMode
    title, // title
    `${title} — the full story, with enough detail to satisfy the ten character minimum.`,
    "", // needValue (skip)
    "", // deadline (skip)
    "", // timeRange (skip)
    "", // availableDays (skip)
    "", // images (skip)
    "money", // offerType
    "", // needCategory (skip)
    "$80 cash on completion", // offerDescription
    "80", // offerValue
    "", // offerImages (skip)
    "", // requiredSkills (skip)
    "yes", // requiresContract
    "personal", // postedAs
    "Woy Woy", // locationName → stored as woy_woy_2256
    "/yes", // confirm at review
  ]);
  await submitPostWizard(world, actor, data);
  expectSys(actor, "Need posted successfully!", "success");
  const need = [...world.server.needs.values()].find((n) => n.title === title);
  expect(need, "need should exist in the mock store").toBeDefined();
  return need!;
}

/** /post through dispatch, then the quick wizard (free-form, no contract). */
async function postQuickNeed(world: World, actor: Actor, title: string): Promise<MockNeed> {
  await world.run(actor, "/post");
  const data = driveWizard(actor, [
    "quick", // postMode
    title, // title
    `${title} — the full story, with enough detail to satisfy the ten character minimum.`,
    "money", // offerType
    "$40 cash, happy to shout lunch too", // offerDescription
    "Gosford", // locationName → stored as gosford_2250
    "/yes", // confirm at review
  ]);
  await submitPostWizard(world, actor, data);
  expectSys(actor, "Need posted successfully!", "success");
  const need = [...world.server.needs.values()].find((n) => n.title === title);
  expect(need, "need should exist in the mock store").toBeDefined();
  return need!;
}

/** Fulfiller expresses interest; returns the acceptance. */
async function acceptNeed(world: World, actor: Actor, needId: string): Promise<MockAcceptance> {
  await world.run(actor, `/accept ${shortOf(needId)} happy to help, I have the tools`);
  expectSys(actor, "Interest expressed!", "success");
  const acceptance = [...world.server.acceptances.values()].find(
    (a) => a.needId === needId && a.userId === actor.profile.id
  );
  expect(acceptance, "acceptance should exist in the mock store").toBeDefined();
  return acceptance!;
}

/** Poster selects an interest via the id printed by /interests; returns the contract. */
async function selectInterest(
  world: World,
  poster: Actor,
  acceptanceId: string
): Promise<MockContract> {
  await world.run(poster, "/interests");
  const listText = lastSys(poster);
  expect(listText).toContain("Fred Fulfiller");
  const printed = printedId(listText, "/select");
  expect(printed).toBe(shortOf(acceptanceId));
  await world.run(poster, `/select ${printed}`);
  const contract = [...world.server.contracts.values()].find(
    (c) => c.acceptanceId === acceptanceId
  );
  expect(contract, "contract should exist in the mock store").toBeDefined();
  expectSys(poster, `Contract formed! ID: ${shortOf(contract!.id)}`, "success");
  return contract!;
}

/** Poster + fulfiller negotiate, submit, agree, and sign — contract ends active. */
async function negotiateAndSign(
  world: World,
  contractId: string,
  poster: Actor,
  fulfiller: Actor
): Promise<void> {
  const cid = shortOf(contractId);
  // Proposing terms resets BOTH parties' submissions (the API wipes them so a
  // counter-proposal must be re-reviewed), so the only working order is:
  // both propose → both submit → both agree.
  await world.run(
    poster,
    `/terms ${cid} I will pay $80 cash once the tap is fixed and leak-tested.`
  );
  expectSys(poster, "Terms proposed.", "success");
  await world.run(
    fulfiller,
    `/terms ${cid} I will supply the washer and guarantee the repair for 30 days.`
  );
  expectSys(fulfiller, "Terms proposed.", "success");
  await world.run(poster, `/terms submit ${cid}`);
  expectSys(poster, "Terms submitted.", "success");
  await world.run(fulfiller, `/terms submit ${cid}`);
  expectSys(fulfiller, "Terms submitted.", "success");
  await world.run(fulfiller, `/terms agree ${cid}`);
  expectSys(fulfiller, "Terms agreed.", "success");
  await world.run(poster, `/terms agree ${cid}`);
  expectSys(poster, "Terms agreed.", "success");

  const contract = world.server.contracts.get(contractId)!;
  expect(contract.termsLockedAt).not.toBeNull();
  expect(contract.status).toBe("pending_terms");
  expect(world.server.needs.get(contract.needId!)?.status).toBe("contracted");

  await world.run(poster, `/sign ${cid} "Pat Poster"`);
  expectSys(poster, "Contract Signed!", "success");
  await world.run(fulfiller, `/sign ${cid} "Fred Fulfiller"`);
  expectSys(fulfiller, "Contract Signed!", "success");
  expect(contract.status).toBe("active");
  expect(world.server.needs.get(contract.needId!)?.status).toBe("active");
}

/** Post → accept → select → negotiate → sign: a live active contract. */
async function formActiveContract(world: World): Promise<MockContract> {
  const need = await postDetailedNeed(world, world.poster, "Fix a leaking kitchen tap");
  const acceptance = await acceptNeed(world, world.fulfiller, need.id);
  const contract = await selectInterest(world, world.poster, acceptance.id);
  await negotiateAndSign(world, contract.id, world.poster, world.fulfiller);
  return world.server.contracts.get(contract.id)!;
}

// ─── Suite ───────────────────────────────────────────────────

describe("relay lifecycle simulation", () => {
  let world: World;

  beforeEach(() => {
    world = makeWorld();
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe("full contract lifecycle", () => {
    it("post → accept → select → terms → sign → complete → review, with printed ids chaining", async () => {
      const { server, poster, fulfiller, run } = world;

      // 1. Poster runs /post (dispatch) and completes the detailed wizard.
      const need = await postDetailedNeed(world, poster, "Fix a leaking kitchen tap");
      expect(need.status).toBe("open");
      expect(need.requiresContract).toBe(true);
      // The wizard transform stores the suburb in the API's formatted form.
      expect(need.locationName).toBe("woy_woy_2256");
      expect(poster.session.xp).toBe(50); // post_need

      // 2. The need is on the public board under the id the terminal prints.
      await run(fulfiller, "/needs");
      const board = lastSys(fulfiller);
      expect(board).toContain("Fix a leaking kitchen tap");
      expect(board).toContain(shortOf(need.id));

      // 3. Fulfiller accepts using the printed short id.
      const acceptance = await acceptNeed(world, fulfiller, need.id);
      expect(acceptance.status).toBe("pending");

      // 4. Poster sees the interest by name and selects it (two-step: accept
      //    then select, mirroring the web).
      const contract = await selectInterest(world, poster, acceptance.id);
      expect(contract.status).toBe("draft");
      expect(contract.partyAId).toBe(poster.profile.id);
      expect(contract.partyBId).toBe(fulfiller.profile.id);
      expect(server.needs.get(need.id)?.status).toBe("negotiating");
      expect(server.acceptances.get(acceptance.id)?.status).toBe("selected");

      // 5. Both parties negotiate terms, submit, and agree — terms lock.
      await negotiateAndSign(world, contract.id, poster, fulfiller);
      expect(contract.partyASignedAt).not.toBeNull();
      expect(contract.partyBSignedAt).not.toBeNull();

      // 6. Both complete. Each party earns complete_deal XP on their own mark.
      const cid = shortOf(contract.id);
      const posterXpBefore = poster.session.xp;
      await run(poster, `/complete ${cid}`);
      expectSys(poster, "Marked complete — waiting on them. +50 XP", "success");
      expect(poster.session.xp).toBe(posterXpBefore + 50); // own mark → XP
      expect(contract.status).toBe("pending_completion");

      const fulfillerXpBefore = fulfiller.session.xp;
      await run(fulfiller, `/complete ${cid}`);
      expectSys(fulfiller, "Deal Complete!", "success");
      expect(fulfiller.session.xp).toBe(fulfillerXpBefore + 50); // complete_deal
      expect(contract.status).toBe("completed");
      expect(server.needs.get(need.id)?.status).toBe("completed");
      expect(poster.profile.jobsCompleted).toBe(1);
      expect(fulfiller.profile.jobsCompleted).toBe(1);

      // Completing again is refused by the API and grants nothing.
      await run(fulfiller, `/complete ${cid}`);
      expectSys(fulfiller, "Contract is not active", "error");
      expect(fulfiller.session.xp).toBe(fulfillerXpBefore + 50);

      // 7. Both review (1-10 ratings); the receiver's aggregate updates.
      const fulfillerReviewXp = fulfiller.session.xp;
      await run(fulfiller, `/review ${cid} 9 Smooth deal, paid exactly as agreed`);
      expectSys(fulfiller, "Review submitted!", "success");
      expect(fulfiller.session.xp).toBe(fulfillerReviewXp + 10); // leave_review

      const posterReviewXp = poster.session.xp;
      await run(poster, `/review ${cid} 10 Brilliant work, the tap is perfect`);
      expectSys(poster, "Review submitted!", "success");
      expect(poster.session.xp).toBe(posterReviewXp + 10);

      expect(server.reviews).toHaveLength(2);
      expect(fulfiller.profile.ratingAvg).toBe(10);
      expect(fulfiller.profile.ratingCount).toBe(1);
      expect(poster.profile.ratingAvg).toBe(9);
      expect(poster.profile.ratingCount).toBe(1);

      // A duplicate review is refused by the API.
      await run(poster, `/review ${cid} 5 trying again`);
      expectSys(poster, "already reviewed", "error");
      expect(server.reviews).toHaveLength(2);

      // Every captured mutation body passed the REAL schemas, and nothing hit
      // an endpoint the real client would not call.
      expect(server.schemaViolations).toEqual([]);
      expect(server.unexpectedCalls).toEqual([]);
    });

    it("refuses a signature that is not the profile's full name", async () => {
      const { poster, fulfiller, run } = world;
      const need = await postDetailedNeed(world, poster, "Fix a leaking kitchen tap");
      const acceptance = await acceptNeed(world, fulfiller, need.id);
      const contract = await selectInterest(world, poster, acceptance.id);

      const cid = shortOf(contract.id);
      await run(poster, `/terms ${cid} Cash on completion.`);
      await run(fulfiller, `/terms ${cid} Parts included.`);
      await run(poster, `/terms submit ${cid}`);
      await run(fulfiller, `/terms submit ${cid}`);
      await run(poster, `/terms agree ${cid}`);
      await run(fulfiller, `/terms agree ${cid}`);
      expect(contract.termsLockedAt).not.toBeNull();

      await run(fulfiller, `/sign ${cid} "Not My Name"`);
      expectSys(fulfiller, "Type the full name on your profile exactly as shown", "error");
      expect(contract.partyBSignedAt).toBeNull();
      expect(contract.status).toBe("pending_terms");
    });

    it("refuses direct /cancel once terms are locked (mutual consent required)", async () => {
      const contract = await formActiveContract(world);
      await world.run(world.poster, `/cancel ${shortOf(contract.id)} changed my mind`);
      expectSys(world.poster, "requires mutual consent", "error");
      expect(world.server.contracts.get(contract.id)?.status).toBe("active");
    });
  });

  describe("decline path", () => {
    it("poster declines one interest and selects the other", async () => {
      const { server, poster, fulfiller, bystander, run } = world;
      const need = await postQuickNeed(world, poster, "Assemble a flat-pack bookshelf");
      const fredAcc = await acceptNeed(world, fulfiller, need.id);
      const caseyAcc = await acceptNeed(world, bystander, need.id);

      // /interests lists both by name.
      await run(poster, "/interests");
      const listText = lastSys(poster);
      expect(listText).toContain("Fred Fulfiller");
      expect(listText).toContain("Casey Curious");

      // Decline via the documented "/decline interest <id>" form.
      await run(poster, `/decline interest ${shortOf(caseyAcc.id)}`);
      expectSys(poster, "Interest declined.", "success");
      expect(server.acceptances.get(caseyAcc.id)?.status).toBe("declined");

      // Free-form select: the accept step activates the deal; the select step
      // is refused by the API and the handler treats that as success.
      await run(poster, `/select ${shortOf(fredAcc.id)}`);
      expectSys(poster, "Interest accepted. Deal is now active!", "success");
      expect(server.acceptances.get(fredAcc.id)?.status).toBe("accepted");
      expect(server.needs.get(need.id)?.status).toBe("active");
      expect(server.contracts.size).toBe(0); // free-form never forms a contract
      expect(server.schemaViolations).toEqual([]);
      expect(server.unexpectedCalls).toEqual([]);
    });
  });

  describe("cancellation flows", () => {
    it("request-cancel → respond-cancel approve cancels the contract and archives the need", async () => {
      const { server, poster, fulfiller, run } = world;
      const contract = await formActiveContract(world);
      const cid = shortOf(contract.id);

      await run(fulfiller, `/request-cancel ${cid} job turned out bigger than quoted`);
      expectSys(fulfiller, "Cancellation requested.", "success");
      expect(server.contracts.get(contract.id)?.cancelRequestedById).toBe(fulfiller.profile.id);

      await run(poster, `/respond-cancel ${cid} approve`);
      expectSys(poster, "Cancellation approved.", "success");
      const after = server.contracts.get(contract.id)!;
      expect(after.status).toBe("cancelled");
      expect(after.cancelResponse).toBe("agreed");
      expect(server.needs.get(contract.needId!)?.status).toBe("archived");
      // The acceptance reverts to accepted so the poster could re-select.
      expect(server.acceptances.get(contract.acceptanceId!)?.status).toBe("accepted");
      expect(server.schemaViolations).toEqual([]);
    });

    it("request-cancel → respond-cancel reject → requester escalates to dispute", async () => {
      const { server, poster, fulfiller, run } = world;
      const contract = await formActiveContract(world);
      const cid = shortOf(contract.id);

      await run(fulfiller, `/request-cancel ${cid} cannot make the date`);
      expectSys(fulfiller, "Cancellation requested.", "success");

      await run(poster, `/respond-cancel ${cid} reject`);
      expectSys(poster, "Cancellation rejected.", "success");
      expect(server.contracts.get(contract.id)?.cancelResponse).toBe("declined");
      expect(server.contracts.get(contract.id)?.status).toBe("active");

      // Only the requester may escalate.
      await run(poster, `/escalate ${cid}`);
      expectSys(poster, "Only the party who requested cancellation can escalate.", "error");

      await run(fulfiller, `/escalate ${cid}`);
      expectSys(fulfiller, "escalated to dispute resolution", "success");
      expect(server.contracts.get(contract.id)?.cancelEscalatedAt).not.toBeNull();
      expect(server.schemaViolations).toEqual([]);
    });

    it("requester cannot respond to their own cancellation request", async () => {
      const { server, fulfiller, run } = world;
      const contract = await formActiveContract(world);
      const cid = shortOf(contract.id);
      await run(fulfiller, `/request-cancel ${cid} plans changed`);
      await run(fulfiller, `/respond-cancel ${cid} approve`);
      expectSys(fulfiller, "cannot respond to your own cancellation request", "error");
      expect(server.contracts.get(contract.id)?.status).toBe("active");
    });

    it("a draft contract (terms not locked) can be cancelled directly", async () => {
      const { server, poster, fulfiller, run } = world;
      const need = await postDetailedNeed(world, poster, "Fix a leaking kitchen tap");
      const acceptance = await acceptNeed(world, fulfiller, need.id);
      const contract = await selectInterest(world, poster, acceptance.id);

      await run(poster, `/cancel ${shortOf(contract.id)} no longer needed`);
      expectSys(poster, "Contract cancelled.", "success");
      expect(server.contracts.get(contract.id)?.status).toBe("cancelled");
      expect(server.contracts.get(contract.id)?.cancelReason).toBe("no longer needed");
      expect(server.needs.get(need.id)?.status).toBe("archived");
      // The cancel body carried the decided { cancelReason } shape.
      const cancelReq = server.requests.find((r) => r.path.endsWith("/cancel"));
      expect(cancelReq?.body).toEqual({ cancelReason: "no longer needed" });
      expect(server.schemaViolations).toEqual([]);
    });
  });

  describe("free-form (no-contract) deal via acceptance id", () => {
    it("both sides mark complete with /mark-complete, then review each other", async () => {
      const { server, poster, fulfiller, bystander, run } = world;
      const need = await postQuickNeed(world, poster, "Assemble a flat-pack bookshelf");
      const fredAcc = await acceptNeed(world, fulfiller, need.id);
      const caseyAcc = await acceptNeed(world, bystander, need.id);

      await run(poster, `/select ${shortOf(fredAcc.id)}`);
      expectSys(poster, "Interest accepted. Deal is now active!", "success");
      // Accepting Fred auto-declined Casey's interest, like the web.
      expect(server.acceptances.get(caseyAcc.id)?.status).toBe("declined");

      const accShort = shortOf(fredAcc.id);

      // Poster marks first — the web exposes this from the need detail page,
      // so the Relay must resolve the acceptance from the poster's own needs.
      const posterXpBefore = poster.session.xp;
      await run(poster, `/mark-complete ${accShort}`);
      expectSys(poster, "Marked complete — waiting on them. +50 XP", "success");
      expect(poster.session.xp).toBe(posterXpBefore + 50); // own mark → XP
      expect(server.acceptances.get(fredAcc.id)?.posterMarkedComplete).toBe(true);
      expect(server.acceptances.get(fredAcc.id)?.status).toBe("accepted");

      const fulfillerXpBefore = fulfiller.session.xp;
      await run(fulfiller, `/mark-complete ${accShort}`);
      expectSys(fulfiller, "Deal Complete!", "success");
      expect(fulfiller.session.xp).toBe(fulfillerXpBefore + 50); // complete_deal
      expect(server.acceptances.get(fredAcc.id)?.status).toBe("completed");
      expect(server.needs.get(need.id)?.status).toBe("completed");
      expect(poster.profile.jobsCompleted).toBe(1);
      expect(fulfiller.profile.jobsCompleted).toBe(1);

      // Marking again is refused and grants nothing (the route's status guard
      // fires before the per-party "Already marked complete" check).
      await run(fulfiller, `/mark-complete ${accShort}`);
      expectSys(fulfiller, "must be in 'accepted' status", "error");
      expect(fulfiller.session.xp).toBe(fulfillerXpBefore + 50);

      // Both review via the acceptance id.
      await run(fulfiller, `/review ${accShort} 8 Quick and friendly`);
      expectSys(fulfiller, "Review submitted!", "success");
      await run(poster, `/review ${accShort} 10 Shelf is rock solid`);
      expectSys(poster, "Review submitted!", "success");
      expect(server.reviews).toHaveLength(2);
      expect(poster.profile.ratingAvg).toBe(8);
      expect(fulfiller.profile.ratingAvg).toBe(10);

      expect(server.schemaViolations).toEqual([]);
      expect(server.unexpectedCalls).toEqual([]);
    });
  });

  describe("call-out path", () => {
    it("a plain-words call-out becomes a wizard draft that posts to the board", async () => {
      const { server, poster, run } = world;
      const draft = parseCallOut(
        "I need help moving a couch in Woy Woy, offering $50 cash",
        CENTRAL_COAST_SUBURBS
      );
      expect(draft, "call-out should parse into a draft").not.toBeNull();
      expect(draft!.locationName).toBe("woy_woy_2256");
      expect(draft!.offerType).toBe("money");

      const { wizard, complete } = createCallOutWizard(draft!);
      expect(complete, "a complete call-out should land on the review step").toBe(true);
      poster.wizard = wizard;
      const data = driveWizard(poster, ["/yes"]);
      await submitPostWizard(world, poster, data);
      expectSys(poster, "Need posted successfully!", "success");

      const need = [...server.needs.values()][0];
      expect(need.locationName).toBe("woy_woy_2256");
      expect(need.status).toBe("open");

      // …and it is immediately browsable through dispatch.
      await run(poster, "/needs");
      expect(lastSys(poster)).toContain(need.title);
      expect(server.schemaViolations).toEqual([]);
    });
  });

  describe("mock fidelity — bodies the real API would 400", () => {
    it("rejects a need body that fails createNeedSchema (title too short)", async () => {
      const { server, poster } = world;
      server.signIn(poster.profile.id);
      const res = await fetch("/api/v1/needs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "ab",
          description: "long enough description",
          offerType: "money",
          offerDescription: "cash",
          locationName: "woy_woy_2256",
        }),
      });
      expect(res.status).toBe(400);
      expect(server.schemaViolations.length).toBeGreaterThan(0);
      expect(server.needs.size).toBe(0);
    });

    it("rejects a rideshare need with no destination (schema superRefine)", async () => {
      const { server, poster } = world;
      server.signIn(poster.profile.id);
      const res = await fetch("/api/v1/needs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Ride to the station",
          description: "Need a lift to the train station on Saturday morning.",
          offerType: "money",
          offerDescription: "$20 for fuel",
          needCategory: "rideshare",
          locationName: "woy_woy_2256",
        }),
      });
      expect(res.status).toBe(400);
      expect(server.schemaViolations.length).toBeGreaterThan(0);
    });

    it("rejects a need outside the Central Coast pilot (route-level rule)", async () => {
      const { server, poster } = world;
      server.signIn(poster.profile.id);
      const res = await fetch("/api/v1/needs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Fix a leaking kitchen tap",
          description: "The tap under the sink has been dripping for a week.",
          offerType: "money",
          offerDescription: "$80 cash",
          locationName: "sydney_2000",
        }),
      });
      expect(res.status).toBe(400);
      expect(server.needs.size).toBe(0);
    });

    it("rejects a review rating outside 1-10 (createReviewSchema)", async () => {
      const { server, poster } = world;
      server.signIn(poster.profile.id);
      const res = await fetch("/api/v1/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contractId: poster.profile.id, // any uuid — schema runs before lookup
          receiverId: poster.profile.id,
          rating: 11,
        }),
      });
      expect(res.status).toBe(400);
      expect(server.schemaViolations.length).toBeGreaterThan(0);
    });

    it("rejects respond-cancel with a non-boolean agree (respondCancelSchema)", async () => {
      const { server, poster } = world;
      server.signIn(poster.profile.id);
      const res = await fetch(`/api/v1/contracts/${poster.profile.id}/respond-cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agree: "yes" }),
      });
      expect(res.status).toBe(400);
      expect(server.schemaViolations.length).toBeGreaterThan(0);
    });
  });
});
