# Relay Redesign — the Antidosis Net

> Status: Phase 1 shipped. This document is the audit record and the phased
> plan for evolving Relay from a terminal into a radio net — the same mental
> model members will use on real mesh hardware.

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

## Phase 2 — next

- **The trade desk as a first-class space.** Wizards currently take over the
  composer in any context. Give structured flows their own sidebar entry
  ("Trade desk") so comms channels stay pure conversation — matching the
  radio model where formal traffic has its own procedure.
- **Channel call-outs.** When someone broadcasts a need-shaped message in a
  channel ("anyone got a trailer this weekend?"), offer the poster a private
  one-tap "draft this as a need" action (visible only to them) instead of
  auto-intercepting public traffic.
- **Onboarding net.** A read-only #welcome net where new members watch a
  scripted exchange (posted call → interest → contract → review) before
  their first transmission.
- **Mesh parity glossary.** Align Relay vocabulary with the MeshCore
  flash profile (channel names, node naming) so the jump from app to radio
  is vocabulary-identical.

## Phase 3 — later

- **Offline-aware UX.** When the app detects connectivity loss, the Relay
  surfaces the paired node's presence and queues outbound messages —
  the software mirror of "when the internet stops, the mesh doesn't".
- **Voice-first operation.** Push-to-talk already exists; Phase 3 adds
  spoken call-out parsing (speech → `parseCallOut`) so the app mirrors
  keying a radio as closely as a phone allows.
- **Reticulum bridge.** Long-range identity: one cryptographic identity per
  account, synced between the online reputation engine and the mesh (see
  `docs/MESH_NETWORK_DESIGN.md`).

## Non-goals

- Removing commands. Power users keep everything; the registry, aliases and
  simulation suite are permanent infrastructure.
- LLM-based parsing. `parseCallOut` and the intent engine stay deterministic
  and offline-capable — the same constraint real mesh firmware lives under.
