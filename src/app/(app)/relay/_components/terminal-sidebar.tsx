"use client";

import Link from "next/link";

import { ArrowLeft, X } from "lucide-react";

import { Button } from "@/components/ui/button";

import type { Channel, Thread, OnlineUser, ActiveContext } from "./terminal-types";

function getInitials(name: string | null | undefined): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

interface TerminalSidebarProps {
  sidebarOpen: boolean;
  onCloseSidebar: () => void;
  channels: Channel[];
  dmThreads: Thread[];
  onlineUsers: OnlineUser[];
  activeContext: ActiveContext | null;
  channelUnread: Record<string, number>;
  onSelectChannel: (channel: Channel) => void;
  onSelectDm: (thread: Thread) => void;
  onSelectConsole: () => void;
  onSelectDesk: () => void;
  onSelectWelcome: () => void;
}

// Station rows share one shape: comfortably tappable on touch screens, with
// the active room marked by a coloured left edge.
const ROW_CLASS =
  "flex min-h-[40px] w-full min-w-0 items-center gap-2 py-1.5 text-sm transition-colors focus:outline-none md:min-h-0";

export function TerminalSidebar({
  sidebarOpen,
  onCloseSidebar,
  channels,
  dmThreads,
  onlineUsers,
  activeContext,
  channelUnread,
  onSelectChannel,
  onSelectDm,
  onSelectConsole,
  onSelectDesk,
  onSelectWelcome,
}: TerminalSidebarProps) {
  const stationRow = (isActive: boolean) => ({
    color: isActive ? "var(--term-success)" : "var(--term-muted)",
    borderLeft: isActive ? "2px solid var(--term-success)" : "2px solid transparent",
    paddingLeft: isActive ? "6px" : "8px",
  });

  const netRow = (isActive: boolean) => ({
    color: isActive ? "var(--term-accent)" : "var(--term-muted)",
    borderLeft: isActive ? "2px solid var(--term-accent)" : "2px solid transparent",
    paddingLeft: isActive ? "6px" : "8px",
  });

  const sectionLabelClass = "mb-1.5 text-[11px] uppercase tracking-widest";
  const sectionLabelStyle = { color: "var(--term-muted)" } as const;

  return (
    <div
      className={`${sidebarOpen ? "translate-x-0" : "-translate-x-full"} fixed inset-y-0 left-0 z-50 flex w-[280px] max-w-[85vw] flex-col overflow-y-auto overflow-x-hidden border-r transition-transform duration-200 md:static md:w-[240px] md:translate-x-0`}
      style={{ borderColor: "var(--term-border)", background: "var(--term-sidebar-bg)" }}
    >
      <div className="flex justify-end p-2 md:hidden">
        <Button
          variant="ghost"
          size="icon"
          onClick={onCloseSidebar}
          className="h-10 w-10"
          title="Close the channel list"
          style={{ color: "var(--term-muted)" }}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="px-3 pt-3">
        <Link
          href="/exchange"
          className="mb-3 flex min-h-[40px] items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium transition-colors hover:brightness-110"
          style={{
            borderColor: "var(--term-accent)",
            color: "var(--term-accent)",
            background: "color-mix(in srgb, var(--term-accent) 10%, transparent)",
          }}
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          Back to needs
        </Link>
        <div className={sectionLabelClass} style={sectionLabelStyle}>
          Station
        </div>
        <button
          onClick={onSelectConsole}
          className={ROW_CLASS}
          style={stationRow(
            activeContext?.type === "console" && activeContext.name === "Base station"
          )}
        >
          <span style={{ color: "var(--term-muted)" }}>📻</span>
          <span className="truncate">Base station</span>
        </button>
        <button
          onClick={onSelectDesk}
          className={ROW_CLASS}
          style={stationRow(
            activeContext?.type === "console" && activeContext.name === "Trade desk"
          )}
        >
          <span style={{ color: "var(--term-muted)" }}>🛠</span>
          <span className="truncate">Trade desk</span>
        </button>
        <button
          onClick={onSelectWelcome}
          className={ROW_CLASS}
          style={stationRow(
            activeContext?.type === "console" && activeContext.name === "Welcome net"
          )}
        >
          <span style={{ color: "var(--term-muted)" }}>👋</span>
          <span className="truncate">Welcome net</span>
        </button>
        <div className={`${sectionLabelClass} mt-3`} style={sectionLabelStyle}>
          Channels
        </div>
        {channels.length === 0 && (
          <p className="py-1 text-xs italic" style={{ color: "var(--term-muted)" }}>
            Channels you can tune into will appear here.
          </p>
        )}
        {channels.map((ch) => {
          const isActive = activeContext?.type === "channel" && activeContext.id === ch.id;
          const unread = channelUnread[ch.id] || 0;
          return (
            <button
              key={ch.id}
              onClick={() => onSelectChannel(ch)}
              className={ROW_CLASS}
              style={netRow(isActive)}
            >
              <span style={{ color: "var(--term-muted)" }}>#</span>
              <span className="truncate">{ch.name.replace(/^#/, "")}</span>
              {unread > 0 && (
                <span
                  className="ml-auto flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full px-1 text-[11px] font-bold"
                  style={{ background: "var(--term-accent)", color: "var(--term-bg)" }}
                >
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
              {ch.type === "staff" && (
                <span
                  className="ml-auto shrink-0 text-[11px] uppercase tracking-wider"
                  style={{ color: "var(--term-accent)" }}
                >
                  Staff
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="mt-4 border-t px-3 pt-3" style={{ borderColor: "var(--term-border)" }}>
        <div className={sectionLabelClass} style={sectionLabelStyle}>
          Direct
        </div>
        {dmThreads.length === 0 ? (
          <p className="py-1 text-xs italic" style={{ color: "var(--term-muted)" }}>
            Private conversations with members will appear here.
          </p>
        ) : (
          dmThreads.map((thread) => {
            const isActive = activeContext?.type === "dm" && activeContext.threadId === thread.id;
            return (
              <button
                key={thread.id}
                onClick={() => onSelectDm(thread)}
                className={ROW_CLASS}
                style={netRow(isActive)}
              >
                <div
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px]"
                  style={{ background: "var(--term-border)", color: "var(--term-muted)" }}
                >
                  {getInitials(thread.otherUser.fullName)}
                </div>
                <span className="truncate">{thread.otherUser.fullName || "User"}</span>
                {thread.unreadCount > 0 && (
                  <span
                    className="ml-auto flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full px-1 text-[11px] font-bold"
                    style={{ background: "var(--term-accent)", color: "var(--term-bg)" }}
                  >
                    {thread.unreadCount}
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>
      <div className="mt-auto border-t px-3 py-3" style={{ borderColor: "var(--term-border)" }}>
        <div className={sectionLabelClass} style={sectionLabelStyle}>
          On Air Now
        </div>
        {onlineUsers.length > 0 ? (
          onlineUsers.map((u) => (
            <div
              key={u.id}
              className="flex min-w-0 items-center gap-2 py-1 text-sm"
              style={{ color: "var(--term-muted)" }}
            >
              <div
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ background: "var(--term-success)" }}
              />
              <span className="truncate">{u.fullName || "User"}</span>
            </div>
          ))
        ) : (
          <div className="py-1 text-sm italic" style={{ color: "var(--term-muted)" }}>
            No one on the air right now
          </div>
        )}
      </div>
    </div>
  );
}
