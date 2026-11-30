import type { BlogPost } from "../blog-types";

const post: BlogPost = {
  slug: "off-grid-communication-options-compared",
  title: "Off-Grid Communication in Australia: Every Option Compared",
  excerpt:
    "Mobile coverage gaps, satellite messengers, UHF CB, HF radio, LoRa mesh and Reticulum — an honest comparison of what actually works when the towers are down, and which layers suit households, streets and towns.",
  publishedAt: "2026-11-27",
  author: "antidosis",
  tags: ["mesh", "radio", "off-grid", "resilience"],
  readingTime: "8 min read",
  content: `
# Off-Grid Communication in Australia: Every Option Compared

Australia is a country where the phone stops working twenty minutes after the bitumen ends — and sometimes, after a storm, in suburbs that had perfect reception yesterday. So what are the real options for staying in touch when the mobile network isn't there? Here's an honest comparison — what each technology does, what it costs, and where it fits.

## The Short Version

| Option | Rough cost | Range | Data type | Best for |
|---|---|---|---|---|
| Mobile (with gaps) | Existing plan | Where towers exist | Everything | Daily life, cities, most towns |
| Satellite messenger | ~$300–700 device + subscription | Global | Short text, SOS | Bushwalkers, remote travel |
| UHF CB radio | ~$100–400 per radio | A few km, line-of-sight | Voice | Vehicles, local convoys, emergencies |
| HF radio | ~$500–2,000+ | Hundreds to thousands of km | Voice, some data | Remote outback, serious comms |
| LoRa mesh (Meshtastic/MeshCore) | ~$30–80 per node | Street to town, hop by hop | Text, GPS, small data | Neighbourhoods, families, local networks |
| Reticulum | Varies | Depends on transport | Flexible data | Technical users, custom networks |

No single option wins. The smart approach is **layers** — and the right layers depend on whether you're planning for a household, a street, or a town.

## Mobile: Great Until It Isn't

**Strengths:** You already have it, and it carries voice, text, photos and maps. In metro areas and most regional towns, it's excellent.

**Weaknesses:** It depends entirely on towers, backhaul and power. In a flood or fire, towers lose power, get damaged, or are overwhelmed by everyone calling at once. Coverage maps also flatter to deceive.

**Honest verdict:** Mobile is your primary network, not a resilience plan. If your only plan is "I'll call someone," you don't have a plan — you have a hope.

## Satellite Messengers: Global Reach, Subscription Price

Devices like Garmin's inReach range or ZOLEO connect directly to satellite constellations. They send and receive short text messages from literally anywhere — ocean, desert, deep bush — and most include an SOS function that alerts a rescue coordination centre.

**Strengths:** Works anywhere with sky view. Genuinely life-saving SOS capability.

**Weaknesses:** The costs stack up — a few hundred dollars for the device, plus a monthly subscription, often with per-message limits on cheaper plans. It's a one-to-one tool, not a community network: great for "I'm fine, coming home Sunday," useless for coordinating a street.

**Honest verdict:** Excellent for individuals who travel remote. The wrong shape for community resilience.

## UHF CB Radio: The Australian Classic

UHF CB operates around 477 MHz across 80 channels. It's **licence-free** in Australia under the ACMA class licence, which is why it became the default radio of farmers, truckies, caravanners and 4WD clubs nationwide.

**Strengths:** Cheap and rugged. No licence, no subscription. Instant voice — press the button and talk. A whole street can share one channel, which makes it naturally communal.

**Weaknesses:** Line-of-sight. A handheld might do a kilometre or two in suburbia; a vehicle with a good antenna can do considerably more, and hilltop repeaters extend things further, but hills and buildings are unforgiving. Voice-only — nothing written down, no routing. And everyone shares the same 80 channels, so busy areas get congested.

One important convention: **channel 5 is the nationally designated emergency channel**, and because of how duplex repeaters work, channel 35 (its paired channel) also carries emergency traffic. Leave them clear unless it's a genuine emergency — more detail in our [emergency radio guide](/blog/emergency-radio-uhf-cb-mesh-australia).

**Honest verdict:** The best cheap voice layer for a street or a convoy. Every household on the Coast should arguably have one handheld. But it's not private, not addressable, and not data.

## HF Radio: Serious Range, Serious Commitment

HF (high frequency, roughly 3–30 MHz) bounces off the ionosphere, which is how it covers hundreds or thousands of kilometres without any infrastructure at all. It's the technology of the Royal Flying Doctor Service and outback stations for a reason.

**Strengths:** Continental range with zero infrastructure. Proven over decades.

**Weaknesses:** Licensing. Most HF services require an ACMA licence of some kind, and amateur bands require an amateur licence and callsign. Equipment is bulkier and pricier, antennas are long, and getting good takes practice. This is a hobby or a profession, not a weekend purchase.

**Honest verdict:** Remarkable capability, wrong scale for neighbourhood resilience. Learn it if it fascinates you; don't buy it to talk to your street.

## LoRa Mesh: The Neighbourhood Layer

LoRa mesh radios — running open firmware like Meshtastic or MeshCore — are small, cheap radio nodes that pass encrypted text messages between each other, hop by hop. No towers, no internet, no subscription. If your message can't reach its destination directly, a neighbouring node relays it.

**Strengths:** Very cheap per node (roughly the price of a pizza night per radio). Battery-sipping — nodes run for days on a charge or indefinitely on a small solar panel. Text-based, so messages are short, clear and logged. Every node you add extends the network: the community literally builds the infrastructure by participating.

**Weaknesses:** Low data rate — this is text and GPS coordinates, not photos and video. Range per hop is modest in built-up areas, so density matters: a mesh with five nodes is a toy, a mesh with fifty is a network. Setup takes a little tinkering, though modern apps have made it far friendlier than it was.

**Honest verdict:** The missing layer between "shout to a neighbour" and "satellite subscription." It's exactly the scale Australian communities are made of — households, streets, suburbs. This is the layer we're investing in at Antidosis: our [store](/store) carries mesh nodes and gear, and our [scenario story](/scenario) shows what a mesh-connected Coast could look like when the towers go quiet (it's an illustrative scenario, not a live product claim).

## Reticulum: The Flexible Power Tool

Reticulum is a newer, more general networking stack. Where LoRa mesh firmware is purpose-built for "text over cheap radios," Reticulum is a full network protocol that can run over LoRa, packet radio, serial links, Wi-Fi, the internet — almost anything.

**Strengths:** Genuinely flexible, encrypted end to end, and able to bridge wildly different links into one network.

**Weaknesses:** Technical. This is for people who enjoy reading documentation and debugging at the command line. The ecosystem is young and rough around the edges.

**Honest verdict:** The enthusiast's choice, and possibly the architecture of future resilient networks. Not where a beginner should start.

## Which Layers Make Sense at Each Scale

**Household:** A mobile plan (with offline maps downloaded), one or two UHF CB handhelds in the drawer, and a family contact plan that doesn't assume phones work. If you hike or travel remote, add a satellite messenger.

**Street:** A shared UHF channel everyone knows, a phone tree, and — the big upgrade — a handful of LoRa mesh nodes so text flows even when the mobile network is down. Five households with nodes and a couple of solar relay nodes on high points is a genuine neighbourhood network.

**Town:** A town-wide LoRa mesh with well-placed relay nodes can carry community coordination traffic independent of commercial infrastructure. Combined with UHF CB for voice and official emergency channels, it's a layered system with no single point of failure.

## The Takeaway

Off-grid communication in Australia isn't one product; it's a stack. Mobile for daily life, satellite for the lone traveller, UHF CB for local voice, HF for the serious distance, and LoRa mesh for the neighbourhood scale that used to have nothing.

The cheapest and most overlooked layer is the local one — because it gets stronger every time a neighbour joins. If you want to be part of building it on the Central Coast, start with a node from the [store](/store), meet the people you're meshing with on [the exchange](/exchange), and see the bigger picture in our [scenario](/scenario).

---

*Radio in Australia is regulated by the ACMA. UHF CB is licence-free under the class licence; amateur and most HF operation require licences. In an emergency always call 000 first and follow the directions of emergency services — radios and meshes are a complement, never a replacement.*
  `.trim(),
};

export default post;
