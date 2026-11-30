/**
 * Welcome net — a scripted demo exchange that plays in a read-only room so
 * new members watch a full call → interest → contract → review cycle before
 * their first transmission. Local playback only: nothing here touches the
 * API or other members.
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
      text: "📻 Welcome net — a demo channel. Watch how a call becomes a deal, then head to the base station and put out your own.",
    },
    {
      sender: "Nova · Gosford",
      text: "I need a hand moving a piano this Saturday, offering $120",
    },
    {
      sender: null,
      text: "→ That broadcast was drafted into a call: “Help moving a piano” · $120 · Gosford. One /yes and it's on the board.",
    },
    { sender: "Marco · Woy Woy", text: "I can do that — got a ute, straps and a mate. /accept" },
    { sender: null, text: "→ Marco expressed interest. Nova picked him — a contract was created." },
    {
      sender: null,
      text: "→ Terms agreed: $120 cash, Saturday 9am, stairs both ends. Both signed. Deal is active.",
    },
    { sender: "Marco · Woy Woy", text: "All done — piano's in the lounge. /complete" },
    {
      sender: null,
      text: "→ Both marked complete. Nova reviewed Marco ★9 “careful and on time”, Marco reviewed Nova ★10 “clear comms, paid on the spot”.",
    },
    {
      sender: null,
      text: "That's the whole flow: call → interest → contract → done → reviews. Your reputation grows with every exchange. /exit the demo anytime — the base station is where your own calls start.",
    },
  ],
};

/** Stagger between lines during playback (ms). */
export const WELCOME_LINE_DELAY_MS = 1400;

// ─── Deep dives ──────────────────────────────────────────────
// After the main exchange, the welcome net offers short scripted deep dives
// into the other ways to use the Relay. Same local-playback rules: nothing
// here touches the API or other members.

export const WELCOME_DEEP_DIVES: WelcomeScript[] = [
  {
    id: "put-out-a-call",
    title: "📡 Putting out a call — plain words, no forms",
    lines: [
      {
        sender: null,
        text: "📡 Deep dive: putting out a call. At the base station you just say what you need — no forms, no commands.",
      },
      { sender: "You", text: "I need a plumber in Gosford, offering $80" },
      {
        sender: null,
        text: "→ The Relay hears the broadcast and drafts the call: title, offer, suburb — all filled in. You check the review and type /yes.",
      },
      {
        sender: null,
        text: "→ Missing a detail? It asks for just that piece, conversationally. Nothing submits without your /yes.",
      },
      {
        sender: null,
        text: "→ Works by voice too — key the mic and say it, exactly like a radio. Try it at the base station when you're ready.",
      },
    ],
  },
  {
    id: "trade-desk",
    title: "🛠 The trade desk — structured flows",
    lines: [
      {
        sender: null,
        text: "🛠 Deep dive: the trade desk. When you want every option — deadlines, skills, contracts, business identity — the desk runs structured flows.",
      },
      {
        sender: null,
        text: "→ Start one from a channel and you're moved to the desk automatically. Comms channels stay pure conversation.",
      },
      {
        sender: null,
        text: "→ Quick post asks six essentials; detailed post asks everything. /back steps back, /edit changes any field, /cancel walks away.",
      },
      {
        sender: null,
        text: "→ Wander off mid-flow and the wizard waits at the desk — it never follows you into a channel.",
      },
    ],
  },
  {
    id: "off-grid",
    title: "📶 Going off-grid — store and forward",
    lines: [
      {
        sender: null,
        text: "📶 Deep dive: going off-grid. When the internet drops, the Relay doesn't stop — it behaves like the mesh.",
      },
      {
        sender: null,
        text: "→ Text you send while offline queues locally. An off-grid banner shows what's waiting.",
      },
      {
        sender: null,
        text: "→ When the link returns, everything flushes in order — with each outcome in your scrollback.",
      },
      {
        sender: null,
        text: "→ With an Antidosis node, the radio carries your traffic while the towers are down. When the internet stops, the mesh doesn't.",
      },
    ],
  },
];
