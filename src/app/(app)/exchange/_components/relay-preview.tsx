"use client";

import Link from "next/link";

import { ArrowRight, Hash } from "lucide-react";

import { useApi } from "@/lib/swr-config";

interface ChannelPreview {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  activity30d: number;
  lastMessage: { snippet: string; senderName: string | null; createdAt: string } | null;
}

function timeAgo(iso: string): string {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

/** A live index of relay channels proving the mesh is talking.
 * Channel cards deep-link into the full relay; deliberately light. */
export function RelayPreview() {
  const { data, isLoading } = useApi<{ channels: ChannelPreview[] }>("/api/v1/terminal/preview");

  return (
    <div>
      <p className="mb-4 font-mono text-[11px] uppercase tracking-[0.16em] text-ash">
        Channels on the relay
      </p>

      {isLoading && <p className="text-sm text-ash">tuning in…</p>}

      <div className="grid gap-3 sm:grid-cols-2">
        {(data?.channels ?? []).map((channel) => (
          <Link
            key={channel.id}
            href="/relay"
            className="group vessel flex flex-col p-4 transition-colors hover:border-mercury/40"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 font-mono text-sm text-mercury">
                <Hash className="h-3.5 w-3.5" />
                {channel.name}
              </p>
              <span className="font-mono text-[11px] text-ash">{channel.activity30d} msgs/30d</span>
            </div>
            {channel.description && (
              <p className="mt-1.5 text-sm text-ash">{channel.description}</p>
            )}
            <div className="mt-auto pt-3">
              {channel.lastMessage ? (
                <p className="truncate text-xs text-parchment">
                  <span className="text-gold">{channel.lastMessage.senderName || "someone"}:</span>{" "}
                  {channel.lastMessage.snippet}
                  <span className="ml-2 text-ash">{timeAgo(channel.lastMessage.createdAt)}</span>
                </p>
              ) : (
                <p className="text-xs italic text-ash">quiet — be the first to transmit</p>
              )}
            </div>
            <span className="mt-2 inline-flex items-center gap-1 text-[11px] text-mercury opacity-0 transition-opacity group-hover:opacity-100">
              join channel <ArrowRight className="h-3 w-3" />
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
