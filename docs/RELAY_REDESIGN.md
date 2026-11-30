# Relay Redesign — the Antidosis Net

> Status: Phases 1–3 shipped. This document is the audit record and the
> phased plan for evolving Relay from a terminal into a radio net — the same
> mental model members will use on real mesh hardware.

## Why

Relay was built as a power-user terminal (commands, `ls`/`cd`, env vars, a
`$` prompt). Two things changed since:

1. **The audience grew.** Most members are not technical. A blank `$` prompt
   is a wall, not an invitation.
2. **The mesh store exists.** Off-grid hardware is now a real product line.
   The Relay is the perfect training ground: if the online comms surface
   behaves like a mesh radio net, members arrive at their first LoRa node
   already knowing how to operate.

The design goal is therefore **radio, not terminal**: you tune into a net,
you key the mic, you say what you need and what you offer. Structure
(wizards, forms) exists, but as a tool you reach for — not the price of
entry.

## The model

| Radio concept        | Relay concept                                          |
| -------------------- | ------------------------------------------------------ |
| Base station / shack | The member's private console (was "Console")           |
| A net / channel      | Relay channels — tune in, broadcast, everyone hears    |
| Keying the mic       | Typing a plain message — no slash commands required    |
| Putting out a call   | A plain-language need broadcast the system drafts      |
| The trade desk       | The structured wizard (for when you want every option) |
| Call sign            | Handle + verified identity                             |

## Audit findings (2026-11-30 sweep)

Fixed in the Phase 1 sweep:

- **Admin-gate alias bypass (security).** `dispatchCommand` looked the
  registry up by raw input, so an alias of an admin-only command
  (`/adminstats`) skipped the central `adminOnly` gate. Aliases now resolve
  to the canonical name before the gate. Handler-level checks remain as
  defence in depth. Regression tests cover every admin alias.
- **Silent destructive confirms.** `/need-close` and `/need-delete` used
  native `confirm()`; cancelling (or a blocked dialog) produced zero
  feedback. Both now use chat-native typed confirmation
  (`/need-close <id> confirm`) so the prompt and outcome stay in the
  scrollback.
- **Stateful-regex linkify bug.** A `/g` regex was reused with `.test()`
  across message segments; `lastIndex` carry-over could intermittently fail
  to linkify URLs. Split and test regexes are now separate.
- **Wizard drift.** The post wizard claimed to mirror `/needs/new` "EXACTLY"
  but predated quick/detailed modes, `postedAs` and required skills. It now
  asks quick-vs-detailed first; quick mode is six essentials, detailed mode
  covers every option including skills and personal/business identity. The
  review screen is generated from the live step list so `/edit <n>` indices
  always match.
- **Console dead end.** Natural language in the console used to earn a
  "try /ask" shrug. It now drafts the need (see below).

Verified healthy: verified-participation gating on all send routes, rate
limits (30 msgs / 5 min), 2,000-char schema caps, staff-channel admin lock,
React-escaped rendering with http(s)-only linkification, registry-driven
simulation suite (every command + every alias dispatched and asserted).

## Phase 1 — shipped

- **Put out a call.** In the base station, say it plainly: _"I need a
  plumber in Gosford, offering $80."_ `parseCallOut` (deterministic, no
  LLM) extracts the need, offer type/description/value and suburb, pre-fills
  the post wizard, and jumps straight to the review step. Missing details
  are asked conversationally from the first gap — never a form up front.
- **Base station.** The console is renamed and reframed as the member's
  shack: say what you need, or tune into a net.
- **Net controls.** One-tap action bar (Browse needs / Post a need /
  Notifications / Who's online / Help) visible whenever the input is empty.
  The Relay is now fully usable without knowing a single command.
- **Readable hints.** Slash-command suggestions show their plain-English
  descriptions inline, not just on hover. The `$` prompt is now `»`.
- **Registry-driven simulation suite** (~320 tests): every command routes,
  every alias resolves, every admin gate holds, every destructive action
  confirms, every wizard path (quick + detailed) completes.

## Phase 2 — shipped

- **The trade desk as a first-class space.** Structured flows (post a need,
  write a review, add a credential) live in their own sidebar room. Starting
  a wizard while tuned to a channel or DM auto-moves you to the trade desk —
  comms channels stay pure conversation — and finishing or cancelling
  returns you to exactly where you were. The desk's net controls swap to
  flow shortcuts when you're in the room.
- **Channel call-outs.** When a channel broadcast parses as a call-out, its
  sender gets a private banner — "That sounded like a call-out — draft it as
  a need?" — with one-tap Draft/Dismiss. Visible only to the sender, never
  auto-posted, public traffic never intercepted.
- **Welcome net.** A read-only demo room that plays a scripted
  call → interest → contract → review exchange, staggered like live traffic.
  Auto-plays once for new members (persisted as `welcomeSeen` in the Relay
  session), replayable anytime from the sidebar; leaving the room stops
  playback. Fully local — no API traffic, no fake messages in real channels.
- **Mesh parity glossary.** Relay vocabulary is now locked to the radio
  model (below) and used consistently in new copy.

## Mesh parity glossary

| Relay (app)     | Mesh radio (MeshCore)       | Notes                                       |
| --------------- | --------------------------- | ------------------------------------------- |
| Base station    | Your node's console/shack   | Private space; call-outs drafted here       |
| Channel / net   | Channel (hashed or private) | The Antidosis channel = the main net        |
| Call-out        | A broadcast request         | Plain language in, structured need out      |
| Trade desk      | Formal traffic procedure    | Structured flows, separate from chit-chat   |
| Welcome net     | Demo/beacon transmission    | Read-only onboarding                        |
| Handle          | Node name / call sign       | One identity per account, on-air and online |
| Verified member | Known node                  | Reputation carries across both              |

When the flash profile ships (see `docs/MESH_NETWORK_DESIGN.md`), its
channel names and node naming must match this table verbatim — a member who
learns the Relay already knows the radio.

## Phase 3 — shipped

- **Offline-aware UX (store-and-forward).** Losing connectivity no longer
  fails sends: text transmissions queue in a per-member local outbox
  (`terminal-offline.ts`, survives a closed tab, capped at 50) and flush in
  order on reconnect, with per-message outcomes in the scrollback. An
  off-grid banner shows the queue and — for members with a bound node — the
  node's callsign ("your node keeps you on the mesh"). Attachments are
  blocked with a clear message rather than silently dropped. The software
  mirror of "when the internet stops, the mesh doesn't".
- **Voice-first operation.** A finished voice transcription now transmits
  everywhere, exactly like keying the mic: in the base station it runs the
  same `parseCallOut` drafting as typed text ("I need a plumber in Gosford,
  offering $80" → drafted call), in channels and DMs it broadcasts, and in a
  wizard it answers the current step. Tapping to stop (rather than letting
  the utterance end) still fills the input for editing.
- **Reticulum bridge (foundation).** The identity anchor already exists:
  `MeshIdentity` binds a cryptographic identity to an account with a
  transport discriminator (`meshcore_ed25519` today, `reticulum` later),
  callsign, provenance and revocation. The full bridge design — how trust,
  reputation and bans flow online → mesh → online — is documented in
  `docs/MESH_NETWORK_DESIGN.md` §8. Adopting Reticulum itself is triggered
  by range/bridging needs, not scheduled.

## Non-goals

- Removing commands. Power users keep everything; the registry, aliases and
  simulation suite are permanent infrastructure.
- LLM-based parsing. `parseCallOut` and the intent engine stay deterministic
  and offline-capable — the same constraint real mesh firmware lives under.

## Post-Phase-3 refinements (2026-11-30)

- **Route renamed.** The Relay lives at `/relay`; `/terminal` redirects
  permanently. API routes stay `/api/v1/terminal/*` (internal).
- **ASCII masthead.** A persistent character-art header introduces the net
  you're tuned to and its purpose (desktop art, compact mobile line).
- **Room-scoped everything.** System traffic, the wizard and the welcome
  demo each belong to exactly one room — the mesh rule that transmissions
  stay on their net now holds everywhere. The wizard lives at the trade desk
  alone and waits there while you visit other rooms.
- **Call-out intelligence.** Offer classification is signal-ordered
  (money → service → item; "my" alone never means goods — a shoutout to your
  followers is a service), dollar values require explicit money context
  ("5k followers" is an audience, not a price), and the need side infers an
  exchange category (promotion, care-support, rideshare, hire, mentoring…)
  shown in the review before posting.
- **Reticulum info bubble.** The header's "the road to Reticulum" button
  explains today (online), the MeshCore pilot, and the identity-native end
  goal in plain language.
