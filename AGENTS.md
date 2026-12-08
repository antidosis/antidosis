# AGENTS.md — Antidosis

> Agent-focused documentation for the Antidosis codebase. Human contributors should start with `README.md`.

## 1. Project Overview

Antidosis is a local needs-exchange platform ("help your neighbour" marketplace). Users post needs (e.g. "help moving furniture") and offer something in exchange (money, items, or services). The platform matches people, forms contracts, and manages reviews/reputation.

**Current phase**: Central Coast NSW pilot.

**Generosity lanes (two polarities, one reputation counter)**: giveaways (`needCategory "free-giveaway"`, need side "nothing", offerType service/item — poster gives for free) and community asks (`needCategory "gift-request"`, `offerType "nothing"` — poster asks for help with nothing in return). Both are mandatory free-form (`requiresContract` coerced false server-side), carry no dollar values (keeps the SERR export clean), and never move star ratings — completions instead increment the generous party's `Profile.giveawaysCompleted` ("Giving back" record): the giver for giveaways, the fulfiller for asks. Giving is unlimited; asking is rationed to `GIFT_REQUEST_OPEN_LIMIT` (3) open asks per member, enforced in the needs API. Money need + nothing offer (asking for cash) is disallowed. **Expiry**: asks run on a fixed 14-day server clock (`giftRequestExpiry()` — no member-picked date); giveaways keep a member-picked "valid until" defaulting to 30 days, clamped to 90 (`giveawayExpiry()`). Expired needs vanish from the public list immediately (`src/lib/public-content.ts` filters past deadlines) and the daily purge cron (`/api/cron/purge`) archives them — but never a need with an accepted helper or a live contract. Expired-but-unswept asks don't count against the ration.

**Monetization**: None — the platform is entirely free. The "Pro" tier was retired (2026-07-23): verification (identity + mobile) is the trust layer, not a membership. Legacy `isPro`/`proSource` DB columns and the `/api/v1/pro/claim` route remain as no-ops for old mobile builds; do not surface them in UI. The paid billing stack (`src/app/api/v1/billing/` — Stripe checkout, Play Store verify/RTDN webhook, `src/lib/play-store.ts`) is **parked**: routes stay live and secured for legacy accounts and possible future paid features (e.g. hardware), but nothing links to them. Do not wire them back up without a product decision. Recorded future direction: a gated business side (B2C barter offers + B2B trades, monthly advertising subscription for businesses, core usage stays free) — see `docs/FUTURE_EXPANSION_VISION.md`. Vision only; do not implement without a product decision.

**Reserved monetisation surfaces (Gumtree-style, Phase 2 — do not remove)**: listings stay free forever; the future revenue is paid _boosts_ and featured placements. `Need.boostTier`/`Need.boostedUntil` reserve paid top-placement/highlight slots (needs list already sorts boosted-first — expired boosts must be clamped to NULL by the boost-expiry sweep so stale dates never outrank fresh listings). `src/components/ads/sponsored-slot.tsx` reserves display positions (`blog-feed`, `directory-banner`, `needs-inline`, `dashboard-overview`), enabled via `NEXT_PUBLIC_SPONSORED_PLACEMENTS`; slots render nothing until enabled.

**Offers v2 (multi-offer needs)**: a need can carry up to 3 typed offer lines (`Need.offers` JSONB via `src/lib/need-offers.ts` — "SEO work, a pentest, or $20"), each with its own optional value range (`valueLow`/`valueHigh`; high ≥ low). The FIRST line is primary: it mirrors into the legacy `offerType`/`offerDescription`/`offerValue` columns on every write so mobile builds, list filters, and SERR keep working; old rows with a null `offers` column derive their single offer from those legacy columns via `deriveNeedOffers()`. `Need.offerSelection` is `"pick_one"` (default — each fulfiller takes exactly one line), `"pick_one_or_all"` (the fulfiller takes one line or the whole set), or `"bundle"` (every line is included in the deal; nothing to pick). Legacy `"combine"` rows behave like `"pick_one_or_all"`. `Acceptance.offerIndexes` (int array, empty = legacy poster-decides) records which lines each fulfiller took, validated against both the post's line count and its selection mode (`POST /acceptances` also accepts a legacy `offerIndex` scalar, mapped to a one-element set). Contract formation snapshots every chosen line into the terms ("Offers accepted: A + B") and the audit event; SERR sums chosen money lines (range midpoints). The ask-worth estimate also has a range: `needValueLow`/`needValueHigh` columns, with the legacy `needValue` column mirroring the low end. Giveaways strip line values; community asks store an empty offers array (their offer is pinned to "nothing"). Multi-party splitting (different fulfiller's taking different lines of one need) is NOT supported — that's a future project (multi-party contracts, split completion/reviews).

## 2. Tech Stack

| Layer         | Technology                                                     |
| ------------- | -------------------------------------------------------------- |
| Framework     | Next.js 16 (App Router)                                        |
| Language      | TypeScript 5.x (strict mode)                                   |
| Styling       | Tailwind CSS 3.4                                               |
| UI Components | Custom (shadcn/ui-inspired, in `@/components/ui/`)             |
| Database      | PostgreSQL via Prisma ORM                                      |
| Auth          | Supabase Auth (email/password)                                 |
| Mobile        | Capacitor 6 (iOS + Android)                                    |
| Testing       | Vitest + @testing-library/react + Playwright E2E               |
| Lint/Format   | ESLint (import/order, unused-imports) + Prettier 3.8.3 + Husky |

## 3. Directory Structure

```
src/
  app/                    # Next.js App Router
    (app)/                # Authenticated routes (layout with shell)
      terminal/           # Relay — radio mesh themed comms surface, richest frontend surface
      needs/              # Needs marketplace
      contracts/          # Contract management
      dashboard/          # User dashboard
      profile/            # Public profiles
    api/                  # API routes (REST + some RPC)
      v1/                 # Versioned API
      health/             # Health check endpoint
  components/ui/          # Reusable UI primitives
  lib/
    schemas/              # Zod schemas for shared types
    api-client.ts         # Typed fetch wrapper (useApi hook)
    api-handler.ts        # withApiHandler wrapper for routes
    error-reporter.ts     # Client-side error reporting
  hooks/                  # Shared React hooks
  types/                  # Global TypeScript types
prisma/
  schema.prisma           # Database schema (20 models)
mobile/                   # Capacitor mobile app
scenario/                 # Vendored Vite/Three.js source for the /scenario 3D mesh field story
```

### The `/scenario` page

`/scenario` ("When the coast goes quiet") is a **prebuilt static app**, not a Next route:
`scenario/` holds the editable Vite + Three.js source; the built bundle is committed to
`public/scenario/` and served via a rewrite in `next.config.mjs`. Links to it must use
plain `<a>` (hard navigation), never Next `Link` — the router cannot fetch an RSC payload
for it. Rebuild instructions live in `scenario/README.md`; `src/test/scenario-bundle.test.ts`
guards the shipped bundle. Keep the "illustrative scenario, not live listings" honesty
notice intact — it is part of our compliance posture.

## 4. Coding Conventions

### Imports

- **Order enforced by ESLint**: React → Next → External libs → `@/` aliases → Relative imports
- **Remove unused imports** — lint-staged will block commits
- Prefer `import type { X }` for type-only imports

### Types

- Use `interface` for object shapes that may be extended
- Use `type` for unions, tuples, and mapped types
- Export types from feature modules when child components need them
- Avoid `any`. The project has `@typescript-eslint/no-explicit-any: warn` (progressively tightening)

### Components

- Prefer function declarations for top-level components
- Extract when a component exceeds ~200 lines or has a separable concern
- Co-locate extracted components in `_components/` adjacent to their consumer
- Use React Hook Form + Zod for all forms (see §6)

### Styling

- Tailwind utility classes only
- **Theme tokens, not hex values**: use the semantic colors from `tailwind.config.ts` (e.g. `text-gold`, `bg-void`, `border-line`, `text-sun`, `text-ok`, `text-bad`). Values come from `--c-*` CSS vars in `globals.css`; `[data-theme="light"]` overrides them. Never introduce new `[#rrggbb]` arbitrary values — add a token instead
- **Site themes**: `data-theme` on `<html>` selects the palette — `dark` (default), `light`, and named dark themes `chrome|ember|phosphor|ultraviolet|glacier|regal|rose` (CSS blocks in `globals.css`, registry in `src/lib/themes.ts`, picker in Dashboard → Settings → Appearance). Persisted as `antidosis-theme`; init script in root layout runs pre-paint. **Font packs**: `data-font` on `<html>` (`terminal|system|editorial|typewriter`) switches the body font via `--font-body`; persisted as `antidosis-font`
- Light/dark themes: default follows `prefers-color-scheme`, overridden by the navbar toggle (persisted as `antidosis-theme` in localStorage; init script runs pre-paint in `layout.tsx`). Inline-style accent colors use hex-valued `--x-*` vars so `` `${color}15` `` alpha suffixes keep working
- Contract parchment (`paper*` tokens) and terminal named skins (cyberpunk/matrix/minimal) are constants — identical in both themes by design
- **Section treatments are SELECTIVE**: exactly two exist (`section-plateau` — trust/infrastructure, a raised stable surface; `section-constellation` — community/relay, one emitter with three static wavefronts), both token-driven with no animation; apply selectively where a section must break the plain rhythm. Plain background is the default and correct most of the time; there is no fixed site-wide texture
- **Main nav order**: exchange (first — it hosts the needs board, directory, and relay as bands) → store → blog → how-it-works → dashboard (auth, gold button). Directory and relay are bands inside `/exchange`, not header items
- Custom class: `vessel` = card container with border/bg
- Custom class: `heading-display` = display font stack

## 5. API Patterns

### Route Handlers

All new API routes should use `withApiHandler`:

```ts
import { withApiHandler } from "@/lib/api-handler";

export const GET = withApiHandler(async (req: NextRequest) => {
  // structured logging, request IDs, timing injected automatically
  const data = await prisma.need.findMany();
  return Response.json({ needs: data });
});
```

Applied to: `/api/v1/profiles/me`, `/api/v1/needs`, `/api/v1/terminal/messages` (extend as you add routes).

### Client Fetching

Use the `useApi` hook for SWR-style data fetching:

```ts
const { data: needs, isLoading } = useApi<NeedItem[]>(authChecked ? "/api/v1/needs/mine" : null);
```

For one-off mutations, use plain `fetch` with `Content-Type: application/json`.

### Mobile Parity

The Capacitor mobile app uses the **same REST API** with JWT Bearer headers. Any API change must not break the mobile app's expected request/response shapes. Test mobile builds after schema changes.

## 6. Type Safety

### Zod Schemas (`src/lib/schemas/`)

Shared validation schemas live here, mirrored in the mobile app:

- `needs.ts` — Need creation/editing
- `profile.ts` — Profile updates
- `contract.ts` — Contract actions
- `review.ts` — Review submission
- `message.ts` — Terminal/need messages
- `credential.ts` — Credential data
- `auth.ts` — Auth-related schemas

### React Hook Form Integration

All forms use RHF + Zod resolver:

```ts
const form = useForm<NeedFormData>({
  resolver: zodResolver(needFormSchema),
  defaultValues: { ... },
});
```

Examples: `needs/new`, `needs/[id]/edit`, `dashboard/_components/profile-section.tsx`.

## 7. Testing

### Unit Tests (Vitest)

Run: `npm test`

**143 test files · 1,881 tests.** Every API route directory under `src/app/api/` has an adjacent `route.test.ts`; strong suites cover terminal handlers/commands, `lib/schemas`, `lib/security`, and `components/ui`. Page components, `src/proxy.ts`, `src/lib/supabase/*`, and `src/lib/pdf-contract.ts` have no direct coverage.

### E2E Tests (Playwright)

Run: `npx playwright test`

- Smoke test for critical paths
- CI runs on every push (see `.github/workflows/ci.yml`)

### Writing Tests

- Place test files adjacent to the code they test (`.test.ts`)
- Mock `fetch`, Prisma, and Supabase in unit tests
- Use `vi.mock` for module-level mocks

## 8. Component Architecture

### Relay (Most Complex Surface)

The comms surface is branded **Relay** to users (radio mesh network theme; channels-first mental model, DMs labeled "Direct"). File paths, route segment (`/terminal`), API routes, and type names still use "terminal" — only user-facing strings say Relay.

Decomposed into focused modules:

```
terminal/
  terminal-client.tsx        # Orchestrator (~600 lines)
  terminal-session.ts        # Session state machine
  terminal-types.ts          # Shared types (Msg, SysMsg, Channel, etc.)
  terminal-hooks.ts          # Custom hooks
  terminal-commands.ts       # Command registry (85+ commands)
  terminal-render.ts         # ASCII/formatting utilities
  terminal-message-list.tsx  # Message list rendering
  terminal-message-render.tsx # Individual message render
  terminal-sidebar.tsx       # Channel/Direct sidebar
  terminal-handlers/
    types.ts                 # HandlerContext (strictly typed)
    dispatch.ts              # Command dispatch switch
    system.ts, profile.ts,   # Domain handlers
    marketplace.ts, social.ts,
    admin.ts, lab.ts, shell.ts,
    intelligence.ts, chat.ts,
    utils.ts
```

### Need Detail

Decomposed from monolithic 1,518-line file to orchestrator + 8 components:

```
needs/[id]/_components/
  need-detail-client.tsx     # Orchestrator (~630 lines)
  need-content.tsx           # Header, meta, description, images, exchange
  poster-profile-card.tsx    # Collapsible poster profile
  message-thread.tsx         # Public/private message display
  interest-section.tsx       # Non-poster action bar + form + status
  interested-list.tsx        # Poster acceptance management
  review-form.tsx            # Review submission form
  confirm-dialog.tsx         # Delete/contract confirmation
```

## 9. Database (Prisma)

### Key Models

- `Need` — posted needs with title, description, offer, status. `postedAs` (`personal` | `business`) records the identity it was posted under; business posts require a live directory listing (enforced by `src/lib/business-posting.ts`) and snapshot `posterBusinessName`/`posterAbn` at post time. Locked once acceptances exist.; `boostTier`/`boostedUntil` reserve paid top-placement slots (see monetisation note)
- `Acceptance` — expressions of interest on a need
- `Contract` — marketplace agreements (`kind="exchange"`, linked `needId`) and private direct agreements (`kind="direct"`, no need). Direct invitations use a hashed single-use 30-day token, optional recipient email restriction, and nullable `partyBId` until claimed; never serialize `inviteTokenHash`/`inviteEmail` through general contract responses. Optional `considerationType`/`considerationValue` support direct-agreement records and SERR exports
- `Notification` — active inbox plus `archivedAt`; API auto-archives items older than 30 days. Terminal activity API is likewise limited to 30 days
- `Review` — ratings and feedback after completion. `receiverContext` (`personal` | `business`) routes the review to the receiver's public-profile rating or their directory (business) rating — the two aggregates (`ratingAvg`/`ratingCount` vs `businessRatingAvg`/`businessRatingCount`) never blend.
- `Profile` — extended user profile (skills, credentials, etc.); `accountType` (`individual`|`business`), `abn`/`abnVerified` (business accounts), `audienceSize` (individuals, public creator metric) — ABN only public on business profiles, audience size only on individual; `preferences` (JSON blob, cross-device appearance prefs `{"theme","font"}` synced by the pickers, adopted by devices with no local choice). Business accounts: `accountType` ("individual" | "business"), `abn` + `abnVerified` (ABN checksum in `src/lib/abn.ts`; ABR live lookup when `ABR_LOOKUP_GUID` is set). Individual ABNs are never public — the public profile route gates ABN to business accounts.
- `NeedMessage` — messages on needs (public + private threads)
- `NeedView` / `NeedWatch` — per-need analytics: views are deduped 24h per viewer/IP-hash via `POST /api/v1/needs/[id]/view` (fired by the detail page); watchers follow a post via `POST/DELETE /api/v1/needs/[id]/watch` and surface in dashboard analytics
- `Friend` / `Block` — friendships and blocks (`/api/v1/terminal/friends|blocks`, both accept `userId`/`blockedId` or `handle`); blocking removes the friendship and blocks DMs
- `TerminalMessage` — real-time relay chat messages
- `Channel` — relay channels
- `DmThread` / `DmMessage` — direct messages
- `BannedMobile` — banned mobile numbers, survives account deletion (`src/lib/bans.ts`)
- `Report` — user-filed trust-and-safety reports (`/api/v1/reports`, admin queue at `/api/v1/admin/reports`). Reasons include phishing/malicious_listing; resolution stores resolvedBy/resolvedAt/resolutionNote and adjusts `Profile.reportScore` (+2 upheld / −2 dismissed, floor −10 cap +50, exactly-once via 409 on re-resolve — `src/lib/report-points.ts`)
- `EmailLog` — every outbound email is logged (to, subject, template, status sent|failed|skipped, resendId) by the single `send()` path in `src/lib/email.ts`; viewer at admin → Emails tab (`/api/v1/admin/emails`)
- `IpBlock` — admin-managed IP blocks (lifetime when `expiresAt` null), enforced first-thing in `src/proxy.ts` (fail-open on DB error), managed at `/api/v1/admin/security/ip-blocks`
- `DeviceToken` — push notification device registrations (`/api/v1/devices`)

### Trust & safety surfaces

- All outbound email uses the branded template in `src/lib/email.ts` (logo, trust notice "we will never ask you to click a link…", entity footer); every send writes an `EmailLog` row and never throws into the request path. Admin alerts go to admin@antidosis.com via `sendAdminAlert`
- Admin dashboard (`/admin`) is tabbed (`?tab=`): Overview (alert center, `/api/v1/admin/alerts`), Reports, Verifications, Support, Security (`/api/v1/admin/security/*` — self-checks, IP blocks, banned users), Emails, Store/Mesh, SERR, Users
- Regulated work (`src/lib/regulated-work.ts`): needs POST and specialties POST 403 `REGULATED_CREDENTIAL_REQUIRED` without the verified credential, firing `sendRegulatedWorkEmail` + admin alert; needs/new shows a required declaration tick for regulated categories
- Dispute process documented in-product (`src/components/disputes/how-disputes-work.tsx`, linked from contract pages + support tab) and in Terms §7
- `MeshInterest` — email-only mesh pilot interest capture (`POST /api/v1/store/interest`, honeypot + rate-limited, upsert on email+kind)
- `MeshBuilder` / `MeshProduct` — verified node builders and their product shelves. Apply at `/store#builders` (mobile-verified members only), manage via dashboard "Mesh Store" tab, admin review queue at `/admin` → Mesh store. Builder products are listings only — builders sell direct; Antidosis is never the merchant **for those**. Products flagged `soldByAntidosis` are first-party stock (seed batches): orderable on-site with a real `stockCount`
- `MeshOrder` — first-party store orders (`POST /api/v1/store/orders`, mobile-verified customers only). Human ref `MESH-XXXXXX` quoted on PayID/bank transfers (details from `MESH_STORE_*` env vars); status pipeline `placed → paid → preparing → shipped → delivered` (+ `cancelled`, which restores stock — never reopen a cancelled order). Buyers track orders in dashboard "Store Orders"; admins fulfil at `/admin` → Mesh store → Orders. Every profile carries a permanent `memberCode` (`ANT-XXXXXX`, `src/lib/member-code.ts`) stamped on orders and shown in the dashboard identity panel

### Migrations

Run `npx prisma migrate dev` for local changes. Never modify applied migrations.

## 10. Auth

- Supabase Auth handles email/password + OAuth
- JWT tokens passed via `Authorization: Bearer <token>` header
- Server-side: `createClient()` from `@/lib/supabase/server` validates JWT
- Client-side: `createClient()` from `@/lib/supabase/client` for auth state
- Email verification required for certain actions (posting needs, accepting)
- **Mobile verification required for participation**: posting needs, expressing interest, and messaging (need messages, contract messages, relay channels, DMs) all pass `requireVerifiedParticipation()` (`src/lib/participation.ts`) — 403 `MOBILE_NOT_VERIFIED` / `ACCOUNT_SUSPENDED`. Contract mutations (sign, complete, cancel, cancellation request/response/escalation, remind-sign, PATCH) pass the lighter `requireActiveAccount()` (suspension check only — parties already verified when the exchange formed). Bans (`POST/DELETE /api/v1/admin/users/[id]/ban`) also block the banned mobile from re-verifying (send-otp route), so banned users cannot re-enter with a fresh email.

## 11. Real-Time

Supabase Realtime subscriptions used for:

- Terminal messages (`need_messages:${needId}`)
- DM threads
- Channel messages

Pattern:

```ts
const channel = supabase
  .channel(`need_messages:${needId}`)
  .on(
    "postgres_changes",
    { event: "INSERT", schema: "public", table: "need_messages", filter: `need_id=eq.${needId}` },
    callback
  )
  .subscribe();
```

## 12. Observability

- `/api/health` — DB + Supabase health checks
- `withApiHandler` — structured logging with request IDs and latency
- Client error reporter — captures unhandled errors with context
- All logs use structured JSON format

## 13. Common Tasks

### Add a new API route

1. Create `src/app/api/v1/<resource>/route.ts`
2. Wrap handlers with `withApiHandler`
3. Add Zod schema in `src/lib/schemas/` if request validation needed
4. Add test in `src/app/api/v1/<resource>/route.test.ts`
5. Update mobile type mirror if shape changes

### Add a relay command

Command names/aliases are stable (mobile parity + user muscle memory) — add new ones, never rename.

1. Add command definition to `terminal-commands.ts`
2. Add handler in appropriate `terminal-handlers/<domain>.ts`
3. Register in `terminal-handlers/dispatch.ts`
4. Ensure alias is unique (run tests to verify)

### Extract a component

1. Create file in `_components/` adjacent to consumer
2. Define props interface explicitly
3. Import types from parent if needed (export from parent first)
4. Wire up in parent, remove unused imports
5. Run `npm run lint` to auto-fix import ordering

## 14. CI/CD

GitHub Actions workflow (`.github/workflows/ci.yml`):

1. Lint & Type Check
2. Unit Tests
3. Build
4. E2E Tests (Playwright on Chromium)

All commits run through lint-staged (ESLint --fix + Prettier --write).
