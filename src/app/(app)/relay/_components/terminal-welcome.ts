/**
 * Welcome net — scripted demo exchanges that play in a read-only room so new
 * members watch a full call → interest → contract → review cycle before their
 * first transmission. Local playback only: nothing here touches the API or
 * other members.
 *
 * Every command shown is real and spelled the way the Relay accepts it —
 * if a flow changes, these scripts must change with it (see
 * terminal-welcome.test.ts, which pins the key commands).
 */

export interface WelcomeLine {
  /** null = net controller (system voice). */
  sender: string | null;
  text: string;
}

export interface WelcomeScript {
  id: string;
  title: string;
  lines: WelcomeLine[];
}

export const MAIN_WELCOME_SCRIPT: WelcomeScript = {
  id: "main",
  title: "Welcome to the net",
  lines: [
    {
      sender: null,
      text: "📻 Welcome net — a read-only demo. Nothing here is real; you're watching a full exchange, exactly as it happens on the live nets. Stay on frequency.",
    },
    {
      sender: "Nova · Gosford",
      text: "I need a hand moving a piano this Saturday, offering $120",
    },
    {
      sender: null,
      text: "→ Nova said that in plain words at the base station. The Relay drafted it into a call — title, offer, suburb — and showed a review. One /yes and it's live on the board as call k4d2.",
    },
    {
      sender: null,
      text: "→ Forty minutes later, on the Central Coast channel:",
    },
    {
      sender: "Marco · Woy Woy",
      text: "/accept k4d2 Got a ute, straps, and a mate who's moved pianos before.",
    },
    {
      sender: null,
      text: "→ Interest expressed. Nova gets a notification — every poster does, every time. She runs /interests and sees two people keen on the piano call, each with an acceptance id.",
    },
    {
      sender: "Nova · Gosford",
      text: "/select a91f",
    },
    {
      sender: null,
      text: "→ That's Marco's acceptance id — picked. A contract is created (ref c81x): terms, signatures and messages now live in one place. The other interested member is politely released.",
    },
    {
      sender: "Nova · Gosford",
      text: "/terms c81x $120 cash on completion · Saturday 9am · stairs at both ends",
    },
    {
      sender: null,
      text: "→ Nova writes her side's terms — they show on the contract page for both of them — then /terms submit c81x. Marco reads them and answers /terms agree c81x. Every proposal, change and agreement is timestamped in the contract log.",
    },
    {
      sender: "Marco · Woy Woy",
      text: "/sign c81x Marco R.",
    },
    {
      sender: null,
      text: "→ Both parties sign (/sign c81x) — the deal is active. The contract pipeline shows it live: terms agreed, both signed, in progress.",
    },
    {
      sender: null,
      text: "→ Saturday comes. Piano's in the lounge by 10:15. Both of them run /complete c81x — +50 XP each, and the pipeline flips to complete.",
    },
    {
      sender: "Nova · Gosford",
      text: "/review c81x 9 Careful on the stairs, bang on time.",
    },
    {
      sender: "Marco · Woy Woy",
      text: "/review c81x 10 Clear comms, cash on the spot.",
    },
    {
      sender: null,
      text: "→ Reviews are 1–10, public on each other's profiles, and worth +10 XP each. The /review wizard also asks for a private note — that one is never shown to the other party, only to the Antidosis moderation team. That's the whole net: call → interest → contract → signed → done → reviews. Reputation compounds with every exchange.",
    },
    {
      sender: null,
      text: "📻 That's the main exchange. Pick a deep dive below to go further — and when you're ready to put out your own call, key up the base station room in the sidebar. /exit leaves the Relay for your dashboard.",
    },
  ],
};

/** Stagger between lines during playback (ms). */
export const WELCOME_LINE_DELAY_MS = 1400;

// ─── Deep dives ──────────────────────────────────────────────
// Short scripted dives into the other ways to use the Relay. Same
// local-playback rules: nothing here touches the API or other members.

export const WELCOME_DEEP_DIVES: WelcomeScript[] = [
  {
    id: "put-out-a-call",
    title: "📡 Putting out a call — plain words, no forms",
    lines: [
      {
        sender: null,
        text: "📡 Deep dive: putting out a call. At the base station you don't fill in a form — you just say what you need, like keying a radio.",
      },
      { sender: "You", text: "I need a plumber in Gosford, offering $80" },
      {
        sender: null,
        text: "→ The Relay hears the broadcast and drafts the call from your words — a title, the $80 offer, the Gosford location. You get a review screen — nothing submits until you type /yes.",
      },
      {
        sender: null,
        text: "→ Missing a piece? It asks for just that piece, one question at a time: “What's your offer — money, goods, or a service?” Answer in words; it fills the rest.",
      },
      {
        sender: null,
        text: "→ Say it in a shared channel instead and a private banner pops up — only you can see it — offering to draft your words into a call. Channels stay conversation; drafting stays yours.",
      },
      {
        sender: null,
        text: "→ It works by voice too. Key the mic and say “I need a hand with my fence this weekend” — the transcript drafts the call the same way. Try it at the base station.",
      },
    ],
  },
  {
    id: "trade-desk",
    title: "🛠 The trade desk — structured flows",
    lines: [
      {
        sender: null,
        text: "🛠 Deep dive: the trade desk. Plain words are great for quick calls — when you want every option, the desk runs structured, step-by-step flows.",
      },
      {
        sender: null,
        text: "→ Start a wizard from anywhere (/post, or the action bar) and you're moved to the desk automatically. Wizards never follow you into a channel — comms stay pure conversation.",
      },
      {
        sender: null,
        text: "→ First choice: quick or detailed. Quick asks six questions — title, description, what you're offering, where — then a review. On the board in under a minute.",
      },
      {
        sender: null,
        text: "→ Detailed adds everything: the assumed value of the ask, deadline, time range, days that suit you, photos, required skills, whether you want a formal contract, and whether you post as yourself or your business.",
      },
      {
        sender: null,
        text: "→ Mid-flow controls: /back steps back one question, /cancel walks away cleanly. At the review, /edit 3 jumps straight back to fix field 3 — then /yes posts it.",
      },
      {
        sender: null,
        text: "→ Wander off mid-wizard and it waits for you at the desk, exactly where you left it — even across reloads. Your draft never leaks into a channel.",
      },
    ],
  },
  {
    id: "off-grid",
    title: "📶 Going off-grid — store and forward",
    lines: [
      {
        sender: null,
        text: "📶 Deep dive: going off-grid. Storm takes the towers down? The Relay behaves like the mesh itself — store and forward.",
      },
      {
        sender: null,
        text: "→ Lose your link and keep typing. Every message you send while offline queues on your device — an off-grid banner shows exactly what's waiting.",
      },
      {
        sender: null,
        text: "→ When the link returns, the queue flushes in order — one by one, with each outcome in your scrollback. Nothing silently vanishes.",
      },
      {
        sender: null,
        text: "→ Bound an Antidosis node to your account? The banner shows its callsign too — the same identity your radio carries on the mesh.",
      },
      {
        sender: null,
        text: "→ That's the point of the whole design: the app prepares you for the radio, and the radio carries you when the app can't. When the internet stops, the mesh doesn't.",
      },
    ],
  },
  {
    id: "contracts-reviews",
    title: "🤝 Contracts & reviews — up close",
    lines: [
      {
        sender: null,
        text: "🤝 Deep dive: the contract lifecycle, step by step. This is where a handshake becomes something both sides can rely on.",
      },
      {
        sender: null,
        text: "→ A contract is born when a poster picks someone: /interests to see who's keen, then /select <acceptance-id>. Both sides are notified and get a shared space for terms, messages and signatures.",
      },
      {
        sender: null,
        text: "→ Terms are each side's own: /terms <id> <text> writes your party's terms — visible to both of you on the web contract page · /terms submit <id> sends them for review · /terms agree <id> accepts. Either side can re-write and re-submit until both agree.",
      },
      {
        sender: null,
        text: "→ Then both parties /sign <id> — typed signature, timestamped. Only when both have signed is the deal active. /contract <id> shows the live pipeline at any point.",
      },
      {
        sender: null,
        text: "→ Work done? Both sides run /complete <id> (+50 XP each). Then /review <id> <1-10> <comment> (+10 XP) — or bare /review opens the wizard, which also asks for private feedback that only the Antidosis moderation team ever sees — never the other party.",
      },
      {
        sender: null,
        text: "→ Something went wrong? /request-cancel <id> asks the other side to unwind it; if they refuse, /escalate <id> sends it to admin dispute review. Every event — every change, signature, completion — is timestamped in the contract's audit log.",
      },
      {
        sender: null,
        text: "→ Reviews feed your reputation: /reputation shows where you stand, and completed exchanges earn XP and badges. That's the flywheel — good work becomes visible proof.",
      },
    ],
  },
  {
    id: "getting-around",
    title: "🧭 Getting around — stations, channels & DMs",
    lines: [
      {
        sender: null,
        text: "🧭 Deep dive: getting around. The sidebar is your frequency dial — three stations, five shared channels, and your Direct messages.",
      },
      {
        sender: null,
        text: "→ The three stations are yours alone. The base station is your private drafting line — say what you need in plain words and the drafted call answers there. The trade desk runs the structured, step-by-step flows. The welcome net is this room: demos, read-only.",
      },
      {
        sender: null,
        text: "→ The five shared channels are the live nets everyone hears — open conversation from #general and #trades through to the Central Coast channel. Tune in from the sidebar and key up like any radio net.",
      },
      {
        sender: null,
        text: "→ Direct messages are one-to-one: open someone from the Direct list and just type — the thread is created with your first message.",
      },
      {
        sender: null,
        text: "→ Traffic stays on the net it was sent on. Run a command in the base station and the answer lands in the base station — tune away to a channel and back, and every room's scrollback is exactly where you left it.",
      },
    ],
  },
];
