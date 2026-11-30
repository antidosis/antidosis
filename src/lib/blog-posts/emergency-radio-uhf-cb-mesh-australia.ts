import type { BlogPost } from "../blog-types";

const post: BlogPost = {
  slug: "emergency-radio-uhf-cb-mesh-australia",
  title: "Emergency Radio in Australia: UHF CB, Mesh Networks and What Actually Works",
  excerpt:
    "When the towers go down, what's left? UHF CB basics (477 MHz, 80 channels, the channel 5 emergency convention), marine VHF, why SMS collapses in disasters while low-bandwidth mesh text survives, and how to build a family radio plan.",
  publishedAt: "2026-12-01",
  author: "antidosis",
  tags: ["safety", "radio", "mesh", "resilience"],
  readingTime: "8 min read",
  content: `
# Emergency Radio in Australia: UHF CB, Mesh Networks and What Actually Works

Every Australian who lived through the 2019–20 fires, the 2022 floods, or any of the storms in between knows the moment: the power flickers, the phone shows "No Service," and the information you need most suddenly has nowhere to come from.

Emergency radio exists for exactly that moment. But "radio" covers a lot of territory. Here's what actually works, what the rules are, and how to build a family plan that holds up when the infrastructure doesn't.

**One thing first, and it matters:** in any genuine emergency, call 000, and follow the advice of emergency services — the NSW SES, the RFS, your local council and official broadcasters. Everything below is a complement to official channels, never a replacement for them.

## UHF CB: The Everyday Australian Radio

UHF CB is the workhorse of Australian radio. It operates around **477 MHz**, across **80 channels**, and — crucially — it's **licence-free** for personal use under the ACMA class licence. You can walk into a store, buy a handheld for around a hundred dollars, and legally use it the same day.

### What it's good at

- **Local voice, instantly.** Press the button, talk. No dialling, no network, no subscription.
- **One-to-many.** Everyone on the same channel hears the same message — perfect for a street, a convoy or an emergency coordination net.
- **Rugged and cheap.** Handhelds survive gloveboxes, toolboxes and kids.

### What it's not good at

- **Range.** UHF is line-of-sight. A handheld in suburbia might manage a kilometre or two; a vehicle with a proper antenna and some elevation can do much better. Hills, buildings and trees all take their cut.
- **Privacy.** Anyone on the channel hears everything. Assume every transmission is public.
- **Text and data.** It's voice only — in a noisy, emotional moment, spoken messages get misheard.

### The channel 5 convention — know this one

By national convention (and under the terms of the class licence), **channel 5 is reserved for emergency communications**. Its duplex partner, **channel 35**, is also reserved, because channel 5 works through repeaters by transmitting on 35 and receiving on 5 — so emergency traffic through a repeater occupies both.

The practical rules are simple:

- **Keep 5 and 35 clear** unless there is a genuine emergency
- If you hear an emergency call on any channel, **stop transmitting** and let it proceed
- In an emergency, transmit clearly: who you are, where you are, what's wrong, what you need

It's a convention that only works because most people respect it. Be one of the people who does.

## Marine VHF: A Quick Word for the Boating Coast

If you spend time on the water — and plenty of Coasties do — marine VHF is a separate system worth knowing. **Channel 16 (156.8 MHz)** is the international distress, safety and calling channel, monitored by volunteer marine rescue and authorities. Marine VHF in Australia generally requires a marine radio operator's certificate, and carriage requirements depend on your vessel and waters — check before you buy. Like UHF it's line-of-sight, but over water that often means tens of kilometres.

If boating is part of your life, get the training and certificate — a clear mayday call and a confused one are very different things.

## Why SMS Fails in Disasters (and What Succeeds Instead)

Here's a pattern that repeats in almost every major Australian disaster: the mobile network doesn't just lose coverage — it gets **congested**. In the first hour of a flood, tens of thousands of people simultaneously call, text and stream. The remaining towers — some on backup power, some with damaged backhaul — are asked to carry many times their normal load. Calls fail, texts queue for hours, and "sent" doesn't mean "delivered."

This is why the most resilient communication systems in disasters share a trait: **they don't depend on the congested network at all.**

This is where low-bandwidth mesh radio earns its place. LoRa mesh devices (running open firmware like Meshtastic or MeshCore) send short encrypted text messages directly between radios, hop by hop — no towers, no internet. The data rate is tiny — telegrams, not TikTok — and that's exactly why it works: a few hundred bytes squeezes through where a congested mobile network can't fit a photo.

The trade-offs are real: text only and short text at that; local scale, growing by adding nodes; and a bit of setup — an evening, not an afternoon. But for "tell my street I'm okay, ask who needs help, coordinate the sandbag run," it's the right tool. You can see the kind of scenario this enables in our [interactive mesh story](/scenario) (an illustrative scenario, not a live product), and the hardware itself is in our [store](/store).

## Building a Family Radio Plan

A radio you haven't planned around is a gadget. A plan takes an hour to write and pays off forever. Here's a template:

### 1. Choose your gear

- **Every household:** one or two UHF CB handhelds (rechargeable, with a car charger and spare batteries)
- **Boaters:** a marine VHF setup with proper certification
- **The ambitious:** a couple of LoRa mesh nodes, one kept charged and one solar-powered if possible

### 2. Agree on channels and timing

- Pick a primary family channel (any channel except 5 and 35) and a backup in case it's busy
- Agree on a check-in schedule for emergencies — for example, on the hour — so nobody sits with a radio pressed to their ear all day
- Write it down and put a copy with the radios

### 3. Practise once

Do a five-minute radio check one weekend: one person at home, one at the shops. Learn the buttons while it's calm, because learning them during a storm is miserable.

### 4. Include the non-radio layers

Radios are one layer. Your plan should also cover a family contact tree (including one out-of-area contact — local networks fail together, while a cousin in Melbourne can relay messages), a meeting point if home isn't safe, and who checks on elderly relatives or neighbours living alone.

### 5. Know the official channels

Keep these written down too: 000 for emergencies, the SES for storm and flood assistance, and the ABC's local radio frequency for your area — the national broadcaster's emergency broadcasts remain one of the most reliable information sources when everything else is down.

## How Mesh Complements Official Channels (Not Replaces Them)

It's worth being precise about where community radio and mesh fit, because overclaiming here is dangerous:

- **Official channels decide.** Evacuation orders, emergency warnings and rescue coordination belong to emergency services. Full stop.
- **Community radio informs and reassures.** "Water's over the bridge at the end of our street," "the evacuation centre is open at the surf club," "Nan's house is fine, power's out but she's okay" — this is the traffic that official channels don't carry and families desperately need.
- **Mesh extends the reach of both.** A message passed neighbour-to-neighbour by radio can reach a phone that works, which can reach 000. The layers stack.

The healthiest way to think about it: emergency services are the spine, and community radio and mesh are the capillaries. The spine does the heavy lifting; the capillaries make sure nothing at the edges is cut off.

## Start Before the Sky Turns Grey

The worst time to buy a radio is when the warning is already on the news. Everything above is cheap, legal and learnable in an evening:

1. Buy a UHF handheld and find out what the channels sound like in your suburb
2. Write the family plan — one page, on the fridge
3. If you're keen, add a mesh node or two — our [store](/store) is the place to start, and [the exchange](/exchange) is where to find neighbours doing the same

And when the next big weather event rolls up the coast — because there will be one — you'll be a node, not a black spot.

---

*Radio use in Australia is regulated by the ACMA. UHF CB is licence-free under the class licence; marine VHF requires an operator's certificate; amateur bands require an amateur licence. In any emergency call 000 and follow the directions of emergency services — this article is general information, not emergency advice.*
  `.trim(),
};

export default post;
