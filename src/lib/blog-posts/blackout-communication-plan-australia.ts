import type { BlogPost } from "../blog-types";

const post: BlogPost = {
  slug: "blackout-communication-plan-australia",
  title: "When the Power Goes Out: A Household Communication Plan for Australia",
  excerpt:
    "Storms, fires, and cyclones take out towers and power at the same time — exactly when your family needs to talk. A layered, practical communication plan: power banks, UHF CB, a LoRa mesh node, and a plan on paper.",
  publishedAt: "2026-11-16",
  author: "antidosis",
  tags: ["emergency", "safety", "mesh", "radio", "guide"],
  readingTime: "8 min read",
  content: `
# When the Power Goes Out: A Household Communication Plan for Australia

Every Australian household knows the drill. The storm front rolls in, the lights flicker, then the whole street goes dark. The fridge falls silent. And within an hour or two, something else happens — something most people don't expect:

**The phones stop working too.**

Mobile towers run on mains power with limited battery backup, and the NBN needs power at your house *and* at the exchange. When a serious storm, bushfire, or flood takes out local infrastructure, mains power and telecommunications tend to fail together — right when your family most needs to coordinate.

This post is a practical, layered communication plan for that scenario. No doom, no gadget worship — just the same common-sense layering that emergency services themselves use.

## What Actually Fails (From Past Blackouts)

Without dwelling on any single event: Australian communities have been through this repeatedly — major storms on the east coast, bushfires in fire seasons, cyclones up north. The pattern is consistent:

- **Mobile coverage dies within hours.** Towers have battery backup, but it's measured in hours, not days.
- **The NBN goes down with your power.** The fibre might survive; the equipment in your house doesn't work without electricity.
- **Recharging becomes the bottleneck.** A phone with no network is still useful — but only while it has charge.
- **Information gets scarce.** With power, internet, and mobile all out, people genuinely don't know if the evacuation centre is open or whether Nan two suburbs over is okay.

The lesson isn't that modern infrastructure is bad — it's remarkable. The lesson is that it's **centralised**, and centralised systems fail in big chunks. The fix is layering in alternatives that don't share those failure points.

## Layer 1: Power — Keep Devices Alive

Everything else in this plan depends on having *some* electricity. This is the cheapest and highest-value layer:

- **Charged power banks.** Keep two or three in a drawer, topped up. A decent 20,000 mAh bank recharges a phone several times. Check them every few months — they self-discharge.
- **Car charging.** A car USB port or 12V socket can keep phones and radios alive indefinitely, as long as you run the engine sensibly and don't flatten the starter battery.
- **A small solar panel.** Folding 20–30W panels are cheap now and will keep phones, power banks, and radio nodes topped up through a multi-day outage. Even on overcast days they produce useful power.
- **Battery torches and a battery radio.** A hand-crank or battery AM/FM radio keeps you connected to ABC emergency broadcasts when everything digital is down. Old technology, still the backbone of emergency information in Australia.

## Layer 2: Voice — UHF CB Radio

When the mobile network is down, **UHF CB radio** is the fastest way to talk to the people around you:

- **Licence-free.** In Australia, UHF CB operates on 477 MHz and requires no licence. It's legal, simple, and built for exactly this.
- **80 channels.** Channel 5 is the recognised emergency channel; channels 1–4 are traditionally for highway/truck use. Agree on a channel with your family and neighbours in advance.
- **Handhelds are cheap.** A pair of 2–5 watt handhelds costs less than a family dinner out. Range is a few kilometres in suburbia, more with elevation.
- **It works off the grid.** Charge the handhelds, keep them in the glovebox or the emergency drawer, and they just work.

UHF CB won't reach your cousin in Newcastle — but it will reach the neighbour two streets over whose tree is on the fence, and that's often the conversation that matters most in the first 48 hours.

## Layer 3: Text — A LoRa Mesh Node

Voice is great, but text has its own superpower: **it doesn't need both parties awake at the same time, and it travels further through relays.**

A LoRa mesh node — a small radio running firmware like Meshtastic or MeshCore — lets your household and neighbourhood exchange text messages with no towers and no internet. Each node relays messages for the others, so coverage grows as more neighbours join. We explain the technology in plain English in [What Is LoRa?](/blog/what-is-lora-radio-explained), and compare the two main firmwares in [MeshCore vs Meshtastic](/blog/meshcore-vs-meshtastic-australia).

Why mesh earns a place in the plan:

- **Multi-hop range.** A message that can't reach across the suburb directly can relay through three or four nodes and get there anyway.
- **Runs for days on a battery.** Nodes sip power — a small battery or a $15 solar panel keeps one alive through a long outage.
- **It scales with your street.** One node is a curiosity. Ten nodes across your suburb is a community network that works when nothing else does.

Nodes in the [Antidosis store](/store) ship flashed and configured for the Australian band, so there's no fiddly setup — charge it, pair it with your phone, and you're on the mesh.

## Layer 4: A Plan on Paper

The most reliable layer costs nothing and never runs out of battery:

- **Agreed meeting points.** Two of them: one near home (the letterbox, the corner) and one out of the area (a relative's place, a landmark) in case the whole suburb is affected. Everyone knows both.
- **An out-of-area contact.** When local networks are down or overloaded, calls to distant numbers sometimes still get through. Nominate one interstate person as the family message hub — everyone checks in with them; they relay between you.
- **Offline copies of key numbers.** A laminated card in every wallet: family numbers, the SES (132 500), your insurer, your power distributor's outage line, and your out-of-area contact. Don't rely on a phone that might be flat.
- **A household trigger.** Agree on simple rules in advance: *"If the power's out more than 6 hours, we switch to UHF channel 14 at the top of each hour."* Decisions made calmly in advance beat decisions made in the dark.

## Practise Before You Need It

A plan that exists only in this blog post is worth nothing. Once or twice a year — storm season is a good prompt — pull the power banks out and top them up, do a UHF range check down the street, send a test message over the mesh, and ask the kids (or the grandparents) to recite the meeting points and the out-of-area contact.

Ten minutes of practice is the difference between a plan and a wish.

## Why Mesh and Local Networks Matter Beyond Your Household

Here's the bigger picture. A household plan keeps *your* family coordinated. But outages are shared events — the whole suburb is in it together, and the recovery is a community effort: who's cut off, who's got a generator, whose fence is down, who needs checking on.

That's where mesh and local exchange networks reinforce each other. A mesh carries the "is everyone okay?" traffic. A local exchange platform — like the [Antidosis exchange](/exchange) — is where those needs get matched with people who can meet them: the neighbour with the chainsaw, the retiree with a chest freezer full of ice, the tradie with a spare generator. Our [scenario walkthrough](/scenario) plays out exactly this: the coast goes quiet, and a community that prepared keeps coordinating anyway.

If you haven't already, read our [safety guidance](/safety) and the [how-it-works overview](/how-it-works) — the same trust and verification that keep everyday exchanges safe are what make emergency coordination trustworthy.

## The Bottom Line

You don't need to prepare for the apocalypse. You need to prepare for a wet Tuesday in February when the storm takes the suburb out for two days. That's not paranoia — it's the coast's recent history.

- **Power:** power banks, car charging, a small solar panel
- **Voice:** UHF CB handhelds, channel agreed in advance
- **Text:** a LoRa mesh node, joined to your street's mesh
- **Paper:** meeting points, an out-of-area contact, key numbers offline

Four layers. Each one cheap. Each one independent of the infrastructure that fails. Build them once, check them twice a year, and the next blackout becomes an inconvenience instead of a crisis.

---

**Start with one layer this week.** A power bank and a printed card cost less than takeaway. And when you're ready for the mesh layer, the [store](/store) has nodes ready to go — flashed, legal, and listening for your neighbours.
    `.trim(),
};

export default post;
