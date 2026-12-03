"use client";

import { useState, useEffect, useRef, useCallback } from "react";

import { useRouter } from "next/navigation";

import type { RealtimeChannel } from "@supabase/supabase-js";
import {
  X,
  Menu,
  Loader2,
  Paperclip,
  Send,
  Smile,
  Mic,
  MicOff,
  Reply,
  Radio,
  Plus,
  Bell,
  Users,
  CircleHelp,
  Star,
  Award,
  Info,
} from "lucide-react";

import type { ApiAcceptance, ApiContract } from "@/lib/api-types";
import { CENTRAL_COAST_SUBURBS } from "@/lib/data/central-coast-suburbs";
import { compressImage } from "@/lib/image-compress";
import { createClient } from "@/lib/supabase/client";

import { parseCallOut, parseIntent } from "./terminal-agent";
import { COMMANDS, findClosestCommands } from "./terminal-commands";
import { dispatchCommand } from "./terminal-handlers/index";
import type { MyProfile } from "./terminal-handlers/types";
import { useThemeStyles, useNotificationSound, useSwipeGesture } from "./terminal-hooks";
import { parsePipeline, reverseISearch, type SearchMatch } from "./terminal-input-engine";
import { TerminalMasthead } from "./terminal-masthead";
import { TerminalMessageList } from "./terminal-message-list";
import {
  createFlushGuard,
  enqueueTransmission,
  flushOutboxQueue,
  loadOutbox,
  saveOutbox,
  type QueuedTransmission,
} from "./terminal-offline";
import {
  loadSession,
  saveSession,
  syncGamification,
  resolveAlias,
  resolveMacro,
  type TerminalSession,
  type WizardData,
  type WizardState,
  type WizardValue,
} from "./terminal-session";
import { TerminalSidebar } from "./terminal-sidebar";
import { buildNeedSubmitBody, formatApiError, str } from "./terminal-submit";
import { roomKeyOf } from "./terminal-types";
import type {
  Channel,
  Thread,
  Msg,
  SysMsg,
  ActiveContext,
  OnlineUser,
  PendingChoice,
  ReplyTarget,
  Attachment,
  Reaction,
} from "./terminal-types";
import { pushUndo } from "./terminal-undo";
import {
  MAIN_WELCOME_SCRIPT,
  WELCOME_DEEP_DIVES,
  WELCOME_LINE_DELAY_MS,
  type WelcomeScript,
} from "./terminal-welcome";
import { advanceWizard, createCallOutWizard, getPrompt, getSteps } from "./terminal-wizard";

// Minimal Web Speech API surface (not in the TS DOM lib).
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: { length: number; [index: number]: SpeechRecognitionResultLike };
}
interface SpeechRecognitionErrorLike {
  error: string;
}
interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

/** Message row as delivered by Supabase Realtime `postgres_changes` payloads (snake_case columns). */
interface RealtimeIncomingMessage {
  id: string;
  sender_id: string;
  content: string;
  created_at: string;
  channel_id?: string | null;
  thread_id?: string | null;
  attachments?: unknown;
  reactions?: unknown;
}

/** Broadcast payload for the terminal typing indicator (one channel per room). */
interface TypingBroadcastPayload {
  senderName?: string;
}

type HandleSubmitFn = (e?: React.FormEvent, voiceText?: string) => Promise<void>;

// Constants

const COMMON_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🔥", "🎉", "🙏", "👏", "🤔"];

/** Hard cap on voice-note length — recording auto-stops (and sends) at this point. */
const MAX_RECORDING_SECONDS = 120;

// Component

export default function TerminalClient() {
  const router = useRouter();
  const supabase = createClient();

  // Refs
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isNearBottomRef = useRef(true);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Auth
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<{ id: string } | null>(null);
  const [myProfile, setMyProfile] = useState<MyProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  // Data
  const [channels, setChannels] = useState<Channel[]>([]);
  const [dmThreads, setDmThreads] = useState<Thread[]>([]);
  // Separate loaded flags — realtime filters and deep links must wait for the
  // list they depend on, never subscribe/apply against an empty one.
  const [channelsLoaded, setChannelsLoaded] = useState(false);
  const [dmThreadsLoaded, setDmThreadsLoaded] = useState(false);
  const [activeContext, setActiveContext] = useState<ActiveContext>({
    type: "console",
    name: "Base station",
  });
  const [dismissedPublicWarning, setDismissedPublicWarning] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [sysMessages, setSysMessages] = useState<SysMsg[]>([]);

  // Input
  const [input, setInput] = useState("");
  const [cmdHistory, setCmdHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [isLoading, setIsLoading] = useState(false);
  const [tabSuggestions, setTabSuggestions] = useState<{ name: string; description: string }[]>([]);
  const [tabIndex, setTabIndex] = useState(0);

  // Reverse-i-search
  const [reverseSearchMode, setReverseSearchMode] = useState(false);
  const [reverseSearchQuery, setReverseSearchQuery] = useState("");
  const [reverseSearchMatch, setReverseSearchMatch] = useState<SearchMatch | null>(null);
  const [reverseSearchIndex, setReverseSearchIndex] = useState(-1);

  // Argument autocomplete
  const [argSuggestions, setArgSuggestions] = useState<{ label: string; value: string }[]>([]);

  // Performance
  const [lastCommandTime, setLastCommandTime] = useState<number | null>(null);

  // UI
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);
  const [showEmojiPicker, setShowEmojiPicker] = useState<string | null>(null);
  const [showInputEmojiPicker, setShowInputEmojiPicker] = useState(false);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [showMeshInfo, setShowMeshInfo] = useState(false);

  // Attachments
  const [pendingAttachments, setPendingAttachments] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);

  // Wizard / choices
  const [pendingChoices, setPendingChoices] = useState<PendingChoice | null>(null);
  const [session, setSession] = useState<TerminalSession | null>(null);
  const [wizard, setWizardState] = useState<WizardState | null>(null);
  // Where to return when a wizard ends and we auto-moved to the trade desk.
  const deskReturnContextRef = useRef<ActiveContext | null>(null);
  // A channel broadcast that parsed as a call-out — offered back to its sender.
  const [callOutOffer, setCallOutOffer] = useState<{ text: string; channelId: string } | null>(
    null
  );
  const welcomeTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const welcomeAutoPlayedRef = useRef(false);
  // Welcome-net demo state (rendered only in that room): which script is
  // loaded, how many lines have played, and whether it's mid-transmission.
  const [welcomeScript, setWelcomeScript] = useState<WelcomeScript>(MAIN_WELCOME_SCRIPT);
  const [welcomeLineCount, setWelcomeLineCount] = useState(0);
  const [welcomePlaying, setWelcomePlaying] = useState(false);

  // Off-grid state: outbound transmissions queue locally and flush on reconnect.
  const [isOnline, setIsOnline] = useState(() =>
    typeof window === "undefined" ? true : navigator.onLine
  );
  const [outbox, setOutbox] = useState<QueuedTransmission[]>([]);
  const [meshNodeName, setMeshNodeName] = useState<string | null>(null);
  const flushGuardRef = useRef(createFlushGuard());

  // The trade desk is where structured flows run: starting a wizard anywhere
  // else (a channel, a DM, even the base station) moves you to the desk, and
  // finishing or cancelling returns you to exactly where you were. The wizard
  // belongs to the desk alone — it never appears in any other room.
  function setWizard(w: WizardState | null) {
    const atDesk = activeContext.type === "console" && activeContext.name === "Trade desk";
    if (w && !atDesk) {
      if (!deskReturnContextRef.current) deskReturnContextRef.current = activeContext;
      setActiveContext({ type: "console", name: "Trade desk" });
    } else if (!w && deskReturnContextRef.current) {
      setActiveContext(deskReturnContextRef.current);
      deskReturnContextRef.current = null;
    }
    setWizardState(w);
  }

  // Theme
  const { vars: themeVars } = useThemeStyles(session?.settings.theme || "default");

  // Notification sound
  const notifySoundEnabled = !!session?.settings.notifyDm;
  const playNotifySound = useNotificationSound(notifySoundEnabled);

  // Notification settings ref to avoid rebuilding subscriptions on every session change
  const notifyMentionRef = useRef(false);
  const notifyDmRef = useRef(false);
  useEffect(() => {
    notifyMentionRef.current = !!session?.settings.notifyMention;
    notifyDmRef.current = !!session?.settings.notifyDm;
  }, [session]);

  // Typing indicator state
  const [typingUsers, setTypingUsers] = useState<Record<string, number>>({});

  // Reply state
  const [replyingTo, setReplyingTo] = useState<ReplyTarget | null>(null);

  // Voice input
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const voiceTranscriptRef = useRef("");
  const voiceInterimRef = useRef("");
  const voiceLastIndexRef = useRef(-1);
  const voiceManuallyStoppedRef = useRef(false);
  const handleSubmitRef = useRef<HandleSubmitFn | null>(null);
  const activeContextRef = useRef<ActiveContext | null>(null);
  const myProfileRef = useRef<MyProfile | null>(null);
  const sessionRef = useRef<TerminalSession | null>(null);

  // Voice message recording
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingStreamRef = useRef<MediaStream | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordStartTimeRef = useRef<number>(0);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isHoldingRef = useRef(false);
  const isRecordingRef = useRef(false);
  // Set before a cancel/unmount stop so onstop discards instead of sending.
  const recordingCancelledRef = useRef(false);
  const recordingMimeTypeRef = useRef<string>("audio/webm");
  const releaseListenerRef = useRef<(() => void) | null>(null);

  // Channel unread tracking (local)
  const [channelUnread, setChannelUnread] = useState<Record<string, number>>({});

  // Swipe gestures
  useSwipeGesture(
    () => setSidebarOpen(true),
    () => setSidebarOpen(false)
  );

  // ─── Effects ───────────────────────────────────────────────

  // Auth init
  useEffect(() => {
    let cancelled = false;
    async function init() {
      const {
        data: { user: u },
      } = await supabase.auth.getUser();
      if (cancelled) return;
      if (!u) {
        router.push("/login");
        return;
      }
      setUser({ id: u.id });

      try {
        const res = await fetch("/api/v1/profiles/me");
        if (res.ok) {
          const profile = await res.json();
          setMyProfile(profile);
          setIsAdmin(profile?.isAdmin || false);
        }
      } catch {
        // ignore
      }

      setAuthChecked(true);
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [router, supabase]);

  // Session load — render-adjust pattern (sanctioned alternative to setState-in-effect)
  const [sessionLoadedFor, setSessionLoadedFor] = useState<string | null>(null);
  if (user?.id && sessionLoadedFor !== user.id) {
    setSessionLoadedFor(user.id);
    const s = loadSession(user.id);
    setSession(s);
    if (s.wizard) setWizard(s.wizard);
  }

  // Welcome message
  useEffect(() => {
    if (!authChecked || !user) return;
    const welcomeId = "welcome-" + user.id;
    const hasWelcomed = sessionStorage.getItem(welcomeId);
    if (!hasWelcomed) {
      sessionStorage.setItem(welcomeId, "1");
      addSys(
        "📡 ANTIDOSIS RELAY — local exchange network online.\nWelcome, " +
          (myProfile?.fullName || "Guest") +
          "! Type /help to get started.",
        "info"
      );
    }
  }, [authChecked, user, myProfile]);

  // Welcome net: auto-play the demo exchange for first-time members. Skipped
  // when a wizard was restored from the session — the desk owns the screen then.
  useEffect(() => {
    if (!session || welcomeAutoPlayedRef.current) return;
    welcomeAutoPlayedRef.current = true;
    if (session.welcomeSeen || session.wizard) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time boot into the demo room from the persisted session
    setActiveContext({ type: "console", name: "Welcome net" });
    // Resume mid-demo rather than restarting if lines already played.
    const from = welcomeLineCount < MAIN_WELCOME_SCRIPT.lines.length ? welcomeLineCount : 0;
    playWelcome(MAIN_WELCOME_SCRIPT, from);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  // Leaving the welcome net pauses playback (resumable); unmount clears timers
  useEffect(() => {
    if (activeContext.name !== "Welcome net") {
      stopWelcome();
    }
  }, [activeContext]);
  useEffect(() => () => welcomeTimersRef.current.forEach(clearTimeout), []);

  // Outbox restore — render-adjust pattern (same sanction as the session load)
  const [outboxLoadedFor, setOutboxLoadedFor] = useState<string | null>(null);
  if (user?.id && outboxLoadedFor !== user.id) {
    setOutboxLoadedFor(user.id);
    setOutbox(loadOutbox(user.id));
  }

  // Off-grid: track connectivity, learn the bound node
  useEffect(() => {
    if (!user) return;
    fetch("/api/v1/mesh-identities/mine")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const active = (data?.identities ?? []).find(
          (i: { status?: string }) => i.status === "active"
        );
        if (active?.meshName) setMeshNodeName(active.meshName);
      })
      .catch(() => {});

    const goOffline = () => setIsOnline(false);
    const goOnline = () => {
      setIsOnline(true);
      flushOutbox();
    };
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Flush a queue restored from a previous session on mount — the "online"
  // event only fires on a reconnect, so a stale queue would otherwise sit.
  useEffect(() => {
    if (!user || !navigator.onLine) return;
    flushOutbox();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  /** Send everything queued while off the grid, in order. */
  async function flushOutbox() {
    const userId = user?.id;
    if (!userId) return;
    const queue = loadOutbox(userId);
    if (queue.length === 0) return;
    await flushGuardRef.current(async () => {
      addSys(
        `📡 Back online — sending ${queue.length} queued transmission${queue.length > 1 ? "s" : ""}…`,
        "info"
      );
      const summary = await flushOutboxQueue({
        items: queue,
        send: async (item) => {
          const res = await fetch(
            item.kind === "channel" ? "/api/v1/terminal/messages" : "/api/v1/terminal/dm/messages",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(
                item.kind === "channel"
                  ? { channelId: item.targetId, content: item.content }
                  : { userId: item.targetId, content: item.content }
              ),
            }
          );
          if (res.ok) return { ok: true };
          const data = await res.json().catch(() => ({}));
          return { ok: false, status: res.status, error: data.error };
        },
        onOutcome: (outcome) => {
          if (outcome.result === "dropped") {
            addSys(
              `⚠️ A queued message to ${outcome.item.targetName} was not sent: ${outcome.error || outcome.status}`,
              "error"
            );
          }
        },
      });
      // Drop the attempted items from storage; anything enqueued while the
      // flush was in flight survives because the queue is reloaded here.
      const completed = new Set(summary.outcomes.map((o) => o.item.id));
      const next = loadOutbox(userId).filter((item) => !completed.has(item.id));
      saveOutbox(userId, next);
      setOutbox(next);
      if (summary.sent > 0) {
        addSys(
          `📡 ${summary.sent} queued transmission${summary.sent > 1 ? "s" : ""} sent.`,
          "success"
        );
      }
    });
  }

  // Session persistence
  useEffect(() => {
    if (!session) return;
    const s = { ...session, wizard };
    saveSession(s);
  }, [session, wizard]);

  // Fetch channels
  useEffect(() => {
    if (!user) return;
    fetch("/api/v1/terminal/channels")
      .then((r) => r.json())
      .then((data) => {
        if (data.channels) setChannels(data.channels);
      })
      .catch(() => {})
      .finally(() => setChannelsLoaded(true));
  }, [user]);

  // Fetch DM threads (also refreshes sidebar unread badges — the messages GET
  // marks a thread read server-side, so refetch after opening one).
  const refetchDmThreads = useCallback(() => {
    fetch("/api/v1/terminal/dm/threads")
      .then((r) => r.json())
      .then((data) => {
        if (data.threads) setDmThreads(data.threads);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) return;
    fetch("/api/v1/terminal/dm/threads")
      .then((r) => r.json())
      .then((data) => {
        if (data.threads) setDmThreads(data.threads);
      })
      .catch(() => {})
      .finally(() => setDmThreadsLoaded(true));
  }, [user]);

  // Deep linking from URL — parsed once, applied via render-adjust once data lands
  const [deepLink] = useState<{ kind: "channel" | "dm"; value: string } | null>(() => {
    if (typeof window === "undefined") return null;
    const params = new URLSearchParams(window.location.search);
    const channel = params.get("channel");
    const dm = params.get("dm");
    if (channel) return { kind: "channel", value: channel };
    if (dm) return { kind: "dm", value: dm };
    return null;
  });
  const [deepLinkApplied, setDeepLinkApplied] = useState(false);
  if (deepLink && !deepLinkApplied) {
    // Gate on the list the link resolves against — applying early against an
    // empty list would swallow the link.
    if (deepLink.kind === "channel" && channelsLoaded) {
      setDeepLinkApplied(true);
      const ch = channels.find((c) => c.slug === deepLink.value || c.name === deepLink.value);
      if (ch) setActiveContext({ type: "channel", id: ch.id, name: ch.name });
    } else if (deepLink.kind === "dm" && dmThreadsLoaded) {
      setDeepLinkApplied(true);
      const thread = dmThreads.find((t) => t.otherUser.id === deepLink.value);
      if (thread) {
        setActiveContext({
          type: "dm",
          threadId: thread.id,
          otherUserId: thread.otherUser.id,
          otherUserName: thread.otherUser.fullName || "User",
        });
      }
    }
  }

  // Reset message state on context change — render-adjust pattern
  const [messagesLoadedFor, setMessagesLoadedFor] = useState<ActiveContext | null>(null);
  if (messagesLoadedFor !== activeContext) {
    setMessagesLoadedFor(activeContext);
    setMessages([]);
    const loadable =
      activeContext.type === "channel" ||
      (activeContext.type === "dm" && !!(activeContext.threadId || activeContext.otherUserId));
    setIsLoading(loadable);
  }

  // Mark-as-read on context change — render-adjust pattern. Unread badges are
  // local state; opening a room clears its badge.
  const [readMarkedFor, setReadMarkedFor] = useState<string | null>(null);
  if (activeContext) {
    const readKey = activeContext.type === "channel" ? activeContext.id : activeContext.threadId;
    if (readKey && readMarkedFor !== readKey) {
      setReadMarkedFor(readKey);
      if (activeContext.type === "channel") {
        setChannelUnread((prev) => {
          const n = { ...prev };
          delete n[readKey];
          return n;
        });
      }
    }
  }

  // Load messages when context changes — abort on switch so a slow previous
  // room can never paint into the current one.
  useEffect(() => {
    if (!activeContext || activeContext.type === "console") return;
    const ctx = activeContext;

    let url: string;
    if (ctx.type === "channel") {
      url = "/api/v1/terminal/messages?channelId=" + ctx.id + "&limit=100";
    } else if (ctx.threadId) {
      url = "/api/v1/terminal/dm/messages?threadId=" + ctx.threadId + "&limit=100";
    } else if (ctx.otherUserId) {
      // Fresh DM with no thread yet — the GET resolves (and creates) it server-side.
      url = "/api/v1/terminal/dm/messages?userId=" + ctx.otherUserId + "&limit=100";
    } else {
      // Nothing to load (the render-adjust above already cleared the spinner).
      return;
    }

    const controller = new AbortController();
    fetch(url, { signal: controller.signal })
      .then((r) => r.json())
      .then((data) => {
        if (controller.signal.aborted) return;
        if (data.messages) {
          setMessages(data.messages);
        }
        if (ctx.type === "dm") {
          // Opening a thread marks it read server-side — refresh the badge.
          refetchDmThreads();
          if (data.threadId && data.threadId !== ctx.threadId) {
            setActiveContext((prev) =>
              prev.type === "dm" && !prev.threadId && prev.otherUserId === ctx.otherUserId
                ? { ...prev, threadId: data.threadId }
                : prev
            );
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [activeContext, refetchDmThreads]);

  // Auto-scroll (smart)
  useEffect(() => {
    if (scrollRef.current && isNearBottomRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sysMessages, welcomeLineCount]);

  // Track scroll position
  const onScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const threshold = 80;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < threshold;
    isNearBottomRef.current = nearBottom;
    setShowScrollButton(!nearBottom);
  }, []);

  // Presence heartbeat
  useEffect(() => {
    if (!user) return;
    const beat = () => {
      fetch("/api/v1/terminal/presence", { method: "POST" }).catch(() => {});
    };
    beat();
    const interval = setInterval(beat, 60000);
    return () => clearInterval(interval);
  }, [user]);

  // Fetch online users
  useEffect(() => {
    if (!user) return;
    const fetchOnline = () => {
      fetch("/api/v1/terminal/presence")
        .then((r) => r.json())
        .then((data) => {
          if (data.users) setOnlineUsers(data.users);
        })
        .catch(() => {});
    };
    fetchOnline();
    const interval = setInterval(fetchOnline, 30000);
    return () => clearInterval(interval);
  }, [user]);

  // Visibility change (for notification sound timing)
  const wasHiddenRef = useRef(false);
  useEffect(() => {
    const handler = () => {
      wasHiddenRef.current = document.hidden;
    };
    document.addEventListener("visibilitychange", handler);
    return () => document.removeEventListener("visibilitychange", handler);
  }, []);

  // Room switches reset composer-scoped state — a reply draft, staged files or
  // a pending choice belong to the room they were made in, never the next one
  // (render-adjust pattern, same sanction as the message reset above).
  const [composerResetFor, setComposerResetFor] = useState<ActiveContext | null>(null);
  if (composerResetFor !== activeContext) {
    setComposerResetFor(activeContext);
    setReplyingTo(null);
    setPendingAttachments([]);
    setPendingChoices(null);
    setTypingUsers({});
  }

  // Realtime subscriptions
  const senderCacheRef = useRef<
    Map<string, { id: string; fullName: string | null; avatarUrl: string | null }>
  >(new Map());

  // Hydrate realtime payloads directly (payload.new is the full row) instead of
  // fetching "latest" — the fetch-latest approach drops messages when two land
  // in the same fetch window.
  const appendRealtimeMessage = useCallback(
    (msg: {
      id: string;
      senderId: string;
      content: string;
      createdAt: string;
      attachments?: unknown;
      reactions?: unknown;
    }) => {
      const append = (sender: { id: string; fullName: string | null; avatarUrl: string | null }) =>
        setMessages((prev) => {
          if (prev.find((m) => m.id === msg.id)) return prev;
          const incoming: Msg = {
            id: msg.id,
            content: msg.content,
            createdAt: msg.createdAt,
            sender,
            attachments: (msg.attachments ?? []) as Attachment[],
            reactions: (msg.reactions ?? []) as Reaction[],
          };
          return [...prev, incoming];
        });

      if (myProfile && msg.senderId === myProfile.id) {
        append({ id: myProfile.id, fullName: myProfile.fullName, avatarUrl: myProfile.avatarUrl });
        return;
      }
      const cached = senderCacheRef.current.get(msg.senderId);
      if (cached) {
        append(cached);
        return;
      }
      fetch(`/api/v1/profiles/${msg.senderId}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((p) => {
          const s = p
            ? { id: p.id as string, fullName: p.fullName, avatarUrl: p.avatarUrl }
            : { id: msg.senderId, fullName: null, avatarUrl: null };
          senderCacheRef.current.set(msg.senderId, s);
          append(s);
        })
        .catch(() => {});
    },
    [myProfile]
  );

  // Id lists as joined keys: subscriptions rebuild only when the SET of rooms
  // changes — never on an activeContext switch or a badge-only threads refetch.
  const channelIdsKey = channels.map((c) => c.id).join(",");
  const dmThreadIdsKey = dmThreads.map((t) => t.id).join(",");
  const typingRoomKey = roomKeyOf(activeContext);

  useEffect(() => {
    // Never subscribe with an empty filter — gate until the channel list lands.
    if (!user || !channelsLoaded || !channelIdsKey) return;
    const sub = supabase
      // Unique name per effect run: re-subscribing a same-named channel throws
      // (see notification-realtime.tsx).
      .channel(`terminal-messages:${user.id}:${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "terminal_messages",
          filter: `channel_id=in.(${channelIdsKey})`,
        },
        (payload) => {
          const row = payload.new as RealtimeIncomingMessage;
          const ctx = activeContextRef.current;
          if (ctx?.type === "channel" && row.channel_id === ctx.id) {
            appendRealtimeMessage({
              id: row.id,
              senderId: row.sender_id,
              content: row.content,
              createdAt: row.created_at,
              attachments: row.attachments,
              reactions: row.reactions,
            });
          } else if (row.channel_id && row.sender_id !== myProfileRef.current?.id) {
            // Traffic on another net — badge it, but never for our own sends.
            const chId = row.channel_id;
            setChannelUnread((prev) => ({
              ...prev,
              [chId]: (prev[chId] || 0) + 1,
            }));
            if (document.hidden && notifyMentionRef.current) {
              playNotifySound();
            }
          }
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(sub);
    };
  }, [user, channelsLoaded, channelIdsKey, supabase, playNotifySound, appendRealtimeMessage]);

  useEffect(() => {
    // Never subscribe with an empty filter — gate until the thread list lands.
    if (!user || !dmThreadsLoaded || !dmThreadIdsKey) return;
    const sub = supabase
      .channel(`terminal-dms:${user.id}:${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "direct_messages",
          filter: `thread_id=in.(${dmThreadIdsKey})`,
        },
        (payload) => {
          const row = payload.new as RealtimeIncomingMessage;
          const ctx = activeContextRef.current;
          if (ctx?.type === "dm" && row.thread_id && row.thread_id === ctx.threadId) {
            appendRealtimeMessage({
              id: row.id,
              senderId: row.sender_id,
              content: row.content,
              createdAt: row.created_at,
              attachments: row.attachments,
              reactions: row.reactions,
            });
            if (document.hidden) {
              playNotifySound();
            }
          } else if (document.hidden && notifyDmRef.current) {
            playNotifySound();
          }
          // Refresh DM threads list (badges, last-message previews)
          refetchDmThreads();
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(sub);
    };
  }, [
    user,
    dmThreadsLoaded,
    dmThreadIdsKey,
    supabase,
    playNotifySound,
    appendRealtimeMessage,
    refetchDmThreads,
  ]);

  // Typing indicator — one broadcast channel per room. A single global channel
  // would leak who is typing into which DM to everyone listening.
  const typingChannelRef = useRef<RealtimeChannel | null>(null);
  useEffect(() => {
    if (!user || typingRoomKey.startsWith("console:")) return;
    const ch = supabase.channel(`terminal-typing:${typingRoomKey}:${crypto.randomUUID()}`, {
      config: { broadcast: { self: false } },
    });
    typingChannelRef.current = ch;
    ch.on("broadcast", { event: "typing" }, (payload) => {
      const { senderName } = payload.payload as TypingBroadcastPayload;
      if (!senderName) return;
      setTypingUsers((prev) => ({ ...prev, [senderName]: Date.now() }));
      setTimeout(() => {
        setTypingUsers((prev) => {
          const n = { ...prev };
          delete n[senderName];
          return n;
        });
      }, 3000);
    }).subscribe();
    return () => {
      typingChannelRef.current = null;
      supabase.removeChannel(ch);
    };
  }, [user, typingRoomKey, supabase]);

  const sendTyping = useCallback(() => {
    if (!user || !activeContext || activeContext.type === "console") return;
    const ch = typingChannelRef.current;
    if (ch && ch.state === "joined") {
      ch.send({
        type: "broadcast",
        event: "typing",
        payload: {
          senderName: myProfile?.fullName || "Someone",
        },
      });
    }
  }, [user, activeContext, myProfile]);

  // Focus input on mount — desktop only; on mobile an auto-focused field
  // pops the keyboard over the room drawer before the member has chosen a room.
  useEffect(() => {
    if (!window.matchMedia("(max-width: 767px)").matches) {
      inputRef.current?.focus();
    }
  }, []);

  // Mobile: the room list starts open so stations/channels are discoverable —
  // picking a room (or tapping outside) collapses it, the header button
  // brings it back. Runs post-mount to avoid a hydration mismatch.
  useEffect(() => {
    if (window.matchMedia("(max-width: 767px)").matches) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time drawer gate reading viewport before first interaction
      setSidebarOpen(true);
    }
  }, []);

  const toggleVoice = useCallback(() => {
    if (isListening) {
      voiceManuallyStoppedRef.current = true;
      try {
        recognitionRef.current?.stop();
      } catch {
        setIsListening(false);
      }
      return;
    }

    // Prefer webkit prefix — Edge's unprefixed SpeechRecognition can be non-functional
    const SR =
      (
        window as unknown as {
          webkitSpeechRecognition?: SpeechRecognitionCtor;
          SpeechRecognition?: SpeechRecognitionCtor;
        }
      ).webkitSpeechRecognition ??
      (
        window as unknown as {
          webkitSpeechRecognition?: SpeechRecognitionCtor;
          SpeechRecognition?: SpeechRecognitionCtor;
        }
      ).SpeechRecognition;
    if (!SR) {
      addSys("Voice input not supported in this browser. Try Chrome or Edge.", "error");
      return;
    }

    // Diagnostic: log current mic permission state
    if (navigator.permissions) {
      navigator.permissions
        .query({ name: "microphone" as PermissionName })
        .then(() => {
          // mic permission checked silently
        })
        .catch(() => {});
    }

    // Create a fresh recognition object for each session
    const rec = new SR();
    rec.continuous = false;
    rec.interimResults = true;
    // Let the browser pick the default locale instead of forcing en-AU
    // rec.lang = "en-AU";

    rec.onstart = () => {
      voiceTranscriptRef.current = "";
      voiceInterimRef.current = "";
      voiceLastIndexRef.current = -1;
      voiceManuallyStoppedRef.current = false;
      setIsListening(true);
    };

    rec.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (i > voiceLastIndexRef.current && event.results[i].isFinal) {
          voiceTranscriptRef.current += event.results[i][0].transcript;
          voiceLastIndexRef.current = i;
        }
      }
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (!event.results[i].isFinal) {
          interim += event.results[i][0].transcript;
        }
      }
      voiceInterimRef.current = interim;
    };

    rec.onend = () => {
      setIsListening(false);
      const transcript = (voiceTranscriptRef.current + voiceInterimRef.current).trim();
      if (!transcript) return;

      if (voiceManuallyStoppedRef.current) {
        setInput((prev) => (prev ? prev + " " : "") + transcript);
        return;
      }

      // Voice is keyed-mic traffic: the transcript transmits everywhere. In
      // the base station it runs the same call-out drafting as typed text —
      // say "I need a plumber in Gosford, offering $80" and the call drafts.
      // (Tapping to stop instead of letting it end still fills the input for
      // editing — that's the manual-stop branch above.)
      handleSubmitRef.current?.(undefined, transcript);
    };

    rec.onerror = (event) => {
      setIsListening(false);
      const err = event.error;
      if (err === "no-speech") {
        addSys("No speech detected. Try speaking closer to the mic.", "error");
      } else if (err === "audio-capture") {
        addSys("No microphone found. Check your audio settings.", "error");
      } else if (err === "not-allowed") {
        addSys(
          "Voice recognition blocked. Check: (1) Windows Settings → Privacy → Speech → 'Online speech recognition' = ON, (2) Edge lock icon → Microphone = Allow, (3) Try Chrome instead of Edge.",
          "error"
        );
      } else if (err === "network") {
        addSys("Voice recognition network error. Check your connection.", "error");
      } else if (err !== "aborted") {
        addSys("Voice recognition error: " + err, "error");
      }
    };

    recognitionRef.current = rec;

    try {
      rec.start();
    } catch (err) {
      if ((err as DOMException | null)?.name === "NotAllowedError") {
        addSys(
          "Voice recognition blocked. Check: (1) Windows Settings → Privacy → Speech → 'Online speech recognition' = ON, (2) Edge lock icon → Microphone = Allow, (3) Try Chrome instead of Edge.",
          "error"
        );
      } else {
        addSys(
          "Could not start voice input. " + (err instanceof Error ? err.message : ""),
          "error"
        );
      }
    }
  }, [isListening]);

  // Voice message recording
  function removeReleaseListeners() {
    if (releaseListenerRef.current) {
      window.removeEventListener("pointerup", releaseListenerRef.current);
      window.removeEventListener("mouseup", releaseListenerRef.current);
      releaseListenerRef.current = null;
    }
  }

  // Unmount cleanup: never leave the mic hot or a timer running.
  useEffect(() => {
    return () => {
      recordingCancelledRef.current = true;
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
      removeReleaseListeners();
      if (mediaRecorderRef.current?.state === "recording") mediaRecorderRef.current.stop();
      recordingStreamRef.current?.getTracks().forEach((t) => t.stop());
      recognitionRef.current?.abort();
    };
  }, []);

  function startRecording() {
    // Voice notes transmit immediately — block before the mic opens when there
    // is nowhere to send them or no link to send them over.
    const ctx = activeContextRef.current;
    if (!ctx || ctx.type === "console") {
      addSys("Tune into a channel or open a Direct to send voice messages.", "error");
      return;
    }
    if (!navigator.onLine) {
      addSys("📡 You're off the grid — voice messages can't queue. Send text instead.", "error");
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((stream) => {
        recordingStreamRef.current = stream;
        // Opus/WebM where supported, MP4/AAC (Safari) otherwise.
        const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : MediaRecorder.isTypeSupported("audio/mp4")
            ? "audio/mp4"
            : "";
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);
        recordingMimeTypeRef.current = recorder.mimeType || "audio/webm";
        mediaRecorderRef.current = recorder;
        recordingChunksRef.current = [];
        recordingCancelledRef.current = false;

        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) recordingChunksRef.current.push(e.data);
        };

        recorder.onstop = () => {
          removeReleaseListeners();
          stream.getTracks().forEach((t) => t.stop());
          recordingStreamRef.current = null;
          if (recordingCancelledRef.current) {
            recordingChunksRef.current = [];
            return;
          }
          const blob = new Blob(recordingChunksRef.current, { type: recordingMimeTypeRef.current });
          sendVoiceMessage(blob);
        };

        recorder.onerror = () => {
          removeReleaseListeners();
          setIsRecording(false);
          isRecordingRef.current = false;
          if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
          stream.getTracks().forEach((t) => t.stop());
          addSys("Recording failed.", "error");
        };

        // The mic button unmounts while recording — window-level release
        // listeners keep release-to-send working on desktop.
        const onRelease = () => {
          if (isRecordingRef.current) stopRecording();
        };
        releaseListenerRef.current = onRelease;
        window.addEventListener("pointerup", onRelease);
        window.addEventListener("mouseup", onRelease);

        recorder.start();
        isRecordingRef.current = true;
        setIsRecording(true);
        setRecordingDuration(0);
        recordStartTimeRef.current = Date.now();
        recordingTimerRef.current = setInterval(() => {
          const elapsed = Math.floor((Date.now() - recordStartTimeRef.current) / 1000);
          setRecordingDuration(elapsed);
          if (elapsed >= MAX_RECORDING_SECONDS) stopRecording();
        }, 1000);
      })
      .catch((err: unknown) => {
        addSys(
          "Could not access microphone: " + (err instanceof Error ? err.message : ""),
          "error"
        );
      });
  }

  function stopRecording() {
    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    isRecordingRef.current = false;
    setIsRecording(false);
    removeReleaseListeners();
    mediaRecorderRef.current?.stop();
  }

  function cancelRecording() {
    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    isRecordingRef.current = false;
    setIsRecording(false);
    removeReleaseListeners();
    // Flag before stop so onstop discards the take instead of sending it.
    recordingCancelledRef.current = true;
    mediaRecorderRef.current?.stop();
    recordingStreamRef.current?.getTracks().forEach((t) => t.stop());
    addSys("Recording cancelled.", "info");
  }

  async function sendVoiceMessage(blob: Blob) {
    setUploading(true);
    try {
      const mime = recordingMimeTypeRef.current;
      const baseType = mime.split(";")[0];
      const ext = baseType === "audio/mp4" ? "m4a" : "webm";
      const file = new File([blob], `voice-${Date.now()}.${ext}`, { type: baseType });
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", "terminal");
      const res = await fetch("/api/v1/upload", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok || !data.url) {
        addSys(data.error || "Voice upload failed", "error");
        return;
      }
      const att: Attachment = { url: data.url, type: baseType, name: "Voice message" };

      const ctx = activeContextRef.current;
      if (!ctx || ctx.type === "console") {
        addSys("Tune into a channel or open a Direct to send voice messages.", "error");
        return;
      }

      if (ctx.type === "channel") {
        const r = await fetch("/api/v1/terminal/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ channelId: ctx.id, content: "", attachments: [att] }),
        });
        const d = (await r.json()) as { message?: Msg; error?: string };
        const sent = d.message;
        if (r.ok && sent) {
          setMessages((prev) => {
            if (prev.find((m) => m.id === sent.id)) return prev;
            return [...prev, sent];
          });
        } else {
          addSys(d.error || "Failed to send voice message", "error");
        }
      } else {
        const r = await fetch("/api/v1/terminal/dm/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: ctx.otherUserId, content: "", attachments: [att] }),
        });
        const d = (await r.json()) as { message?: Msg; threadId?: string; error?: string };
        const sent = d.message;
        if (r.ok && sent) {
          setMessages((prev) => {
            if (prev.find((m) => m.id === sent.id)) return prev;
            return [...prev, sent];
          });
          if (d.threadId && d.threadId !== ctx.threadId) {
            setActiveContext({ ...ctx, threadId: d.threadId });
          }
        } else {
          addSys(d.error || "Failed to send voice message", "error");
        }
      }
    } catch {
      addSys("Failed to send voice message", "error");
    } finally {
      setUploading(false);
    }
  }

  // ─── Helpers ─────────────────────────────────────────────────

  function addSys(text: string, type: SysMsg["type"] = "info") {
    const room = roomKeyOf(activeContextRef.current);
    setSysMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), text, type, timestamp: Date.now(), room },
    ]);
  }

  /**
   * Pull the server-owned gamification state (Profile.xp, Profile.streakDays
   * and computed badges) into the session mirror and celebrate any badges
   * that are new since the last sync. Called on load and after every
   * XP-earning action — the fixed amounts in the banners are guaranteed by
   * the server, this just syncs the true totals.
   */
  async function refreshGamification() {
    try {
      const res = await fetch("/api/v1/profiles/me");
      if (!res.ok) return;
      const profile = await res.json();
      if (typeof profile?.xp !== "number" || !Array.isArray(profile?.badges)) return;
      const prev = sessionRef.current;
      if (!prev) return;
      const { session: synced, newBadges } = syncGamification(prev, {
        xp: profile.xp,
        badges: profile.badges.filter((b: unknown): b is string => typeof b === "string"),
        streakDays: typeof profile.streakDays === "number" ? profile.streakDays : undefined,
      });
      sessionRef.current = synced;
      setSession(synced);
      if (newBadges.length > 0) {
        addSys(
          `🏅 New badge${newBadges.length > 1 ? "s" : ""} earned: ${newBadges.join(" ")}`,
          "success"
        );
      }
    } catch {
      // Offline or server error — the mirror stays as-is until the next sync.
    }
  }

  // Sync the gamification mirror once the session is restored.
  const gamificationSyncedRef = useRef(false);
  useEffect(() => {
    if (!authChecked || !session || gamificationSyncedRef.current) return;
    gamificationSyncedRef.current = true;
    refreshGamification();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one-time sync per mount; refreshGamification reads refs
  }, [authChecked, session]);

  async function uploadFile(file: File): Promise<Attachment | null> {
    setUploading(true);
    try {
      // Compress large photos client-side to stay under the platform body cap
      const upload = await compressImage(file);
      const formData = new FormData();
      formData.append("file", upload);
      formData.append("folder", "terminal");
      const res = await fetch("/api/v1/upload", { method: "POST", body: formData });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        let msg = `Upload failed (${res.status})`;
        try {
          const j = JSON.parse(text);
          if (j.error) msg = j.error;
        } catch {
          // Non-JSON failure (e.g. platform body-size cap) — surface raw text
          if (text) msg += `: ${text.slice(0, 120)}`;
        }
        addSys(msg, "error");
        return null;
      }
      const data = await res.json();
      return { url: data.url, type: file.type, name: file.name };
    } catch {
      addSys("Upload failed", "error");
      return null;
    } finally {
      setUploading(false);
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || !files.length) return;
    for (const file of Array.from(files)) {
      const att = await uploadFile(file);
      if (att) {
        setPendingAttachments((prev) => [...prev, att]);
      }
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function toggleReaction(messageId: string, emoji: string) {
    if (!activeContext) return;
    const endpoint =
      activeContext.type === "channel"
        ? "/api/v1/terminal/reactions"
        : "/api/v1/terminal/dm/reactions";
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId, emoji }),
      });
      if (!res.ok) return;
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== messageId) return m;
          const existing = m.reactions.find(
            (r) => r.emoji === emoji && r.userId === (myProfile?.id || user?.id)
          );
          if (existing) {
            return {
              ...m,
              reactions: m.reactions.filter((r) => r.id !== existing.id),
            };
          }
          return {
            ...m,
            reactions: [
              ...m.reactions,
              { id: crypto.randomUUID(), emoji, userId: myProfile?.id || user?.id || "" },
            ],
          };
        })
      );
    } catch {
      // ignore
    }
  }

  async function deleteMessage(messageId: string) {
    if (!activeContext) return;
    const endpoint =
      activeContext.type === "channel"
        ? "/api/v1/terminal/messages/" + messageId
        : "/api/v1/terminal/dm/messages/" + messageId;
    try {
      const res = await fetch(endpoint, { method: "DELETE" });
      if (!res.ok) return;
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    } catch {
      // ignore
    }
  }

  /**
   * Submit a finished wizard. Returns true when the flow completed — on any
   * failure (400/403/429/network) it returns false so the caller can keep the
   * draft alive at the review step instead of wiping what the member typed.
   */
  async function submitWizard(type: WizardState["type"], data: WizardData): Promise<boolean> {
    try {
      if (type === "post" || type === "edit_need") {
        const body = buildNeedSubmitBody(type, data);
        if (type === "edit_need" && data.needId) {
          const res = await fetch("/api/v1/needs/" + data.needId, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          });
          const result = await res.json();
          if (res.ok) {
            addSys("Need updated successfully.", "success");
            return true;
          }
          addSys(formatApiError(result, "Failed to update need."), "error");
          return false;
        }
        const res = await fetch("/api/v1/needs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const result = await res.json();
        if (res.ok) {
          addSys("Need posted successfully! +50 XP", "success");
          // The API awarded the XP — resync the mirror for the true total
          // and any new badges.
          void refreshGamification();
          return true;
        }
        addSys(formatApiError(result, "Failed to post need."), "error");
        return false;
      } else if (type === "credential") {
        const body = {
          type: data.type,
          title: data.title,
          subType: data.subType || undefined,
          description: data.description || undefined,
          documentNumber: data.documentNumber || undefined,
          issuedBy: data.issuedBy || undefined,
          issuedAt: data.issuedAt || undefined,
          expiresAt: data.expiresAt || undefined,
          isPublic: !!data.isPublic,
        };
        const res = await fetch("/api/v1/credentials", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const result = await res.json();
        if (res.ok) {
          addSys("Credential saved successfully!", "success");
          return true;
        }
        addSys(formatApiError(result, "Failed to save credential."), "error");
        return false;
      } else if (type === "review") {
        const [contractsData, acceptancesData] = await Promise.all([
          fetch("/api/v1/contracts/mine").then((r) => r.json()),
          fetch("/api/v1/acceptances/mine").then((r) => r.json()),
        ]);
        const contracts: ApiContract[] = Array.isArray(contractsData)
          ? contractsData
          : ((contractsData as { contracts?: ApiContract[] }).contracts ?? []);
        const acceptances: ApiAcceptance[] = Array.isArray(acceptancesData)
          ? acceptancesData
          : ((acceptancesData as { acceptances?: ApiAcceptance[] }).acceptances ?? []);
        const targetId = str(data.targetId);
        let receiverId: string | undefined;
        const payload: {
          rating?: WizardValue;
          comment?: WizardValue;
          privateFeedback?: WizardValue;
          contractId?: string;
          acceptanceId?: string;
          receiverId?: string;
        } = {
          rating: data.rating,
          comment: data.comment,
          privateFeedback: data.privateFeedback,
        };
        if (contracts.find((c) => c.id === targetId || c.id.startsWith(targetId))) {
          const contract = contracts.find((c) => c.id === targetId || c.id.startsWith(targetId));
          if (!contract) return false;
          const isPartyA = contract.partyAId === myProfile?.id;
          receiverId = isPartyA ? contract.partyBId : contract.partyAId;
          payload.contractId = contract.id;
        } else {
          const acceptance = acceptances.find(
            (a) => a.id === targetId || a.id.startsWith(targetId)
          );
          if (acceptance) {
            const needRes = await fetch("/api/v1/needs/" + (acceptance.need?.id || targetId));
            const needData = await needRes.json();
            const need = needData.need || needData;
            receiverId = acceptance.userId === myProfile?.id ? need.posterId : acceptance.userId;
            payload.acceptanceId = acceptance.id;
          }
        }
        if (!receiverId) {
          addSys("Could not find the deal to review.", "error");
          return false;
        }
        payload.receiverId = receiverId;
        const res = await fetch("/api/v1/reviews", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const result = await res.json();
        if (res.ok) {
          addSys("Review submitted! +10 XP", "success");
          void refreshGamification();
          return true;
        }
        addSys(formatApiError(result, "Failed to submit review."), "error");
        return false;
      } else if (type === "tutorial") {
        addSys("Tutorial complete! Welcome to the Relay.", "success");
        return true;
      }
      return true;
    } catch {
      addSys("Wizard submission failed — check your connection and try again.", "error");
      return false;
    }
  }

  // Pending choices only own the composer in the room they were raised in.
  const currentRoomKey = roomKeyOf(activeContext);
  const pendingChoicesHere =
    pendingChoices && (!pendingChoices.room || pendingChoices.room === currentRoomKey)
      ? pendingChoices
      : null;

  async function handleSubmit(e?: React.FormEvent, voiceText?: string) {
    e?.preventDefault();
    if (isLoading) return; // re-entry guard: never double-send
    const text = (voiceText ?? input).trim();
    // Allow empty input through to wizards (for optional skip — the wizard
    // lives at the trade desk) and pending choices
    const allowEmpty =
      (!!wizard && activeContext.type === "console" && activeContext.name === "Trade desk") ||
      !!pendingChoicesHere;
    if (!text && pendingAttachments.length === 0 && !allowEmpty) return;

    // Wizard mode — the wizard lives at the trade desk (it auto-moved you
    // there when it started). Input anywhere else goes to that room normally;
    // the flow waits at the desk.
    if (wizard && activeContext.type === "console" && activeContext.name === "Trade desk") {
      if (text === "/cancel" || text === "/quit" || text === "/abort") {
        addSys("Wizard cancelled.", "info");
        setWizard(null);
        setInput("");
        return;
      }
      // Allow safe commands to run without breaking the wizard
      if (text.startsWith("/")) {
        const safeCommands = new Set([
          "help",
          "h",
          "?",
          "hlep",
          "hepl",
          "hellp",
          "hlpe",
          "clear",
          "cls",
          "reset",
          "claer",
          "commands",
          "cmds",
          "cmdlist",
          "whatis",
          "explain",
          "man",
          "info",
          "tips",
          "hint",
          "idea",
          "theme",
          "colortheme",
          "voice",
          "speech",
          "mic",
          "settings",
          "status",
          "xp",
          "level",
          "whoami",
          "iam",
          "aboutme",
          "id",
          "myid",
          "userid",
          "ident",
          "history",
          "past",
          "exit",
          "leave",
          "needs",
          "who",
          "notifications",
          "stats",
        ]);
        const cmd = text.slice(1).split(/\s+/)[0].toLowerCase();
        if (safeCommands.has(cmd)) {
          // Tutorial steps expect the command itself as the answer — advance
          // the wizard first so it can check and progress; run the command for
          // real only when the answer was correct.
          if (wizard.type === "tutorial") {
            // Escape hatches always work, even mid-step — they bypass the
            // tutorial's answer check entirely.
            if (cmd === "exit" || cmd === "leave") {
              const ctx = buildHandlerContext();
              await dispatchCommand(cmd, text.slice(1).split(/\s+/).slice(1), ctx);
              setInput("");
              return;
            }
            const prevStep = wizard.step;
            const result = advanceWizard(wizard, text);
            setWizard(result.state);
            if (result.state.step !== prevStep || result.done) {
              const ctx = buildHandlerContext();
              await dispatchCommand(cmd, text.slice(1).split(/\s+/).slice(1), ctx);
            }
            setInput("");
            return;
          }
          const ctx = buildHandlerContext();
          await dispatchCommand(cmd, text.slice(1).split(/\s+/).slice(1), ctx);
          setInput("");
          return;
        }
      }
      // Attachment steps: capture pending uploads. State updates are async, so
      // thread the urls through a local — advancing the stale wizard state
      // would drop photos attached at this very step.
      const steps = getSteps(wizard.type, wizard.data);
      const currentStep = steps[wizard.step];
      let workingWizard = wizard;
      if (currentStep && (currentStep.field === "images" || currentStep.field === "offerImages")) {
        if (uploading) {
          addSys("⏳ Files still uploading. Please wait...", "info");
          return;
        }
        if (pendingAttachments.length > 0) {
          const urls = pendingAttachments.map((a) => a.url);
          workingWizard = {
            ...wizard,
            data: { ...wizard.data, [currentStep.field]: urls },
          };
          setPendingAttachments([]);
        }
      }
      // Echo user response to chat (so they can see their wizard history)
      if (text && !text.startsWith("/")) {
        addSys("> " + text, "command");
      }
      const result = advanceWizard(workingWizard, text);
      if (result.cancelled) {
        setWizard(null);
        addSys("Wizard cancelled.", "info");
      } else if (result.done) {
        const submitted = await submitWizard(workingWizard.type, result.state.data);
        if (submitted) {
          setWizard(null);
        } else {
          // Submission failed — keep the draft alive at the review step so a
          // 400/403/429/network error never wipes what the member typed.
          const reviewSteps = getSteps(workingWizard.type, result.state.data);
          const reviewIdx = reviewSteps.findIndex((s) => s.type === "review");
          const step = reviewIdx >= 0 ? reviewIdx : workingWizard.step;
          setWizard({
            ...workingWizard,
            step,
            data: result.state.data,
            prompt: getPrompt(workingWizard.type, step, result.state.data),
          });
        }
      } else {
        setWizard(result.state);
      }
      setInput("");
      return;
    }

    // Pending choices
    if (pendingChoicesHere) {
      const num = parseInt(text, 10);
      if (!isNaN(num) && num >= 1 && num <= pendingChoicesHere.options.length) {
        const choice = pendingChoicesHere.options[num - 1];
        if (pendingChoicesHere.type === "dm") {
          // dm/threads is GET-only — open the DM room and let the first
          // message create the thread server-side.
          setActiveContext({
            type: "dm",
            otherUserId: choice.id,
            otherUserName: choice.fullName || "User",
          });
          addSys("Started DM with " + (choice.fullName || "User") + ".", "success");
        }
      }
      setPendingChoices(null);
      setInput("");
      return;
    }

    // Command parsing
    if (text.startsWith("/")) {
      const startTime = performance.now();
      setCmdHistory((prev) => [...prev, text]);
      setHistoryIdx(-1);
      setInput("");
      setReplyingTo(null);
      setArgSuggestions([]);

      // Pipeline support
      const pipeline = parsePipeline(text);
      if (pipeline && pipeline.length >= 2) {
        addSys(`⏱ Running pipeline: ${pipeline.map((s) => "/" + s.cmd).join(" → ")}`, "command");
        for (const stage of pipeline) {
          const ctx = buildHandlerContext();
          const result = await dispatchCommand(stage.cmd, stage.args, ctx);
          if (!result.handled) {
            addSys(`Pipeline halted: /${stage.cmd} not found.`, "error");
            break;
          }
        }
        const elapsed = Math.round(performance.now() - startTime);
        setLastCommandTime(elapsed);
        return;
      }

      const cmdText = text.slice(1);
      const parts = cmdText.split(/\s+/);
      const cmd = parts[0].toLowerCase();
      const args = parts.slice(1);

      if (session) {
        const macro = resolveMacro(session, text);
        if (macro) {
          for (const macroCmd of macro) {
            if (!macroCmd.startsWith("/")) continue;
            const mp = macroCmd.slice(1).split(/\s+/);
            const mCmd = mp[0].toLowerCase();
            const mArgs = mp.slice(1);
            const ctx = buildHandlerContext();
            await dispatchCommand(mCmd, mArgs, ctx);
          }
          const elapsed = Math.round(performance.now() - startTime);
          setLastCommandTime(elapsed);
          return;
        }
      }

      let resolvedText = text;
      if (session) {
        resolvedText = resolveAlias(session, text);
      }

      if (resolvedText !== text) {
        const rp = resolvedText.slice(1).split(/\s+/);
        const resolvedCmd = rp[0].toLowerCase();
        const resolvedArgs = rp.slice(1);
        const ctx = buildHandlerContext();
        const result = await dispatchCommand(resolvedCmd, resolvedArgs, ctx);
        if (!result.handled) {
          addSys("Unknown command: /" + cmd + ". Type /help for available commands.", "error");
        }
        const elapsed = Math.round(performance.now() - startTime);
        setLastCommandTime(elapsed);
        return;
      }

      // Track destructive commands for undo
      const destructiveCommands = new Set(["clear", "cls", "reset", "claer"]);
      if (destructiveCommands.has(cmd)) {
        pushUndo({
          type: "clear_messages",
          description: "Cleared relay messages",
          payload: { sysMessages: [...sysMessages], messages: [...messages] },
        });
      }

      const ctx = buildHandlerContext();
      const result = await dispatchCommand(cmd, args, ctx);
      if (!result.handled) {
        const suggestions = findClosestCommands(cmd, 3);
        if (suggestions.length === 1 && suggestions[0].score >= 0.75) {
          addSys(
            `🤔 Did you mean /${suggestions[0].name}? (${suggestions[0].description})\n` +
              `   Run it now: /${suggestions[0].name}`,
            "info"
          );
        } else if (suggestions.length > 0) {
          const list = suggestions
            .map((s) => `  /${s.name.padEnd(14)} — ${s.description}`)
            .join("\n");
          addSys(
            `❓ Unknown command: /${cmd}\n\n` +
              `Did you mean one of these?\n${list}\n\n` +
              `Type /help for all commands, or /whatis <command> for details.`,
            "error"
          );
        } else {
          addSys(
            `❓ Unknown command: /${cmd}\n\n` +
              `Type /help to see available commands, /commands for a quick list, or /ask <question> for help.`,
            "error"
          );
        }
      }
      const elapsed = Math.round(performance.now() - startTime);
      setLastCommandTime(elapsed);
      return;
    }

    // Console natural language fallback
    if (activeContext?.type === "console") {
      // The welcome net is a demo — nothing transmits from here.
      if (activeContext.name === "Welcome net") {
        addSys(
          "📻 This is a demo net — watch the exchange play out. When you're ready, head to the base station and put out your own call.",
          "info"
        );
        return;
      }

      // The trade desk runs structured flows; plain chat belongs on the nets.
      if (activeContext.name === "Trade desk") {
        addSys(
          "🛠 Trade desk — pick a flow below (post a need, write a review, add a credential), or use the base station for plain-language calls.",
          "info"
        );
        return;
      }

      // "Put out a call": a plain-language broadcast ("I need a plumber in
      // Gosford, offering $80") is drafted into a need. Complete drafts jump
      // straight to the review step; incomplete ones continue conversationally
      // from the first missing field — no form interrogation up front.
      if (startCallOutDraft(text)) {
        setInput("");
        return;
      }

      const parsed = parseIntent(text);
      if (parsed.confidence >= 0.5 && parsed.intent !== "UNKNOWN") {
        addSys(
          `💡 That sounds like a question! Try: /ask ${text}\n` +
            `   Or use /commands to see what you can do here.`,
          "info"
        );
      } else {
        addSys(
          `📻 Base station — say what you need in plain words and I'll draft the call\n` +
            `   (e.g. "I need a plumber in Gosford, offering $80").\n` +
            `💡 Or /ask ${text} · /post for the full wizard · tune into a channel to talk on the net.`,
          "info"
        );
      }
      return;
    }
    if (!activeContext) {
      addSys("Tune into a channel or open a Direct first.", "error");
      return;
    }

    let content = text;
    if (replyingTo) {
      const preview = replyingTo.content.replace(/\n/g, " ");
      content =
        ">reply:" +
        replyingTo.id +
        ":" +
        (replyingTo.senderName || "User") +
        ":" +
        preview +
        "\n" +
        text;
    } else if (content.startsWith(">reply:")) {
      // The >reply: prefix encodes real quotes — neutralise typed ones so a
      // member can't spoof a quoted message.
      content = "\u200B" + content;
    }

    // Off the grid? Queue the transmission instead of failing — it flushes
    // automatically when the link returns. Attachments need a live upload,
    // so those are blocked with a clear message rather than silently dropped.
    if (!navigator.onLine) {
      if (pendingAttachments.length > 0) {
        addSys(
          "📡 You're off the grid — attachments need a connection. Send text now, attach when you're back.",
          "error"
        );
        return;
      }
      const targetId =
        activeContext.type === "channel" ? activeContext.id : activeContext.otherUserId;
      if (user && targetId) {
        const queue = enqueueTransmission(user.id, {
          kind: activeContext.type === "channel" ? "channel" : "dm",
          targetId,
          targetName:
            activeContext.type === "channel"
              ? (activeContext.name ?? "channel")
              : (activeContext.otherUserName ?? "member"),
          content,
        });
        setOutbox(queue);
        addSys(
          `📡 Off the grid — transmission queued (${queue.length} waiting). It sends when you're back online.`,
          "info"
        );
        setInput("");
        setReplyingTo(null);
      }
      return;
    }

    setIsLoading(true);
    // Capture context at send time — if the user switches channel/DM while the
    // request is in flight, don't append the response into the new context.
    const sendContext = activeContext;
    try {
      if (sendContext.type === "channel") {
        const res = await fetch("/api/v1/terminal/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            channelId: sendContext.id,
            content,
            attachments: pendingAttachments,
          }),
        });
        const data = await res.json();
        if (res.ok && data.message) {
          if (activeContext.type === "channel" && activeContext.id === sendContext.id) {
            setMessages((prev) => {
              if (prev.find((m) => m.id === data.message.id)) return prev;
              return [...prev, data.message];
            });
          }
          setInput("");
          setPendingAttachments([]);
          setReplyingTo(null);
          // A broadcast that reads like a call-out gets a private offer to
          // draft it as a need — visible only to the sender, never auto-posted.
          if (sendContext.id && parseCallOut(text, CENTRAL_COAST_SUBURBS)) {
            setCallOutOffer({ text, channelId: sendContext.id });
          }
        } else {
          addSys(data.error || "Failed to send message", "error");
        }
      } else {
        const res = await fetch("/api/v1/terminal/dm/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: sendContext.otherUserId,
            content,
            attachments: pendingAttachments,
          }),
        });
        const data = await res.json();
        if (res.ok && data.message) {
          if (
            activeContext.type === "dm" &&
            activeContext.otherUserId === sendContext.otherUserId
          ) {
            setMessages((prev) => {
              if (prev.find((m) => m.id === data.message.id)) return prev;
              return [...prev, data.message];
            });
          }
          setInput("");
          setPendingAttachments([]);
          setReplyingTo(null);
          if (
            data.threadId &&
            activeContext.type === "dm" &&
            data.threadId !== activeContext.threadId
          ) {
            setActiveContext({ ...activeContext, threadId: data.threadId });
          }
        } else {
          addSys(data.error || "Failed to send message", "error");
        }
      }
    } catch {
      addSys("Failed to send message", "error");
    } finally {
      setIsLoading(false);
    }
  }

  // Keep voice callbacks in sync with latest state
  useEffect(() => {
    handleSubmitRef.current = handleSubmit;
    activeContextRef.current = activeContext;
    myProfileRef.current = myProfile;
    sessionRef.current = session;
  });

  function buildHandlerContext() {
    return {
      args: [] as string[],
      router,
      myProfile,
      user: user || { id: "" },
      isAdmin,
      channels,
      setActiveContext,
      activeContext,
      session: session || loadSession(user?.id || ""),
      setSession,
      refreshGamification,
      setMessages,
      setSysMessages,
      addSys,
      onlineUsers,
      dmThreads,
      setWizard,
      // Stamp the room at creation — the choice list only intercepts input in
      // the room it was raised in (the state setter itself is unscoped).
      setPendingChoices: (
        choice: {
          type: "dm" | "profile";
          options: { id: string; fullName: string | null; locationName: string | null }[];
        } | null
      ) => {
        if (choice && choice.type === "dm") {
          setPendingChoices({
            type: "dm",
            options: choice.options,
            room: roomKeyOf(activeContext),
          });
        } else {
          setPendingChoices(null);
        }
      },
      cmdHistory,
    };
  }

  /**
   * Draft a need from a plain-language broadcast. Returns true when the text
   * parsed as a call-out (wizard started), false when it didn't.
   */
  function startCallOutDraft(text: string): boolean {
    const draft = parseCallOut(text, CENTRAL_COAST_SUBURBS);
    if (!draft) return false;
    const { wizard: callWizard, complete } = createCallOutWizard(draft);
    setWizard(callWizard);
    addSys(
      complete
        ? "📻 Call drafted from your broadcast — check it over, /yes to put it out."
        : "📻 Call drafted — just a couple of details to fill in.",
      "success"
    );
    addSys(callWizard.prompt, "info");
    return true;
  }

  /**
   * Play a welcome-net script (main demo or a deep dive), staggered like live
   * traffic. Re-triggerable any time — `from` resumes an interrupted play.
   * The demo renders only inside the Welcome net room; it never touches the
   * room-scoped system stream.
   */
  function playWelcome(script: WelcomeScript, from = 0) {
    welcomeTimersRef.current.forEach(clearTimeout);
    welcomeTimersRef.current = [];
    setWelcomeScript(script);
    setWelcomeLineCount(from);
    setWelcomePlaying(true);
    script.lines.slice(from).forEach((_, offset) => {
      const i = from + offset;
      const timer = setTimeout(
        () => {
          setWelcomeLineCount(i + 1);
          if (i === script.lines.length - 1) {
            setWelcomePlaying(false);
            if (script.id === "main") {
              setSession((s) => (s ? { ...s, welcomeSeen: true } : s));
            }
          }
        },
        600 + offset * WELCOME_LINE_DELAY_MS
      );
      welcomeTimersRef.current.push(timer);
    });
  }

  function stopWelcome() {
    welcomeTimersRef.current.forEach(clearTimeout);
    welcomeTimersRef.current = [];
    setWelcomePlaying(false);
  }

  /** Menu actions from the welcome room: resume, restart, deep dives, back to main. */
  function handleWelcomeControl(action: "resume" | "restart" | "deep" | "main", id?: string) {
    if (action === "resume") playWelcome(welcomeScript, welcomeLineCount);
    else if (action === "restart") playWelcome(welcomeScript);
    else if (action === "main") playWelcome(MAIN_WELCOME_SCRIPT);
    else if (action === "deep") {
      const dive = WELCOME_DEEP_DIVES.find((d) => d.id === id);
      if (dive) playWelcome(dive);
    }
  }

  function getArgSuggestions(
    cmd: string,
    argIndex: number,
    prefix: string
  ): { label: string; value: string }[] {
    const lowerPrefix = prefix.toLowerCase();
    if (
      cmd === "dm" ||
      cmd === "msg" ||
      cmd === "message" ||
      cmd === "profile" ||
      cmd === "friend" ||
      cmd === "block"
    ) {
      const users = new Map<string, string>();
      onlineUsers.forEach((u) => {
        if ((u.fullName || u.id).toLowerCase().includes(lowerPrefix)) {
          users.set(u.id, u.fullName || u.id);
        }
      });
      dmThreads.forEach((t) => {
        if ((t.otherUser.fullName || t.otherUser.id).toLowerCase().includes(lowerPrefix)) {
          users.set(t.otherUser.id, t.otherUser.fullName || t.otherUser.id);
        }
      });
      return Array.from(users.entries()).map(([, name]) => ({ label: name, value: name }));
    }
    if (cmd === "chat" || cmd === "channel") {
      return channels
        .filter((c) => c.name.toLowerCase().includes(lowerPrefix))
        .map((c) => ({ label: `#${c.name}`, value: c.name }));
    }
    return [];
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    // Reverse-i-search mode
    if (reverseSearchMode) {
      if (e.key === "Escape") {
        e.preventDefault();
        setReverseSearchMode(false);
        setReverseSearchQuery("");
        setReverseSearchMatch(null);
        setInput("");
        return;
      }
      if (e.key === "Enter" && reverseSearchMatch) {
        e.preventDefault();
        setReverseSearchMode(false);
        setReverseSearchQuery("");
        setInput(reverseSearchMatch.command);
        setReverseSearchMatch(null);
        return;
      }
      if (e.key === "Backspace") {
        e.preventDefault();
        const newQuery = reverseSearchQuery.slice(0, -1);
        setReverseSearchQuery(newQuery);
        if (newQuery) {
          const result = reverseISearch(cmdHistory, newQuery, cmdHistory.length - 1);
          setReverseSearchMatch(result.match);
          setReverseSearchIndex(result.newIndex);
        } else {
          setReverseSearchMatch(null);
        }
        return;
      }
      if (e.key === "r" && e.ctrlKey) {
        e.preventDefault();
        if (reverseSearchQuery) {
          const result = reverseISearch(cmdHistory, reverseSearchQuery, reverseSearchIndex);
          setReverseSearchMatch(result.match);
          setReverseSearchIndex(result.newIndex);
        }
        return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        const newQuery = reverseSearchQuery + e.key;
        setReverseSearchQuery(newQuery);
        const result = reverseISearch(cmdHistory, newQuery, cmdHistory.length - 1);
        setReverseSearchMatch(result.match);
        setReverseSearchIndex(result.newIndex);
        return;
      }
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (cmdHistory.length === 0) return;
      const newIdx = historyIdx === -1 ? cmdHistory.length - 1 : Math.max(0, historyIdx - 1);
      setHistoryIdx(newIdx);
      setInput(cmdHistory[newIdx]);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (historyIdx === -1) return;
      const newIdx = historyIdx + 1;
      if (newIdx >= cmdHistory.length) {
        setHistoryIdx(-1);
        setInput("");
      } else {
        setHistoryIdx(newIdx);
        setInput(cmdHistory[newIdx]);
      }
    } else if (e.key === "Tab") {
      e.preventDefault();
      if (!input.startsWith("/")) return;
      const prefix = input.slice(1).toLowerCase();
      const parts = input.slice(1).split(/\s+/);
      const cmd = parts[0].toLowerCase();
      const args = parts.slice(1);
      const lastArg = args[args.length - 1] || "";

      // Argument-level autocomplete
      if (parts.length > 1 && lastArg.length >= 1) {
        const suggestions = getArgSuggestions(cmd, args.length - 1, lastArg);
        if (suggestions.length > 0) {
          setArgSuggestions(suggestions);
          if (suggestions.length === 1) {
            const newInput =
              "/" + cmd + " " + args.slice(0, -1).concat(suggestions[0].value).join(" ") + " ";
            setInput(newInput);
            setArgSuggestions([]);
          }
          return;
        }
      }

      const matches = COMMANDS.filter(
        (c) => c.name.startsWith(prefix) || c.aliases.some((a) => a.startsWith(prefix))
      );
      if (matches.length === 1) {
        setTabSuggestions([]);
        setInput("/" + matches[0].name + " ");
      } else if (matches.length > 1) {
        const newIdx = (tabIndex + 1) % matches.length;
        setTabIndex(newIdx);
        setTabSuggestions(matches.map((c) => ({ name: c.name, description: c.description })));
        setInput("/" + matches[newIdx].name + " ");
      }
    } else if (e.key === "r" && e.ctrlKey) {
      e.preventDefault();
      if (cmdHistory.length > 0) {
        setReverseSearchMode(true);
        setReverseSearchQuery("");
        setReverseSearchMatch(null);
        setReverseSearchIndex(cmdHistory.length - 1);
      }
    } else if (e.key === "Escape") {
      setTabSuggestions([]);
      setTabIndex(0);
      setArgSuggestions([]);
      setSidebarOpen(false);
      setShowEmojiPicker(null);
      setShowInputEmojiPicker(false);
      setLightboxImage(null);
      setShowMeshInfo(false);
      setReplyingTo(null);
    }
  }

  // ─── Render ────────────────────────────────────────────────
  // The wizard only owns the composer at the trade desk. Everywhere else —
  // channels, DMs, base station, welcome net — it waits at the desk.
  const wizardHere =
    !!wizard && activeContext?.type === "console" && activeContext.name === "Trade desk";
  return (
    // Height accounts for the fixed navbar (5rem, via main's pt-20) and the
    // launch banner (~2.5rem) so the composer stays above the fold.
    <div
      className="flex h-[calc(100dvh-7.5rem)] font-mono"
      style={{ ...themeVars, background: "var(--term-bg)", color: "var(--term-text)" }}
    >
      {/* Mobile sidebar backdrop — tap outside the drawer to close it */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 md:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden
        />
      )}
      <TerminalSidebar
        sidebarOpen={sidebarOpen}
        onCloseSidebar={() => setSidebarOpen(false)}
        channels={channels}
        dmThreads={dmThreads}
        onlineUsers={onlineUsers}
        activeContext={activeContext}
        channelUnread={channelUnread}
        onSelectChannel={(ch) => {
          setActiveContext({ type: "channel", id: ch.id, name: ch.name });
          setSidebarOpen(false);
        }}
        onSelectDm={(thread) => {
          setActiveContext({
            type: "dm",
            threadId: thread.id,
            otherUserId: thread.otherUser.id,
            otherUserName: thread.otherUser.fullName || "User",
          });
          setSidebarOpen(false);
        }}
        onSelectConsole={() => {
          setActiveContext({ type: "console", name: "Base station" });
          setSidebarOpen(false);
        }}
        onSelectDesk={() => {
          setActiveContext({ type: "console", name: "Trade desk" });
          setSidebarOpen(false);
        }}
        onSelectWelcome={() => {
          setActiveContext({ type: "console", name: "Welcome net" });
          setSidebarOpen(false);
          // First visit to the room starts the demo; afterwards the room's
          // menu offers resume / replay / deep dives.
          if (welcomeLineCount === 0 && !welcomePlaying) {
            playWelcome(MAIN_WELCOME_SCRIPT);
          }
        }}
      />
      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col" style={{ background: "var(--term-bg)" }}>
        {/* Header */}
        <div
          className="flex shrink-0 items-center justify-between px-3 py-2 text-[12px] md:px-4 md:py-1.5"
          style={{ borderBottom: "1px solid var(--term-border)" }}
        >
          <div className="flex min-w-0 items-center gap-2 md:gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="flex min-h-[40px] items-center gap-1.5 rounded border px-2.5 text-[12px] font-medium md:hidden"
              style={{ borderColor: "var(--term-border)", color: "var(--term-accent)" }}
              title="Stations, channels and direct messages"
            >
              <Menu className="h-4 w-4" />
              Rooms
            </button>
            <span className="hidden md:inline" style={{ color: "var(--term-muted)" }}>
              antidosis relay v2.0.0
            </span>
            <button
              type="button"
              onClick={() => setShowMeshInfo(true)}
              className="flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] transition-opacity hover:opacity-80"
              style={{ borderColor: "var(--term-border)", color: "var(--term-accent)" }}
              title="Where the Relay is heading — MeshCore today, Reticulum tomorrow"
            >
              <Info className="h-3 w-3" />
              the road to Reticulum
            </button>
            <span style={{ color: "var(--term-border)" }}>|</span>
            {activeContext?.type === "channel" ? (
              <span style={{ color: "var(--term-accent)" }}>#{activeContext.name}</span>
            ) : activeContext?.type === "dm" ? (
              <span style={{ color: "var(--term-accent)" }}>@{activeContext.otherUserName}</span>
            ) : activeContext?.type === "console" ? (
              <span style={{ color: "var(--term-success)" }}>
                {activeContext.name ?? "Base station"}
              </span>
            ) : (
              <span style={{ color: "var(--term-muted)" }}>--</span>
            )}
          </div>
          <div className="flex items-center gap-2" style={{ color: "var(--term-muted)" }}>
            <div className="h-[6px] w-[6px]" style={{ background: "var(--term-success)" }} />
            <span>{onlineUsers.length} online</span>
          </div>
        </div>

        {/* Masthead — the persistent ASCII identity of the net */}
        <TerminalMasthead activeContext={activeContext} />

        {/* Public channel warning */}
        {activeContext?.type === "channel" && !dismissedPublicWarning && (
          <div
            className="flex items-center justify-between px-4 py-1 text-[11px]"
            style={{ background: "var(--term-border)", color: "var(--term-text)" }}
          >
            <span>Public channel — all messages here are visible to other users.</span>
            <button
              onClick={() => setDismissedPublicWarning(true)}
              className="text-[11px] underline"
              style={{ color: "var(--term-muted)" }}
            >
              Dismiss
            </button>
          </div>
        )}

        <TerminalMessageList
          messages={messages}
          sysMessages={sysMessages}
          isLoading={isLoading}
          activeContext={activeContext}
          channels={channels}
          myProfileId={myProfile?.id}
          isAdmin={isAdmin}
          wizard={wizard}
          pendingChoices={pendingChoicesHere}
          welcomeLines={welcomeScript.lines.slice(0, welcomeLineCount)}
          welcomePlaying={welcomePlaying}
          welcomeCanResume={
            !welcomePlaying && welcomeLineCount > 0 && welcomeLineCount < welcomeScript.lines.length
          }
          welcomeDone={!welcomePlaying && welcomeLineCount >= welcomeScript.lines.length}
          welcomeIsMain={welcomeScript.id === "main"}
          welcomeDeepDives={WELCOME_DEEP_DIVES.map((d) => ({ id: d.id, title: d.title }))}
          onWelcomeControl={handleWelcomeControl}
          typingUsers={typingUsers}
          showScrollButton={showScrollButton}
          showEmojiPicker={showEmojiPicker}
          onScroll={onScroll}
          onScrollToBottom={() => {
            if (scrollRef.current) {
              scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
              isNearBottomRef.current = true;
              setShowScrollButton(false);
            }
          }}
          onDeleteMessage={deleteMessage}
          onToggleReaction={toggleReaction}
          onShowEmojiPicker={setShowEmojiPicker}
          onReplyTo={setReplyingTo}
          onLightbox={setLightboxImage}
          scrollRef={scrollRef}
        />
        {/* Input */}
        <div
          className="shrink-0 px-3 py-2 md:px-4 md:py-1.5"
          style={{
            borderTop: "1px solid var(--term-border)",
            paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))",
          }}
        >
          {replyingTo && (
            <div
              className="mb-2 flex items-center gap-2 border-l-2 pl-2 text-[11px]"
              style={{ borderColor: "var(--term-accent)", color: "var(--term-muted)" }}
            >
              <Reply className="h-3 w-3" />
              Replying to {replyingTo.senderName || "User"}
              <button
                onClick={() => setReplyingTo(null)}
                className="ml-auto"
                style={{ color: "var(--term-muted)" }}
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}
          {pendingAttachments.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {pendingAttachments.map((att, i) => (
                <div
                  key={i}
                  className="flex items-center gap-1 px-2 py-0.5 text-[11px]"
                  style={{ background: "var(--term-border)" }}
                >
                  <Paperclip className="h-3 w-3" style={{ color: "var(--term-accent)" }} />
                  {att.name}
                  <button
                    onClick={() =>
                      setPendingAttachments((prev) => prev.filter((_, idx) => idx !== i))
                    }
                    style={{ color: "var(--term-muted)" }}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
          {isRecording ? (
            <div className="flex items-center gap-2">
              <span
                className="inline-block h-2 w-2 animate-pulse rounded-full"
                style={{ background: "var(--term-error)" }}
              />
              <span className="text-[13px]" style={{ color: "var(--term-text)" }}>
                Recording {Math.floor(recordingDuration / 60)}:
                {String(recordingDuration % 60).padStart(2, "0")}
              </span>
              <span className="text-[11px]" style={{ color: "var(--term-muted)" }}>
                (release to send)
              </span>
              <button
                type="button"
                onClick={cancelRecording}
                className="ml-auto text-[11px]"
                style={{ color: "var(--term-muted)" }}
              >
                Cancel
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={handleFileSelect}
                accept="image/*,audio/*"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="flex h-10 w-10 items-center justify-center disabled:opacity-50 md:h-auto md:w-auto"
                style={{ color: "var(--term-muted)" }}
              >
                {uploading ? (
                  <Loader2 className="h-5 w-5 animate-spin md:h-4 md:w-4" />
                ) : (
                  <Paperclip className="h-5 w-5 md:h-4 md:w-4" />
                )}
              </button>
              <span className="hidden md:inline" style={{ color: "var(--term-accent)" }}>
                »
              </span>
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  setTabSuggestions([]);
                  setTabIndex(0);
                  if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
                  typingTimeoutRef.current = setTimeout(() => sendTyping(), 300);
                }}
                onKeyDown={onKeyDown}
                placeholder={
                  isListening
                    ? "Listening... speak now"
                    : wizardHere
                      ? "Type your response..."
                      : pendingChoicesHere
                        ? "Enter a number..."
                        : activeContext?.type === "console"
                          ? activeContext.name === "Trade desk"
                            ? "Pick a flow below, or type /commands..."
                            : activeContext.name === "Welcome net"
                              ? "Demo net — watch the exchange play out..."
                              : "Say what you need, or type a /command..."
                          : activeContext
                            ? activeContext.type === "channel"
                              ? "Broadcast to " + activeContext.name + "..."
                              : "Message @" + activeContext.otherUserName + "..."
                            : "Tune into a channel first..."
                }
                disabled={uploading}
                className="min-h-[44px] flex-1 bg-transparent py-2 text-[16px] outline-none md:min-h-0 md:py-1 md:text-[13px]"
                style={{ color: "var(--term-text)" }}
              />
              <button
                type="button"
                disabled={wizardHere || !!pendingChoicesHere || uploading}
                className={
                  (isListening ? "animate-pulse " : "") +
                  "disabled:opacity-30 select-none flex h-10 w-10 items-center justify-center md:h-auto md:w-auto"
                }
                style={{ color: isListening ? "var(--term-error)" : "var(--term-muted)" }}
                title={
                  isListening ? "Stop listening" : "Hold for voice message, tap for speech-to-text"
                }
                onMouseDown={() => {
                  isHoldingRef.current = true;
                  holdTimerRef.current = setTimeout(() => {
                    if (isHoldingRef.current) {
                      startRecording();
                    }
                  }, 400);
                }}
                onMouseUp={() => {
                  isHoldingRef.current = false;
                  if (holdTimerRef.current) {
                    clearTimeout(holdTimerRef.current);
                    holdTimerRef.current = null;
                  }
                  if (isRecordingRef.current) {
                    stopRecording();
                  }
                }}
                onMouseLeave={() => {
                  isHoldingRef.current = false;
                  if (holdTimerRef.current) {
                    clearTimeout(holdTimerRef.current);
                    holdTimerRef.current = null;
                  }
                  if (isRecordingRef.current) {
                    cancelRecording();
                  }
                }}
                onTouchStart={(e) => {
                  e.preventDefault();
                  isHoldingRef.current = true;
                  holdTimerRef.current = setTimeout(() => {
                    if (isHoldingRef.current) {
                      startRecording();
                    }
                  }, 400);
                }}
                onTouchEnd={(e) => {
                  e.preventDefault();
                  isHoldingRef.current = false;
                  if (holdTimerRef.current) {
                    clearTimeout(holdTimerRef.current);
                    holdTimerRef.current = null;
                  }
                  if (isRecordingRef.current) {
                    stopRecording();
                  }
                }}
                onClick={() => {
                  if (!isRecordingRef.current && !isListening) {
                    toggleVoice();
                  } else if (isListening) {
                    toggleVoice();
                  }
                }}
              >
                {isListening ? (
                  <Mic className="h-5 w-5 md:h-4 md:w-4" />
                ) : (
                  <MicOff className="h-5 w-5 md:h-4 md:w-4" />
                )}
              </button>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowInputEmojiPicker((v) => !v)}
                  className="flex h-10 w-10 items-center justify-center md:h-auto md:w-auto"
                  style={{ color: "var(--term-muted)" }}
                >
                  <Smile className="h-5 w-5 md:h-4 md:w-4" />
                </button>
                {showInputEmojiPicker && (
                  <div
                    className="absolute bottom-8 right-0 flex flex-wrap gap-1 p-1.5 w-[200px]"
                    style={{
                      background: "var(--term-border)",
                      border: "1px solid var(--term-border)",
                    }}
                  >
                    {COMMON_EMOJIS.map((emoji) => (
                      <button
                        key={emoji}
                        onClick={() => {
                          setInput((prev) => prev + emoji);
                          setShowInputEmojiPicker(false);
                          inputRef.current?.focus();
                        }}
                        className="p-0.5 text-sm hover:opacity-80"
                      >
                        {emoji}
                      </button>
                    ))}
                    <button
                      onClick={() => setShowInputEmojiPicker(false)}
                      className="ml-1 text-[11px]"
                      style={{ color: "var(--term-muted)" }}
                    >
                      close
                    </button>
                  </div>
                )}
              </div>
              <button
                type="submit"
                disabled={
                  (!input.trim() &&
                    pendingAttachments.length === 0 &&
                    !wizardHere &&
                    !pendingChoicesHere) ||
                  uploading
                }
                style={{ color: "var(--term-accent)" }}
                className="flex h-10 w-10 items-center justify-center disabled:opacity-30 md:h-auto md:w-auto"
              >
                <Send className="h-5 w-5 md:h-4 md:w-4" />
              </button>
            </form>
          )}
          <p className="mt-1 text-[11px]" style={{ color: "var(--term-muted)" }}>
            {activeContext?.type === "channel"
              ? "in #" + activeContext.name + " - /help for commands, hold mic for voice"
              : activeContext?.type === "dm"
                ? "in DM with " +
                  activeContext.otherUserName +
                  " - /help for commands, hold mic for voice"
                : activeContext?.type === "console"
                  ? "Base station — say what you need, or type /commands"
                  : ""}
          </p>
          {/* Reverse-i-search overlay */}
          {reverseSearchMode && (
            <div
              className="mb-1 flex items-center gap-2 text-[12px]"
              style={{ color: "var(--term-accent)" }}
            >
              <span className="font-bold">(reverse-i-search)`{reverseSearchQuery}`:</span>
              {reverseSearchMatch ? (
                <span>
                  {reverseSearchMatch.command.slice(0, reverseSearchMatch.highlightIndex)}
                  <span className="font-bold underline" style={{ color: "var(--term-text)" }}>
                    {reverseSearchMatch.command.slice(
                      reverseSearchMatch.highlightIndex,
                      reverseSearchMatch.highlightIndex + reverseSearchMatch.matchLength
                    )}
                  </span>
                  {reverseSearchMatch.command.slice(
                    reverseSearchMatch.highlightIndex + reverseSearchMatch.matchLength
                  )}
                </span>
              ) : (
                <span style={{ color: "var(--term-muted)" }}>no matches</span>
              )}
              <span className="ml-auto text-[10px]" style={{ color: "var(--term-muted)" }}>
                Ctrl+R: next · Enter: accept · Esc: cancel
              </span>
            </div>
          )}

          {/* Argument autocomplete dropdown */}
          {argSuggestions.length > 1 && !reverseSearchMode && (
            <div className="mb-1 flex flex-wrap gap-1">
              {argSuggestions.slice(0, 6).map((s) => (
                <button
                  key={s.value}
                  onClick={() => {
                    const parts = input.slice(1).split(/\s+/);
                    const cmd = parts[0];
                    const args = parts.slice(1);
                    const newInput =
                      "/" + cmd + " " + args.slice(0, -1).concat(s.value).join(" ") + " ";
                    setInput(newInput);
                    setArgSuggestions([]);
                    inputRef.current?.focus();
                  }}
                  className="px-1.5 py-0.5 text-[11px]"
                  style={{ background: "var(--term-border)", color: "var(--term-accent)" }}
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}

          {/* Command timing indicator */}
          {lastCommandTime !== null && (
            <div className="mb-1 text-[10px]" style={{ color: "var(--term-muted)" }}>
              Last command: {lastCommandTime}ms
            </div>
          )}

          {/* Off-grid banner — connectivity lost, transmissions queue on-device */}
          {!isOnline && (
            <div
              className="mb-1 rounded border px-2 py-1.5 text-[11px]"
              style={{ borderColor: "var(--term-error)", color: "var(--term-text)" }}
            >
              <span>
                📡 Off the grid
                {outbox.length > 0 &&
                  ` — ${outbox.length} transmission${outbox.length > 1 ? "s" : ""} queued on this device`}
                . Queued messages send automatically when you&apos;re back online.
              </span>
              {meshNodeName && (
                <span className="mt-0.5 block" style={{ color: "var(--term-muted)" }}>
                  Node identity: {meshNodeName}
                </span>
              )}
              {outbox.length > 0 && (
                <span className="mt-1 block" style={{ color: "var(--term-muted)" }}>
                  {outbox
                    .slice(-3)
                    .map(
                      (q) =>
                        `→ ${q.targetName}: ${q.content.slice(0, 40)}${q.content.length > 40 ? "…" : ""}`
                    )
                    .join("  ·  ")}
                </span>
              )}
            </div>
          )}

          {/* Call-out offer — private to the sender of the broadcast */}
          {callOutOffer &&
            activeContext?.type === "channel" &&
            activeContext.id === callOutOffer.channelId &&
            !wizardHere && (
              <div
                className="mb-1 flex items-center justify-between gap-2 rounded border px-2 py-1.5 text-[11px]"
                style={{ borderColor: "var(--term-accent)", color: "var(--term-text)" }}
              >
                <span>📻 That sounded like a call-out — draft it as a need?</span>
                <span className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    className="underline"
                    style={{ color: "var(--term-accent)" }}
                    onClick={() => {
                      startCallOutDraft(callOutOffer.text);
                      setCallOutOffer(null);
                    }}
                  >
                    Draft it
                  </button>
                  <button
                    type="button"
                    style={{ color: "var(--term-muted)" }}
                    onClick={() => setCallOutOffer(null)}
                  >
                    Dismiss
                  </button>
                </span>
              </div>
            )}

          {/* Net controls — one-tap actions for members who don't know the commands yet */}
          {!input && !wizardHere && !pendingChoicesHere && (
            <div className="mb-1 flex flex-wrap gap-1.5">
              {(activeContext?.type === "console" && activeContext.name === "Trade desk"
                ? [
                    { icon: Plus, label: "Post a need", cmd: "post" },
                    { icon: Star, label: "Write a review", cmd: "review" },
                    { icon: Award, label: "Add a credential", cmd: "credential-add" },
                  ]
                : [
                    { icon: Radio, label: "Browse needs", cmd: "needs" },
                    { icon: Plus, label: "Post a need", cmd: "post" },
                    { icon: Bell, label: "Notifications", cmd: "notifications" },
                    { icon: Users, label: "Who's online", cmd: "who" },
                    { icon: CircleHelp, label: "Help", cmd: "help" },
                  ]
              ).map((action) => (
                <button
                  key={action.cmd}
                  type="button"
                  onClick={async () => {
                    const ctx = buildHandlerContext();
                    await dispatchCommand(action.cmd, [], ctx);
                  }}
                  className="flex items-center gap-1.5 rounded border px-2 py-1 text-[11px] transition-opacity hover:opacity-80"
                  style={{
                    borderColor: "var(--term-border)",
                    color: "var(--term-accent)",
                    background: "var(--term-border)",
                  }}
                >
                  <action.icon className="h-3 w-3" />
                  {action.label}
                </button>
              ))}
            </div>
          )}

          {input.startsWith("/") && input.length > 1 && !wizardHere && !pendingChoicesHere && (
            <div className="mt-1 flex flex-wrap gap-1">
              {(tabSuggestions.length > 0
                ? tabSuggestions.map((s) => ({ name: s.name, description: s.description }))
                : COMMANDS.filter(
                    (c) =>
                      c.name.startsWith(input.slice(1)) ||
                      c.aliases?.some((a) => a.startsWith(input.slice(1)))
                  )
                    .slice(0, 5)
                    .map((c) => ({ name: c.name, description: c.description }))
              ).map((c, i) => (
                <button
                  key={c.name}
                  onClick={async () => {
                    setInput("");
                    setTabSuggestions([]);
                    setTabIndex(0);
                    const ctx = buildHandlerContext();
                    await dispatchCommand(c.name, [], ctx);
                  }}
                  className="px-1.5 py-0.5 text-[11px]"
                  style={{
                    background:
                      i === tabIndex && tabSuggestions.length > 0
                        ? "var(--term-accent)"
                        : "var(--term-border)",
                    color:
                      i === tabIndex && tabSuggestions.length > 0
                        ? "var(--term-bg)"
                        : "var(--term-accent)",
                  }}
                  title={c.description}
                >
                  /{c.name}
                  <span className="ml-1 opacity-60">
                    {c.description.length > 36 ? c.description.slice(0, 36) + "…" : c.description}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* The road to Reticulum — where the Relay is today and where it's going */}
      {showMeshInfo && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4"
          style={{ background: "rgba(10, 8, 6, 0.9)" }}
          onClick={() => setShowMeshInfo(false)}
        >
          <div
            className="w-full max-w-md rounded-lg border p-5 text-[13px] leading-relaxed"
            style={{
              borderColor: "var(--term-border)",
              background: "var(--term-bg)",
              color: "var(--term-text)",
            }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="The road to Reticulum"
          >
            <div className="mb-3 flex items-center justify-between">
              <p className="font-semibold" style={{ color: "var(--term-accent)" }}>
                📡 The road to Reticulum
              </p>
              <button
                type="button"
                onClick={() => setShowMeshInfo(false)}
                style={{ color: "var(--term-muted)" }}
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <p className="font-semibold" style={{ color: "var(--term-success)" }}>
                  Today — the Relay online
                </p>
                <p style={{ color: "var(--term-muted)" }}>
                  Channels, DMs and call-outs travel over the internet through Antidosis servers.
                  This is the training ground: the same habits you&apos;ll use on a real radio.
                </p>
              </div>
              <div>
                <p className="font-semibold" style={{ color: "var(--term-success)" }}>
                  The pilot — MeshCore radio
                </p>
                <p style={{ color: "var(--term-muted)" }}>
                  Antidosis nodes (from the mesh store) join the net over LoRa radio. Same handle,
                  same people — and it keeps working when the internet doesn&apos;t.
                </p>
              </div>
              <div>
                <p className="font-semibold" style={{ color: "var(--term-success)" }}>
                  The end goal — Reticulum
                </p>
                <p style={{ color: "var(--term-muted)" }}>
                  An identity-native network: your account becomes your radio identity — one
                  cryptographic key that proves it&apos;s you on any mesh. Reputation and
                  verification travel with you, messages queue and deliver when a link returns, and
                  private conversations stay private without shared channel keys.
                </p>
              </div>
              <div
                className="rounded border px-3 py-2"
                style={{ borderColor: "var(--term-border)" }}
              >
                <p style={{ color: "var(--term-text)" }}>
                  <span className="font-semibold" style={{ color: "var(--term-accent)" }}>
                    What changes for you:
                  </span>{" "}
                  nothing to relearn. Same base station, same nets, same call-outs — the transport
                  underneath upgrades. Your handle, reputation and history carry across.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4"
          style={{ background: "rgba(10, 8, 6, 0.95)" }}
          onClick={() => setLightboxImage(null)}
        >
          <button
            onClick={() => setLightboxImage(null)}
            className="absolute right-4 top-4"
            style={{ color: "var(--term-muted)" }}
          >
            <X className="h-6 w-6" />
          </button>
          {}
          <img
            src={lightboxImage}
            alt="Preview"
            className="max-h-[90vh] max-w-[90vw] object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
