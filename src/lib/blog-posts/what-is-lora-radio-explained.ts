import type { BlogPost } from "../blog-types";

const post: BlogPost = {
  slug: "what-is-lora-radio-explained",
  title: "What Is LoRa? Long-Range, Low-Power Radio Explained for Australians",
  excerpt:
    "Chirps, spread spectrum, and why a $40 radio can reach across town on a coin cell's worth of power. A plain-English guide to LoRa, LoRaWAN, and the mesh firmwares built on top — with honest range expectations for suburbia and the bush.",
  publishedAt: "2026-11-12",
  author: "antidosis",
  tags: ["lora", "radio", "mesh", "explainer"],
  readingTime: "7 min read",
  content: `
# What Is LoRa? Long-Range, Low-Power Radio Explained for Australians

Somewhere on the Central Coast right now, a palm-sized radio running on a small battery is sending a text message across town. No phone tower. No WiFi. No internet. Just radio, chirping away at a frequency most people have never heard of.

That radio is speaking **LoRa** — and it's the technology underneath every off-grid mesh device we stock, including the nodes in the [Antidosis store](/store).

This is the plain-English explanation of what LoRa actually is, why it works so well, and what it can (and can't) do.

## The One-Minute Version

- **LoRa** is a radio modulation technique — a way of encoding data onto a radio wave — designed for very long range and very low power.
- It trades **speed** for **distance and battery life**. You won't stream video over it. You can send text, sensor readings, and GPS coordinates for kilometres.
- It runs in **licence-free radio bands**. In Australia, that's 915 MHz.
- **LoRaWAN** and mesh firmwares like Meshtastic and MeshCore are different systems *built on top of* the same LoRa radio trick.

That's the whole picture in four bullet points. The rest of this post is just unpacking them.

## Chirps, Not Shouts

Most radio you know — FM broadcast, WiFi, Bluetooth — works by wobbling a steady tone up and down very fast to encode data. It works, but the signal is fragile: if it gets weaker than the background noise, it's gone.

LoRa does something cleverer. Instead of a steady tone, it transmits **chirps** — signals that sweep smoothly up or down in frequency, like a bird call or a slide whistle. Each chirp carries a small piece of data, and because the chirp covers a spread of frequencies over time, a receiver can pick it out even when the signal is buried below the noise floor.

This technique is called **chirp spread spectrum** (CSS). The LoRa name is a pun on it: *Long Range*, chirped.

You don't need to remember the acronym. Just picture it: instead of shouting one note and hoping it carries, LoRa sings a little tune that a listening radio can recognise even from a whisper.

## Why It Travels Kilometres on Milliwatts

Three properties combine to make LoRa ridiculously efficient:

1. **Below-noise reception.** Because chirps are decodable under the noise floor, a LoRa receiver can hear signals that are effectively inaudible to conventional radios. Range is mostly about how faint a whisper you can still understand.
2. **Tiny data rates.** LoRa sends data slowly — think a few words per second at long range, not megabits. Slow is fine for text messages and sensor readings, and slow means each chirp gets more energy, which means more range.
3. **Short transmissions.** A LoRa device is asleep almost all the time. It wakes, chirps a message in a fraction of a second, and goes back to sleep. That's how nodes run for days or weeks on a small battery.

The result is the unusual combination the name promises: **long range and low power at the same time.** Conventional radios usually make you pick one.

## LoRa, LoRaWAN, and Mesh Firmwares — What's the Difference?

This trips up almost everyone, so let's be clear:

| Name | What it actually is |
|---|---|
| **LoRa** | The radio trick itself — chirp spread spectrum. Just the physical layer. |
| **LoRaWAN** | A network protocol built on LoRa for sensors and Internet-of-Things devices. Devices talk to gateways, gateways talk to servers on the internet. Great for agriculture and smart cities; needs that gateway-and-server infrastructure. |
| **Meshtastic / MeshCore** | Open-source firmwares that use LoRa radios directly, with no internet infrastructure at all. Devices relay messages to each other, node to node — a true peer-to-peer mesh. |

LoRaWAN is LoRa with a phone network's shape: everything funnels through gateways to a server. Mesh firmwares are LoRa with a neighbourhood's shape: everyone helps carry everyone else's messages. For community resilience and off-grid communication, the mesh model is the interesting one — it's what we compare in [MeshCore vs Meshtastic: Which Suits Australia?](/blog/meshcore-vs-meshtastic-australia).

There's also [Reticulum](/blog/reticulum-network-explained), a full networking stack that can run over LoRa — that's the deeper end of the pool, covered in its own post.

## Real Ranges: Suburbia vs the Bush

The number everyone asks for is range, and the honest answer is: **it depends entirely on terrain.**

- **Suburban Central Coast** (houses, trees, gentle hills): expect a kilometre or two between handheld nodes at street level. Two to three kilometres is common with a bit of elevation.
- **Waterfront to waterfront** across an open stretch of Brisbane Water or Tuggerah Lake: much further — radio loves open water.
- **Bush and ridgelines** with line of sight: 10 km or more is routine, and long-range records between hilltops run far beyond that.
- **Inside buildings:** walls and roofs eat signal. A node in the garage may not reach one in the house next door; the same node by a window might reach the next suburb.

The golden rule: **height and line of sight beat power.** A node on a roof or a hill will outperform a more expensive node in a valley, every time. This is why community mesh networks put repeaters on high points.

## What a Node Actually Is

Strip the mystique away and a mesh node is simple:

- A small **microcontroller** (a tiny computer, like an Arduino's bigger cousin)
- A **LoRa radio chip** tuned to the right band — 915 MHz in Australia
- An **antenna**, a **battery**, and usually a **Bluetooth link** to your phone
- **Firmware** — Meshtastic or MeshCore — that turns it into a messaging device

Your phone is the keyboard and screen; the node is the radio. You type a message in the app, the node chirps it out, and other nodes relay it hop by hop until it reaches its destination — even with no tower, no internet, and no grid.

## Why Australians Are Paying Attention

Australia is a country of long distances, sparse coverage, and weather that regularly takes infrastructure out. Mobile towers fail in storms and fires. NBN needs power. But a mesh of cheap LoRa nodes, kept alive on batteries and solar, keeps a neighbourhood talking through all of it.

That's not a hypothetical — it's the exact scenario we walk through in [When the Coast Goes Quiet](/scenario), our illustrative story of a Central Coast comms blackout coordinated over a community mesh. And it's why mesh sits alongside UHF CB and a charged power bank in our [household blackout communication plan](/blog/blackout-communication-plan-australia).

## The Bottom Line

LoRa is a radio that whispers across town. It's slow, it's simple, and it sips power — and those three "weaknesses" are exactly what make it the most practical off-grid communication technology Australians can buy today.

If you want to hold one: the [Antidosis store](/store) ships nodes flashed and configured for the AU915 band. If you want to understand the whole stack first, our [how-it-works page](/how-it-works) explains how mesh fits into the Antidosis network, and the [scenario](/scenario) shows what it's for.

---

**One radio, one chirp, one neighbourhood at a time.** That's LoRa.
    `.trim(),
};

export default post;
