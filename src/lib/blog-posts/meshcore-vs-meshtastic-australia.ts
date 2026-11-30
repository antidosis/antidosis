import type { BlogPost } from "../blog-types";

const post: BlogPost = {
  slug: "meshcore-vs-meshtastic-australia",
  title: "MeshCore vs Meshtastic: Which Off-Grid Mesh Suits Australia?",
  excerpt:
    "Two open-source firmwares, one LoRa radio chip, and a lot of confusion. A plain-English comparison of Meshtastic and MeshCore — and which one suits Australian neighbourhoods, bushwalkers, and community builders.",
  publishedAt: "2026-11-10",
  author: "antidosis",
  tags: ["mesh", "lora", "meshtastic", "meshcore", "radio"],
  readingTime: "8 min read",
  content: `
# MeshCore vs Meshtastic: Which Off-Grid Mesh Suits Australia?

If you've been looking at off-grid messaging in Australia, you've hit the same fork in the road everyone does: **Meshtastic or MeshCore?**

Both run on the same cheap LoRa radio hardware. Both let you send text messages with no internet, no phone tower, and no monthly fee. Both are open source. And both will happily relay your message across a neighbourhood — or a state — node by node.

But they're built on different ideas about how a mesh should work. Here's the honest comparison.

## The Short Version

- **Meshtastic** is the established option: a big community, polished phone apps, and a simple flooding mesh that's easy to understand and easy to join.
- **MeshCore** is the newer option: designed from the ground up around dedicated repeaters, so large networks stay fast and uncongested.
- **Both work in Australia** on the 915 MHz band — the same hardware runs either firmware, and switching between them takes minutes.

If you want the details — and a recommendation — keep reading.

## Meshtastic: The Big, Friendly One

Meshtastic started as a hobby project around 2020 and has grown into the most popular off-grid mesh firmware in the world.

Its design is simple: **every node rebroadcasts every message** (up to a set number of hops). This is called a flooding mesh. If Alice wants to message Bob, her node shouts the message, every node in earshot shouts it again, and eventually it reaches Bob — even if there's no direct path between them.

What Meshtastic gets right:

- **Companion apps.** Android, iOS, and web apps connect to your node over Bluetooth. Your phone is the keyboard and screen; the node is the radio.
- **Encrypted channels.** Channels are protected with a pre-shared key, so your group's messages aren't readable by randoms who wander into range.
- **Huge community.** Thousands of nodes are on the public map, documentation is deep, and almost any question has already been answered somewhere.
- **Cheap, abundant hardware.** Heltec, LilyGo, and RAK boards run it out of the box.

The trade-off is in the flooding. In a small network — a family, a campsite, a handful of neighbours — flooding is perfectly fine. But as a network grows, every message gets rebroadcast by every node, and the shared radio channel gets busy. Airtime becomes the scarce resource, and a dense Meshtastic network can start to feel congested.

## MeshCore: The Newer Contender

MeshCore is a newer firmware, created by developer Scott Powell and first released in 2025. It looks at the congestion problem and makes a different bet: **separate the roles.**

In a MeshCore network, there are distinct kinds of node:

- **Companion radios** — the node paired with your phone, like Meshtastic.
- **Repeaters** — dedicated, always-on nodes whose whole job is to carry traffic. Think of them as the infrastructure.
- **Room servers** — store-and-forward nodes that hold messages like a bulletin board, so people can pick up messages when they come into range.

Routing is a hybrid. When a node doesn't know the way to a destination, it floods — but it also collects **adverts** (short announcements from repeaters) and learns efficient paths. Once a route is known, messages travel along it directly instead of being shouted to everyone.

The result: far less wasted airtime, and networks that scale from a few friends to a whole region without choking. The cost is a smaller community and a younger ecosystem — the apps and docs are good but not as battle-tested as Meshtastic's.

## The Australian Context

A few things matter specifically here:

- **The band is 915 MHz.** Australia shares the 915–928 MHz ISM band with the US (as AU915), so most hardware sold locally is already built for it. In both firmwares, set the region to Australia/AU915 on first boot — don't leave it on the US or EU default.
- **Keep it class-licence legal.** LoRa gear operates under the ACMA's low-interference class licence conditions, which cover things like transmit power and spurious emissions. Off-the-shelf nodes used as intended are fine. Where people get into trouble is modifying gear — cranking transmit power or bolting on a high-gain antenna can push you over the limit. This is general information, not legal advice; the ACMA website has the current conditions.
- **Duty cycle is a good habit, not just a rule.** Overseas mesh communities deal with strict duty-cycle limits; Australia's regime is different, but the principle holds either way — the air is shared, and every unnecessary transmission slows everyone down. MeshCore's design leans into this; Meshtastic users manage it with sensible hop limits and channel settings.

## Which One Should You Choose?

**A neighbourhood mesh with friends and family:** Either works. Meshtastic is the faster start — everyone installs the app, picks a channel, done. If the network grows past a dozen or so active nodes, MeshCore's repeater model starts paying off.

**Bushwalking and through-hiking:** Meshtastic's app simplicity wins for most hikers. Small groups, short bursts of messaging, no infrastructure to maintain. If you hike the same corridor regularly with others, a MeshCore repeater on a high point changes the game — suddenly the whole trail has coverage.

**Community infrastructure — the long game:** This is where MeshCore shines. Dedicated repeaters on rooftops and hills, room servers holding messages for people who check in later, and routing that doesn't melt down as the network grows. It's more setup, but it's the architecture you want if the goal is a resilient regional network rather than a group chat.

Honestly? Run both. The hardware is the same — a node flashed with Meshtastic today can run MeshCore tomorrow. Plenty of Australian mesh builders keep a foot in each camp while the ecosystem shakes out.

## Getting Started on the Coast

Every node in the [Antidosis store](/store) ships flashed and configured for the Australian AU915 band, so you're legal and on the right frequency out of the box. If you want to see what a coast-wide mesh could actually look like — suburbs relaying messages to each other when the towers are down — have a wander through [the scenario](/scenario), our illustrative walkthrough of a comms outage on the Central Coast.

New to LoRa entirely? Start with our plain-English explainer, [What Is LoRa?](/blog/what-is-lora-radio-explained). And if you're thinking about emergency comms more broadly, the [household blackout plan](/blog/blackout-communication-plan-australia) puts mesh in context alongside UHF CB and good old-fashioned meeting points.

---

**The bottom line:** Meshtastic is where most people should start. MeshCore is where serious networks are heading. In Australia, on 915 MHz, either one puts a genuinely useful off-grid tool in your pocket — and that's the point.
    `.trim(),
};

export default post;
