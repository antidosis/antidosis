import type { BlogPost } from "../blog-types";

const post: BlogPost = {
  slug: "lets-australia-local-exchange-trading",
  title: "LETS in Australia: The Community Currency Movement That Came Before",
  excerpt:
    "Long before apps, Australians were trading services on local credits through LETS groups — hundreds of them at the peak. What they got right, what broke, and why the idea was ahead of its tools.",
  publishedAt: "2026-11-18",
  author: "antidosis",
  tags: ["history", "community", "barter", "guide"],
  readingTime: "7 min read",
  content: `
# LETS in Australia: The Community Currency Movement That Came Before

If you've ever said "I'd rather trade than pay," you're part of a long Australian tradition — even if you didn't know it.

In the 1990s, hundreds of communities across Australia ran something called a **Local Exchange Trading System** — LETS for short. Neighbours traded haircuts for home repairs, massage for maths tutoring, and jam for babysitting. No cash changed hands. Instead, trades were recorded in a local currency that only existed inside the group.

It was, in every way that matters, a barter marketplace. It just ran on paper ledgers and telephone trees instead of phones and apps.

This is the story of what LETS got right, where it broke down — and why the same idea, rebuilt with modern tools, is worth another look.

## Where LETS Came From

The idea traces back to **Michael Linton**, a community activist in the Comox Valley on Vancouver Island, Canada. In **1983**, facing a region hit hard by unemployment and a recession, Linton and his neighbours built the **Comox Valley LETSystem** — a directory of skills and services where trades were recorded in a local unit called the "green dollar."

The clever part wasn't the trading. People have always traded. The clever part was the **unit of account**. In the LETSystem, a trade didn't need to be equal in one moment. You could do four hours of gardening today, bank the credit, and spend it months later on someone's accounting help. The system itself — not a match on the day — guaranteed you'd get value back.

The model spread fast. Through the late 1980s and 1990s, LETS groups popped up across Canada, the UK, New Zealand, and Australia.

## The Australian Wave

Australia took to LETS with enthusiasm. Through the 1990s, local groups formed in suburbs and towns all over the country — Sydney's inner west, regional Victoria, South Australia, Queensland coastal towns. At the movement's peak, there were hundreds of active groups around the country, each with its own name, its own currency unit, and its own newsletter.

The mechanics were simple:

- You joined and listed what you could offer — skills, goods, time
- You received a directory of everyone else's offers
- When you traded, both parties reported it to the group's registrar
- The registrar recorded the credit and debit in a ledger — often a paper book, later a spreadsheet
- Periodically, the group mailed or handed out an updated statement of everyone's balance

No central bank. No interest. No one could issue more currency than trades created. Every credit someone held was matched by a debit someone else owed the community.

## What Worked

The LETS movement got several things deeply right — things we've deliberately carried into antidosis.

### Community came first

LETS groups weren't anonymous marketplaces. They were clubs. New members were welcomed at meetings. Regulars knew each other by name. Trading was the excuse; belonging was the product. Many members said the friendships mattered more than the trades.

### Trust was local and personal

You weren't hiring a stranger from the internet. You were trading with Brenda from two streets over, whose scones were famous at the monthly market day. Reputation wasn't a number — it was lived, daily, face to face.

### Value stayed local

Every LETS trade kept value circulating inside the community. Money spent at a chain store leaves the suburb by close of business. A LETS credit spent on a neighbour's gardening stays in the neighbourhood forever, because it can only ever be spent on local skills.

### It worked when cash was short

LETS groups consistently attracted pensioners, students, parents at home with kids, and people between jobs — exactly the people a cash economy serves worst. Skills and time, not bank balances, were the entry ticket.

## What Failed

For all its strengths, the movement mostly faded by the mid-2000s. The reasons weren't philosophical. They were practical.

### The record-keeping was brutal

Every trade required a phone call or paper slip to the registrar, who manually updated the ledger. Registrar burnout was real — it was unpaid, detailed, thankless work. When the registrar got sick or moved away, groups often collapsed within months.

### Participation was thin

A LETS group lives or dies on having the right person for the right need at the right time. With fifty members, the odds of a match were poor. Many members joined, traded once or twice, found nothing they wanted, and drifted away. Thin markets stay thin.

### There was no reputation memory

Because trades were recorded in a ledger that only the registrar saw, a member's track record wasn't visible. You couldn't check whether the person offering electrical work had done ten good trades or had a habit of no-shows. Trust stayed personal — which meant it didn't scale past the people who attended meetings.

### The currency carried psychological weight

Some groups developed anxiety about balances. People with large credits felt guilty ("I owe the community too much"). People deep in debit felt embarrassed. Without clear norms, the ledger became a source of social friction instead of freedom.

## The Idea Was Right. The Tools Weren't.

Here's the honest summary: LETS proved the demand. Thousands of Australians wanted to trade skills locally, keep value in their community, and build something outside the cash economy. What killed the movement wasn't lack of interest — it was administration.

Every problem that broke LETS is a solved problem today:

| LETS problem (1990s) | Modern equivalent |
|---|---|
| Paper ledgers, volunteer registrars | Automated records, updated instantly |
| Monthly printed directories | A live, searchable board of needs and offers |
| No visible track record | Two-sided reviews after every exchange |
| Trust limited to meeting attendees | Verified identity, mobile checks, credentials |
| Matches found by reading newsletters | A whole local network posting what they need |

That's the lineage antidosis comes from. We're not inventing anything — we're **finishing something**. The needs board is the LETS directory. The agreement record is the ledger, kept automatically. Reviews are the reputation memory the paper systems never had. And because listings can include cash or mixed offers, the coincidence-of-wants problem that strangled pure-credit systems loosens considerably — a lesson covered in [Why Barter Marketplaces Fail](/blog/why-barter-marketplaces-fail).

What we kept from LETS is the part that mattered: **local first, community over commerce, value that stays in the neighbourhood.**

## What the LETS Generation Would Say

We suspect a 1990s LETS coordinator looking at a modern exchange platform would say two things.

First: *"Finally — someone automated the boring part."* No more Tuesday nights reconciling a paper ledger.

Second: *"Don't forget the morning teas."* Because the part that worked best was never the currency. It was neighbours knowing neighbours.

That part still needs humans. Post a need on [the exchange](/exchange), meet someone at a public place, and do the trade. The tools handle the admin now. The community is still up to you. If you're new to how it all works, start with [how it works](/how-it-works).

---

**The movement never really died.** It was waiting for better tools. If your parents or grandparents were part of a LETS group in the 90s, ask them about it — then show them what it looks like now.
  `.trim(),
};

export default post;
