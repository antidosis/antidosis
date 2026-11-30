"use client";

import { useCallback } from "react";

import { Trash2, ImageIcon, Paperclip, Reply, Loader2 } from "lucide-react";

import { TerminalMessageRender } from "./terminal-message-render";
import { formatTime } from "./terminal-render";
import { roomKeyOf } from "./terminal-types";
import type {
  Msg,
  SysMsg,
  Attachment,
  Channel,
  ActiveContext,
  ReplyTarget,
} from "./terminal-types";
import type { WelcomeLine } from "./terminal-welcome";

const COMMON_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🔥", "🎉", "🙏", "👏", "🤔"];

// Message bodies, attachments, reactions and actions line up under the sender
// name on desktop; on small screens the indent goes to the words instead.
const INDENT = "pl-0 md:pl-[52px]";

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function dayLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (isSameDay(d, now)) return "Today";
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (isSameDay(d, yesterday)) return "Yesterday";
  return d.toLocaleDateString("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: d.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
}

interface TerminalMessageListProps {
  messages: Msg[];
  sysMessages: SysMsg[];
  isLoading: boolean;
  activeContext: ActiveContext | null;
  channels: Channel[];
  myProfileId: string | undefined;
  isAdmin: boolean;
  wizard: { prompt: string } | null;
  pendingChoices: {
    options: { id: string; fullName: string | null; locationName: string | null }[];
  } | null;
  typingUsers: Record<string, number>;
  showScrollButton: boolean;
  showEmojiPicker: string | null;
  /** Welcome-net demo lines revealed so far — rendered only in that room. */
  welcomeLines: WelcomeLine[];
  welcomePlaying: boolean;
  welcomeCanResume: boolean;
  welcomeDone: boolean;
  welcomeIsMain: boolean;
  welcomeDeepDives: { id: string; title: string }[];
  onWelcomeControl: (action: "resume" | "restart" | "deep" | "main", id?: string) => void;
  onScroll: () => void;
  onScrollToBottom: () => void;
  onDeleteMessage: (id: string) => void;
  onToggleReaction: (msgId: string, emoji: string) => void;
  onShowEmojiPicker: (msgId: string | null) => void;
  onReplyTo: (target: ReplyTarget) => void;
  onLightbox: (url: string) => void;
  scrollRef: React.RefObject<HTMLDivElement | null>;
}

export function TerminalMessageList({
  messages,
  sysMessages,
  isLoading,
  activeContext,
  channels,
  myProfileId,
  isAdmin,
  wizard,
  pendingChoices,
  typingUsers,
  showScrollButton,
  showEmojiPicker,
  welcomeLines,
  welcomePlaying,
  welcomeCanResume,
  welcomeDone,
  welcomeIsMain,
  welcomeDeepDives,
  onWelcomeControl,
  onScroll,
  onScrollToBottom,
  onDeleteMessage,
  onToggleReaction,
  onShowEmojiPicker,
  onReplyTo,
  onLightbox,
  scrollRef,
}: TerminalMessageListProps) {
  // Traffic stays on its net: only this room's system messages render here.
  const roomSysMessages = sysMessages.filter((m) => m.room === roomKeyOf(activeContext));

  const handleAttachmentClick = useCallback(
    (att: Attachment) => {
      const isSafeUrl = (url: string): boolean => {
        try {
          const u = new URL(url);
          return u.protocol === "http:" || u.protocol === "https:";
        } catch {
          return false;
        }
      };
      if (att.type.startsWith("image/")) {
        if (isSafeUrl(att.url)) {
          onLightbox(att.url);
        }
      } else {
        if (isSafeUrl(att.url)) {
          window.open(att.url, "_blank");
        }
      }
    },
    [onLightbox]
  );

  const welcomeButtonClass =
    "inline-flex min-h-[40px] items-center rounded border px-3 py-1.5 text-xs transition-opacity hover:opacity-80 md:min-h-0";

  return (
    <div
      ref={scrollRef}
      onScroll={onScroll}
      className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 py-3"
    >
      {isLoading ? (
        <div className="flex h-full items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin" style={{ color: "var(--term-accent)" }} />
        </div>
      ) : (
        <div className="mx-auto w-full min-w-0 max-w-3xl space-y-2">
          {activeContext?.type === "channel" &&
            !messages.length &&
            !roomSysMessages.length &&
            !wizard &&
            !pendingChoices && (
              <div className="mb-4">
                <p className="text-sm" style={{ color: "var(--term-muted)" }}>
                  <span style={{ color: "var(--term-accent)" }}>#</span>{" "}
                  <span className="font-semibold" style={{ color: "var(--term-accent)" }}>
                    {activeContext.name}
                  </span>
                  {" — "}
                  {channels.find((c) => c.id === activeContext.id)?.description ||
                    "Open channel — everyone tuned in can read and reply"}
                </p>
                <p className="mt-3 text-sm leading-relaxed">
                  This channel is quiet right now — you could be the first voice on it. Say hello:
                  type a message below and press Enter, and everyone tuned in will see it.
                </p>
                <p className="mt-1 text-sm leading-relaxed" style={{ color: "var(--term-muted)" }}>
                  No pressure — a simple “hi, I’m new around here” is a perfect first transmission.
                </p>
              </div>
            )}

          {activeContext?.type === "console" &&
            activeContext.name !== "Welcome net" &&
            !roomSysMessages.length &&
            !wizard &&
            !pendingChoices && (
              <div className="mb-4">
                <p className="text-sm font-semibold" style={{ color: "var(--term-success)" }}>
                  📻 {activeContext.name ?? "Base station"}
                </p>
                <p className="mt-2 text-sm leading-relaxed">
                  {activeContext.name === "Trade desk"
                    ? "This is where the paperwork happens — post a need, leave a review, or add a credential, one guided step at a time."
                    : "Your private line to Antidosis. Nothing you type here is public — only you can see it."}
                </p>
                <p className="mt-1 text-sm leading-relaxed" style={{ color: "var(--term-muted)" }}>
                  {activeContext.name === "Trade desk" ? (
                    <>
                      Pick a flow below, or type{" "}
                      <span style={{ color: "var(--term-accent)" }}>/cancel</span> to head back to
                      the nets.
                    </>
                  ) : (
                    <>
                      Say what you need in plain words — like texting a friend. Try:{" "}
                      <span style={{ color: "var(--term-accent)" }}>
                        I need a plumber in Gosford, offering $80
                      </span>{" "}
                      — and I’ll draft the post for you to check before anything goes public. The
                      buttons below take you anywhere.
                    </>
                  )}
                </p>
              </div>
            )}

          {activeContext?.type === "dm" &&
            !messages.length &&
            !roomSysMessages.length &&
            !wizard &&
            !pendingChoices && (
              <div className="mb-4">
                <p className="text-sm font-semibold" style={{ color: "var(--term-success)" }}>
                  🔒 Private line with {activeContext.otherUserName || "this member"}
                </p>
                <p className="mt-2 text-sm leading-relaxed">
                  This is the very start of your conversation — only the two of you can read it. Say
                  hello below; it works just like texting.
                </p>
              </div>
            )}

          {/* Welcome-net demo — scoped to this room only, never the global stream */}
          {activeContext?.type === "console" && activeContext.name === "Welcome net" && (
            <div className="min-w-0 space-y-2">
              {welcomeLines.length === 0 && !welcomePlaying && (
                <div>
                  <p className="text-sm font-semibold" style={{ color: "var(--term-success)" }}>
                    👋 Welcome net
                  </p>
                  <p className="mt-2 text-sm leading-relaxed">
                    New here? Watch a short demo of how a real exchange works — a neighbour asks for
                    help, someone answers, and it becomes a done deal. Nothing here is live; it’s
                    just a story to show you around.
                  </p>
                  <div className="mt-2">
                    <button
                      type="button"
                      onClick={() => onWelcomeControl("resume")}
                      className={welcomeButtonClass}
                      style={{ borderColor: "var(--term-accent)", color: "var(--term-accent)" }}
                    >
                      ▶ Play the welcome demo
                    </button>
                  </div>
                </div>
              )}
              {welcomeLines.map((line, i) => (
                <div
                  key={"welcome-" + i}
                  className="min-w-0 text-sm leading-relaxed"
                  style={{ color: line.sender ? "var(--term-text)" : "var(--term-success)" }}
                >
                  {line.sender && (
                    <span className="mr-1.5 font-semibold" style={{ color: "var(--term-accent)" }}>
                      {line.sender}
                    </span>
                  )}
                  <span className="whitespace-pre-wrap break-words">{line.text}</span>
                </div>
              ))}
              {welcomePlaying && (
                <div className="text-xs italic" style={{ color: "var(--term-muted)" }}>
                  … transmitting
                </div>
              )}
              {!welcomePlaying && welcomeLines.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {welcomeCanResume && (
                    <>
                      <button
                        type="button"
                        onClick={() => onWelcomeControl("resume")}
                        className={welcomeButtonClass}
                        style={{ borderColor: "var(--term-accent)", color: "var(--term-accent)" }}
                      >
                        ▶ Resume the demo
                      </button>
                      <button
                        type="button"
                        onClick={() => onWelcomeControl("restart")}
                        className={welcomeButtonClass}
                        style={{ borderColor: "var(--term-border)", color: "var(--term-muted)" }}
                      >
                        ↻ Restart
                      </button>
                    </>
                  )}
                  {welcomeDone && (
                    <>
                      <button
                        type="button"
                        onClick={() => onWelcomeControl("restart")}
                        className={welcomeButtonClass}
                        style={{ borderColor: "var(--term-border)", color: "var(--term-muted)" }}
                      >
                        ↻ {welcomeIsMain ? "Replay the welcome demo" : "Replay this deep dive"}
                      </button>
                      {!welcomeIsMain && (
                        <button
                          type="button"
                          onClick={() => onWelcomeControl("main")}
                          className={welcomeButtonClass}
                          style={{ borderColor: "var(--term-accent)", color: "var(--term-accent)" }}
                        >
                          « Back to the welcome demo
                        </button>
                      )}
                    </>
                  )}
                  {welcomeDone && welcomeIsMain && welcomeDeepDives.length > 0 && (
                    <div className="mt-1 w-full">
                      <p className="mb-1.5 text-xs" style={{ color: "var(--term-muted)" }}>
                        Go deeper — pick a demo:
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {welcomeDeepDives.map((dive) => (
                          <button
                            key={dive.id}
                            type="button"
                            onClick={() => onWelcomeControl("deep", dive.id)}
                            className={`${welcomeButtonClass} text-left`}
                            style={{
                              borderColor: "var(--term-accent)",
                              color: "var(--term-accent)",
                            }}
                          >
                            {dive.title}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {roomSysMessages.map((sys) => {
            const color =
              sys.type === "error"
                ? "var(--term-error)"
                : sys.type === "success"
                  ? "var(--term-success)"
                  : sys.type === "command"
                    ? "var(--term-accent)"
                    : "var(--term-muted)";
            // One-liners read as stage directions (centred, italic); longer
            // output (tables, help text) sits in a quiet panel, left-aligned.
            const multiline = sys.text.includes("\n");
            return (
              <div key={sys.id} className={multiline ? "min-w-0" : "text-center"}>
                <pre
                  className={`whitespace-pre-wrap break-words font-mono text-xs leading-relaxed ${
                    multiline ? "rounded px-3 py-2" : "italic"
                  }`}
                  style={{
                    color,
                    background: multiline ? "var(--term-sidebar-bg)" : undefined,
                  }}
                >
                  {sys.text}
                </pre>
              </div>
            );
          })}

          {/* The wizard belongs to the trade desk alone — it waits there while
              you visit any other room, never follows you. */}
          {wizard && activeContext?.type === "console" && activeContext.name === "Trade desk" && (
            <div className="min-w-0 border-l-2 pl-3" style={{ borderColor: "var(--term-accent)" }}>
              <p className="text-xs font-semibold" style={{ color: "var(--term-accent)" }}>
                Wizard
              </p>
              <pre className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                {wizard.prompt}
              </pre>
              <p className="mt-1 text-xs" style={{ color: "var(--term-muted)" }}>
                Type your response below, or /cancel to quit
              </p>
            </div>
          )}

          {pendingChoices && (
            <div className="min-w-0 border-l-2 pl-3" style={{ borderColor: "var(--term-accent)" }}>
              <p className="text-xs font-semibold" style={{ color: "var(--term-accent)" }}>
                Choose an option:
              </p>
              {pendingChoices.options.map((opt, i) => (
                <p key={opt.id} className="break-words text-sm leading-relaxed">
                  {i + 1}. {opt.fullName || "Unknown"} ({opt.locationName || "No location"})
                </p>
              ))}
            </div>
          )}

          {/* Typing indicator */}
          {Object.keys(typingUsers).length > 0 && (
            <div
              className="flex items-center gap-2 py-1 text-xs italic"
              style={{ color: "var(--term-muted)" }}
            >
              <span className="flex gap-0.5">
                <span className="animate-bounce">•</span>
                <span className="animate-bounce" style={{ animationDelay: "0.1s" }}>
                  •
                </span>
                <span className="animate-bounce" style={{ animationDelay: "0.2s" }}>
                  •
                </span>
              </span>
              {Object.keys(typingUsers).join(", ")} typing...
            </div>
          )}

          {messages.map((msg, idx) => {
            const prev = messages[idx - 1];
            const msgDate = new Date(msg.createdAt);
            const sameDayAsPrev = prev ? isSameDay(new Date(prev.createdAt), msgDate) : false;
            const isGrouped =
              prev &&
              sameDayAsPrev &&
              prev.sender.id === msg.sender.id &&
              msgDate.getTime() - new Date(prev.createdAt).getTime() < 5 * 60 * 1000;
            const newDay = idx > 0 && !sameDayAsPrev;
            return (
              <div key={msg.id} className="group min-w-0">
                {newDay && (
                  <div className="flex items-center gap-3 py-2" aria-hidden="true">
                    <div className="h-px flex-1" style={{ background: "var(--term-border)" }} />
                    <span
                      className="shrink-0 text-[11px] uppercase tracking-wider"
                      style={{ color: "var(--term-muted)" }}
                    >
                      {dayLabel(msg.createdAt)}
                    </span>
                    <div className="h-px flex-1" style={{ background: "var(--term-border)" }} />
                  </div>
                )}
                {!isGrouped && !newDay && idx > 0 && (
                  <div
                    className="mt-1 border-t pt-2"
                    style={{ borderColor: "var(--term-border)" }}
                    aria-hidden="true"
                  />
                )}
                {!isGrouped && (
                  <div className="flex min-w-0 items-baseline gap-2">
                    <span className="shrink-0 text-[11px]" style={{ color: "var(--term-muted)" }}>
                      {formatTime(msg.createdAt)}
                    </span>
                    <span
                      className="truncate text-sm font-semibold"
                      style={{ color: "var(--term-accent)" }}
                    >
                      {msg.sender.fullName || "User"}
                    </span>
                    <button
                      onClick={() => navigator.clipboard.writeText(msg.content).catch(() => {})}
                      className="-m-1.5 p-1.5 opacity-0 transition-opacity group-hover:opacity-100 max-md:opacity-100"
                      title="Copy message text"
                    >
                      <span className="text-[11px]" style={{ color: "var(--term-muted)" }}>
                        copy
                      </span>
                    </button>
                    {(msg.sender.id === myProfileId || isAdmin) && (
                      <button
                        onClick={() => onDeleteMessage(msg.id)}
                        className="-m-1.5 p-1.5 opacity-0 transition-opacity group-hover:opacity-100 max-md:opacity-100"
                        title="Delete message"
                        style={{ color: "var(--term-muted)" }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}
                <div
                  className={`${INDENT} min-w-0 whitespace-pre-wrap break-words text-sm leading-relaxed`}
                >
                  <TerminalMessageRender content={msg.content} />
                </div>
                {msg.attachments.length > 0 && (
                  <div className={`mt-1 flex flex-wrap gap-2 ${INDENT}`}>
                    {msg.attachments.map((att, i) =>
                      att.type.startsWith("audio/") ? (
                        <audio
                          key={i}
                          controls
                          preload="metadata"
                          className="h-8 w-full max-w-full sm:max-w-[280px]"
                          src={att.url}
                        />
                      ) : (
                        <button
                          key={i}
                          onClick={() => handleAttachmentClick(att)}
                          className="flex min-h-[40px] max-w-full items-center gap-1.5 rounded px-2.5 py-1.5 text-xs md:min-h-0"
                          style={{
                            background: "var(--term-border)",
                            color: "var(--term-accent)",
                          }}
                        >
                          {att.type.startsWith("image/") ? (
                            <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <Paperclip className="h-3.5 w-3.5 shrink-0" />
                          )}
                          <span className="truncate">{att.name}</span>
                        </button>
                      )
                    )}
                  </div>
                )}
                {msg.reactions.length > 0 && (
                  <div className={`mt-1 flex flex-wrap gap-1 ${INDENT}`}>
                    {msg.reactions.map((r) => (
                      <button
                        key={r.id}
                        onClick={() => onToggleReaction(msg.id, r.emoji)}
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded px-2 text-sm md:min-h-[28px] md:min-w-[28px]"
                        style={{ background: "var(--term-border)" }}
                      >
                        {r.emoji}
                      </button>
                    ))}
                  </div>
                )}
                <div
                  className={`mt-0.5 flex gap-3 ${INDENT} opacity-0 transition-opacity group-hover:opacity-100 max-md:opacity-100`}
                >
                  <button
                    onClick={() => onShowEmojiPicker(msg.id)}
                    className="inline-flex items-center py-2 text-xs md:py-0"
                    style={{ color: "var(--term-muted)" }}
                  >
                    + react
                  </button>
                  <button
                    onClick={() =>
                      onReplyTo({
                        id: msg.id,
                        content: msg.content,
                        senderName: msg.sender.fullName,
                      })
                    }
                    className="inline-flex items-center gap-1 py-2 text-xs md:py-0"
                    style={{ color: "var(--term-muted)" }}
                  >
                    <Reply className="h-3 w-3" /> reply
                  </button>
                </div>
                {showEmojiPicker === msg.id && (
                  <div
                    className={`mt-1 flex flex-wrap gap-1 rounded p-1.5 ${INDENT}`}
                    style={{ background: "var(--term-border)" }}
                  >
                    {COMMON_EMOJIS.map((emoji) => (
                      <button
                        key={emoji}
                        onClick={() => {
                          onToggleReaction(msg.id, emoji);
                          onShowEmojiPicker(null);
                        }}
                        className="flex h-10 w-10 items-center justify-center rounded text-lg hover:opacity-80 md:h-8 md:w-8"
                      >
                        {emoji}
                      </button>
                    ))}
                    <button
                      onClick={() => onShowEmojiPicker(null)}
                      className="ml-1 inline-flex items-center px-2 text-xs"
                      style={{ color: "var(--term-muted)" }}
                    >
                      cancel
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {showScrollButton && (
        <button
          onClick={onScrollToBottom}
          className="absolute bottom-3 right-3 flex h-10 w-10 items-center justify-center rounded-full text-sm md:h-8 md:w-8"
          title="Jump to the latest messages"
          style={{
            background: "var(--term-border)",
            color: "var(--term-accent)",
            border: "1px solid var(--term-accent)",
          }}
        >
          ↓
        </button>
      )}
    </div>
  );
}
