import type { BlogPost } from "../blog-types";

const post: BlogPost = {
  slug: "reticulum-network-explained",
  title: "Reticulum: The Network Stack for When the Internet Isn't",
  excerpt:
    "The internet assumes infrastructure. Reticulum assumes nothing — not towers, not servers, not even the same medium twice. A plain-English look at Mark Qvist's cryptographic network stack, and why it matters for community resilience in Australia.",
  publishedAt: "2026-11-14",
  author: "antidosis",
  tags: ["reticulum", "mesh", "radio", "networking"],
  readingTime: "8 min read",
  content: `
# Reticulum: The Network Stack for When the Internet Isn't

Every network you use today — the web, email, messaging apps — is built on a quiet assumption: that somewhere underneath it all, there's infrastructure. Towers. Cables. Servers in data centres. DNS. Someone else's computer, always on, always reachable.

**Reticulum** is a networking stack built on the opposite assumption: that infrastructure is a luxury, and your network should work without it.

It's one of the most interesting projects in off-grid communication right now — and it's deeply relevant to what we're building toward at Antidosis. Here's what it is, in plain English.

## Who Built It

Reticulum is the work of **Mark Qvist**, a Danish developer who publishes under the banner of unsigned.io. Qvist has spent years building tools for communication that doesn't depend on centralised infrastructure — the RNode firmware for LoRa radios is his too, and it's the most common way people put Reticulum on the air.

The project is open source, actively developed, and has attracted a small but serious community of radio amateurs, off-grid builders, and people who think about resilience for a living.

## One Stack, Any Medium

Here's the idea that makes Reticulum genuinely different. The internet stack (TCP/IP) was designed around cables and reliable links. Reticulum was designed around **whatever you've got**.

A Reticulum network can run over:

- **LoRa** — via RNode firmware on cheap radio hardware, giving you kilometres of range on milliwatts
- **Packet radio** — traditional amateur radio data links (KISS TNCs)
- **WiFi** — directly between devices, no router required
- **Ethernet and TCP/IP** — yes, it can run *over* the internet when the internet exists
- **Serial links** — literally a cable between two computers, if that's what you have

And here's the clever part: these aren't separate networks. Reticulum stitches them into **one network**. A message can leave your phone over WiFi, hop onto a LoRa radio at a friend's house, cross town node by node, and emerge onto a TCP link somewhere else — and no application ever needs to know or care which medium carried it.

For a country like Australia, where one community might have NBN, the next has satellite, and the third has a LoRa node on a shed roof, that medium-agnostic design isn't a party trick. It's the whole point.

## Your Identity Is the Address

In the internet's addressing system, your address (an IP) is assigned to you, changes when you move, and says nothing about who you are. Security is bolted on top, usually by trusting certificate authorities and servers.

Reticulum inverts this. Every Reticulum **destination** — a person, a device, a service — is derived directly from a **cryptographic key pair**. Your identity *is* your address.

What that means in practice:

- **No central registry.** Nobody assigns you an address. Your keys generate it, and they're yours forever, on any medium, in any network.
- **Encryption isn't a layer, it's the foundation.** Every packet is signed and encrypted by default. There's no "unsecured mode" to fall back to.
- **Trust travels with you.** If you verify someone's identity once, that verification holds no matter which radio, cable, or hotspot the message arrives over.

If you've read our post on [how identity verification works on Antidosis](/blog/how-we-verify-identities), you'll recognise the same philosophy: trust should be anchored to people, not to infrastructure.

## LXMF: Messages That Travel However They Can

Running on top of Reticulum is **LXMF** — the Lightweight Extensible Message Format. Think of it as a messaging protocol designed for networks that are slow, intermittent, or both.

LXMF messages can be delivered:

- **Directly**, when you're in range of the recipient
- **Via propagation nodes**, which store messages and forward them when a path opens — like a postal service that never sleeps
- **Across mixed media**, without the sender knowing or caring

The best-known LXMF apps today are **Sideband** (Android and desktop) and **NomadNet** (a terminal-based messenger). They're functional rather than flashy — but they demonstrate something important: encrypted messaging that works over a LoRa radio with no internet at all.

## Why It's the Long Game for Community Networks

We want to be honest about where Reticulum sits today. It's **technical**. Setup involves Python, config files, and a willingness to read documentation. The apps are built by engineers, for engineers. Nobody's mum is joining a Reticulum network this weekend.

So why are we writing about it?

Because the problems it solves are the problems community networks eventually hit:

1. **Infrastructure dependence.** Meshes built on a single firmware and a single app work until that app or firmware becomes a bottleneck. Reticulum is a *stack* — many tools, many media, one network.
2. **Identity fragility.** Phone numbers change, accounts get banned, services shut down. Cryptographic identity can't be revoked by anyone but you.
3. **Graceful degradation.** Reticulum doesn't fail when a link dies — it routes around it, over whatever medium remains. That's exactly the property a disaster-resilient network needs.

The mesh firmwares people start with — we compare [Meshtastic and MeshCore](/blog/meshcore-vs-meshtastic-australia) — are where most communities begin. Reticulum is where the ambitious ones end up: a single network spanning LoRa radios, WiFi links, and internet tunnels, carrying everything from chat messages to file transfers to whole websites.

## Where Antidosis Fits

Antidosis today is an exchange platform on the ordinary internet — needs, contracts, reputation, and the [Relay](/exchange/relay) comms surface for coordinating with your neighbours. We're not pretending otherwise.

But every piece of it is designed with an eye on this future. Relay teaches the habits — channels, direct messages, local coordination — that transfer directly to mesh and Reticulum-style networks. The [scenario](/scenario) shows why it matters: a coast-wide comms outage, and a community that keeps coordinating anyway because the network lives in its suburbs, not in a data centre.

The long-term vision is an exchange network that works when nothing else does: needs posted locally, relayed node to node over LoRa, signed with keys that can't be faked, carrying no dependency on towers or servers. Reticulum is the most credible blueprint for that stack we've seen — and the community learning happening around it right now is exactly the preparation that future needs.

If you're curious where to start: our [how-it-works page](/how-it-works) explains the exchange side, the [store](/store) has the LoRa hardware that gets you on the air today, and [What Is LoRa?](/blog/what-is-lora-radio-explained) covers the radio fundamentals Reticulum builds on.

## The Bottom Line

Reticulum asks a simple question: *what if the network didn't need the internet?*

Not as a protest, not as a novelty — as engineering. Any medium, cryptographic identity, messages that find their own way. It's technical today, and it won't be everyone's first step. But for a community thinking seriously about communication that survives storms, fires, and failed infrastructure, it's the most important project most Australians have never heard of.

---

**The internet is a wonderful thing. Reticulum is what you build when you can't assume it.** That's a future worth preparing for.
    `.trim(),
};

export default post;
