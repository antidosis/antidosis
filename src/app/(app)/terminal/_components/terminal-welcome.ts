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

export const WELCOME_NET_SCRIPT: WelcomeLine[] = [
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
];

/** Stagger between lines during playback (ms). */
export const WELCOME_LINE_DELAY_MS = 1400;
