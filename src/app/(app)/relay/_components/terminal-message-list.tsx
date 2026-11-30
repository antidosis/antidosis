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

  return (
    <div
      ref={scrollRef}
      onScroll={onScroll}
      className="relative flex-1 min-h-0 overflow-y-auto px-4 py-2"
    >
      {isLoading ? (
        <div className="flex h-full items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin" style={{ color: "var(--term-accent)" }} />
        </div>
      ) : (
        <div className="space-y-2">
          {activeContext?.type === "channel" &&
            !messages.length &&
            !roomSysMessages.length &&
            !wizard &&
            !pendingChoices && (
              <div className="mb-4">
                <p className="text-[13px]" style={{ color: "var(--term-muted)" }}>
                  <span style={{ color: "var(--term-accent)" }}>#</span>{" "}
                  <span style={{ color: "var(--term-accent)" }}>{activeContext.name}</span>
                  {" - "}
                  {channels.find((c) => c.id === activeContext.id)?.description ||
                    "General discussion"}
                </p>
                <p className="mt-2 text-[13px]">
                  Welcome to{" "}
                  <span style={{ color: "var(--term-accent)" }}>#{activeContext.name}</span>!
                </p>
                <p className="mt-1 text-[13px]" style={{ color: "var(--term-muted)" }}>
                  No transmissions on this channel yet. Be the first to broadcast — just type below
                  and hit enter.
                </p>
              </div>
            )}

          {activeContext?.type === "console" &&
            activeContext.name !== "Welcome net" &&
            !roomSysMessages.length &&
            !wizard &&
            !pendingChoices && (
              <div className="mb-4">
                <p className="text-[13px]" style={{ color: "var(--term-success)" }}>
                  📻 {activeContext.name ?? "Base station"}
                </p>
                <p className="mt-2 text-[13px]">
                  {activeContext.name === "Trade desk"
                    ? "Structured flows live here — post a need, write a review, add a credential."
                    : "Your private line to Antidosis. Nothing you type here is public."}
                </p>
                <p className="mt-1 text-[13px]" style={{ color: "var(--term-muted)" }}>
                  {activeContext.name === "Trade desk" ? (
                    <>
                      Pick a flow below, or{" "}
                      <span style={{ color: "var(--term-accent)" }}>/cancel</span> back to the nets.
                    </>
                  ) : (
                    <>
                      Tell it what you need — e.g.{" "}
                      <span style={{ color: "var(--term-accent)" }}>
                        I need a plumber in Gosford, offering $80
                      </span>{" "}
                      — and it drafts the post for you to approve. The buttons below take you
                      anywhere.
                    </>
                  )}
                </p>
              </div>
            )}

          {/* Welcome-net demo — scoped to this room only, never the global stream */}
          {activeContext?.type === "console" && activeContext.name === "Welcome net" && (
            <div className="space-y-2">
              {welcomeLines.map((line, i) => (
                <div
                  key={"welcome-" + i}
                  className="text-[13px]"
                  style={{ color: line.sender ? "var(--term-text)" : "var(--term-success)" }}
                >
                  {line.sender && (
                    <span className="mr-1.5 font-semibold" style={{ color: "var(--term-accent)" }}>
                      {line.sender}
                    </span>
                  )}
                  <span className="whitespace-pre-wrap">{line.text}</span>
                </div>
              ))}
              {welcomePlaying && (
                <div className="text-[11px] italic" style={{ color: "var(--term-muted)" }}>
                  … transmitting
                </div>
              )}
              {!welcomePlaying && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {welcomeCanResume && (
                    <>
                      <button
                        type="button"
                        onClick={() => onWelcomeControl("resume")}
                        className="rounded border px-2 py-1 text-[11px] transition-opacity hover:opacity-80"
                        style={{ borderColor: "var(--term-accent)", color: "var(--term-accent)" }}
                      >
                        ▶ Resume the demo
                      </button>
                      <button
                        type="button"
                        onClick={() => onWelcomeControl("restart")}
                        className="rounded border px-2 py-1 text-[11px] transition-opacity hover:opacity-80"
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
                        className="rounded border px-2 py-1 text-[11px] transition-opacity hover:opacity-80"
                        style={{ borderColor: "var(--term-border)", color: "var(--term-muted)" }}
                      >
                        ↻ {welcomeIsMain ? "Replay the welcome demo" : "Replay this deep dive"}
                      </button>
                      {!welcomeIsMain && (
                        <button
                          type="button"
                          onClick={() => onWelcomeControl("main")}
                          className="rounded border px-2 py-1 text-[11px] transition-opacity hover:opacity-80"
                          style={{ borderColor: "var(--term-accent)", color: "var(--term-accent)" }}
                        >
                          « Back to the welcome demo
                        </button>
                      )}
                    </>
                  )}
                  {welcomeDone && welcomeIsMain && welcomeDeepDives.length > 0 && (
                    <div className="mt-1 w-full">
                      <p className="mb-1.5 text-[11px]" style={{ color: "var(--term-muted)" }}>
                        Go deeper — pick a demo:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {welcomeDeepDives.map((dive) => (
                          <button
                            key={dive.id}
                            type="button"
                            onClick={() => onWelcomeControl("deep", dive.id)}
                            className="rounded border px-2 py-1 text-left text-[11px] transition-opacity hover:opacity-80"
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

          {roomSysMessages.map((sys) => (
            <div
              key={sys.id}
              className="text-[13px]"
              style={{
                color:
                  sys.type === "error"
                    ? "var(--term-error)"
                    : sys.type === "success"
                      ? "var(--term-success)"
                      : sys.type === "command"
                        ? "var(--term-accent)"
                        : "var(--term-muted)",
              }}
            >
              <pre className="whitespace-pre-wrap font-mono">{sys.text}</pre>
            </div>
          ))}

          {/* The wizard belongs to the trade desk alone — it waits there while
              you visit any other room, never follows you. */}
          {wizard && activeContext?.type === "console" && activeContext.name === "Trade desk" && (
            <div className="border-l-2 pl-3" style={{ borderColor: "var(--term-accent)" }}>
              <p className="text-[11px] font-semibold" style={{ color: "var(--term-accent)" }}>
                Wizard
              </p>
              <pre className="whitespace-pre-wrap text-[13px]">{wizard.prompt}</pre>
              <p className="mt-1 text-[11px]" style={{ color: "var(--term-muted)" }}>
                Type your response or /cancel to quit
              </p>
            </div>
          )}

          {pendingChoices && (
            <div className="border-l-2 pl-3" style={{ borderColor: "var(--term-accent)" }}>
              <p className="text-[11px] font-semibold" style={{ color: "var(--term-accent)" }}>
                Choose an option:
              </p>
              {pendingChoices.options.map((opt, i) => (
                <p key={opt.id} className="text-[13px]">
                  {i + 1}. {opt.fullName || "Unknown"} ({opt.locationName || "No location"})
                </p>
              ))}
            </div>
          )}

          {/* Typing indicator */}
          {Object.keys(typingUsers).length > 0 && (
            <div
              className="flex items-center gap-2 py-1 text-[11px] italic"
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
            const isGrouped =
              prev &&
              prev.sender.id === msg.sender.id &&
              new Date(msg.createdAt).getTime() - new Date(prev.createdAt).getTime() <
                5 * 60 * 1000;
            return (
              <div key={msg.id} className="group">
                {!isGrouped && (
                  <div className="flex items-baseline gap-2">
                    <span className="text-[11px] shrink-0" style={{ color: "var(--term-muted)" }}>
                      {formatTime(msg.createdAt)}
                    </span>
                    <span
                      className="text-[13px] font-semibold"
                      style={{ color: "var(--term-accent)" }}
                    >
                      {msg.sender.fullName || "User"}
                    </span>
                    <button
                      onClick={() => navigator.clipboard.writeText(msg.content).catch(() => {})}
                      className="opacity-0 transition-opacity group-hover:opacity-100"
                      title="Copy text"
                    >
                      <span className="text-[10px]" style={{ color: "var(--term-muted)" }}>
                        copy
                      </span>
                    </button>
                    {(msg.sender.id === myProfileId || isAdmin) && (
                      <button
                        onClick={() => onDeleteMessage(msg.id)}
                        className="opacity-0 transition-opacity group-hover:opacity-100"
                        title="Delete"
                        style={{ color: "var(--term-muted)" }}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                )}
                <div className="pl-[52px] text-[13px] whitespace-pre-wrap break-words">
                  <TerminalMessageRender content={msg.content} />
                </div>
                {msg.attachments.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-2 pl-[52px]">
                    {msg.attachments.map((att, i) =>
                      att.type.startsWith("audio/") ? (
                        <audio
                          key={i}
                          controls
                          preload="metadata"
                          className="h-8 max-w-[280px]"
                          src={att.url}
                        />
                      ) : (
                        <button
                          key={i}
                          onClick={() => handleAttachmentClick(att)}
                          className="flex items-center gap-1 px-2 py-0.5 text-[11px]"
                          style={{
                            background: "var(--term-border)",
                            color: "var(--term-accent)",
                          }}
                        >
                          {att.type.startsWith("image/") ? (
                            <ImageIcon className="h-3 w-3" />
                          ) : (
                            <Paperclip className="h-3 w-3" />
                          )}
                          {att.name}
                        </button>
                      )
                    )}
                  </div>
                )}
                {msg.reactions.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1 pl-[52px]">
                    {msg.reactions.map((r) => (
                      <button
                        key={r.id}
                        onClick={() => onToggleReaction(msg.id, r.emoji)}
                        className="px-1 py-0 text-[11px]"
                        style={{ background: "var(--term-border)" }}
                      >
                        {r.emoji}
                      </button>
                    ))}
                  </div>
                )}
                <div className="mt-0.5 flex gap-2 pl-[52px] opacity-0 transition-opacity group-hover:opacity-100">
                  <button
                    onClick={() => onShowEmojiPicker(msg.id)}
                    className="text-[11px]"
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
                    className="flex items-center gap-0.5 text-[11px]"
                    style={{ color: "var(--term-muted)" }}
                  >
                    <Reply className="h-3 w-3" /> reply
                  </button>
                </div>
                {showEmojiPicker === msg.id && (
                  <div
                    className="mt-1 flex flex-wrap gap-1 pl-[52px] p-1.5"
                    style={{ background: "var(--term-border)" }}
                  >
                    {COMMON_EMOJIS.map((emoji) => (
                      <button
                        key={emoji}
                        onClick={() => {
                          onToggleReaction(msg.id, emoji);
                          onShowEmojiPicker(null);
                        }}
                        className="p-0.5 text-sm hover:opacity-80"
                      >
                        {emoji}
                      </button>
                    ))}
                    <button
                      onClick={() => onShowEmojiPicker(null)}
                      className="ml-1 text-[11px]"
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
          className="absolute bottom-3 right-4 flex h-7 w-7 items-center justify-center rounded-full text-[11px]"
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
