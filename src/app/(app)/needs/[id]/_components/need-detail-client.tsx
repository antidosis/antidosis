"use client";

import { useEffect, useState, useRef, useCallback } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { Pencil, Trash2, Loader2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { deriveNeedOffers } from "@/lib/need-offers";
import { createClient } from "@/lib/supabase/client";

import { ConfirmDialog } from "./confirm-dialog";
import { InterestSection } from "./interest-section";
import { InterestedList } from "./interested-list";
import { MessageThread } from "./message-thread";
import { NeedContent } from "./need-content";
import { PosterProfileCard } from "./poster-profile-card";
import { UrgentContactCard } from "./urgent-contact-card";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export type Poster = {
  id: string;
  fullName: string | null;
  avatarUrl: string | null;
  bio: string | null;
  ratingAvg: number;
  ratingCount: number;
  locationName: string | null;
  isVerified: boolean;
  jobsCompleted: number;
  skills: { id: string; name: string; isVerified: boolean }[];
  socialLinks: { id: string; platform: string; url: string }[];
};

export type NeedDetail = {
  id: string;
  title: string;
  description: string;
  needCategory: string | null;
  offerType: string;
  offerDescription: string;
  offerValue: number | null;
  /** Offers v2 typed offer lines (JSON); null on legacy rows. */
  offers?: unknown;
  /** Offers v2: "pick_one" (default) | "combine" — can a fulfiller take several lines? */
  offerSelection?: string | null;
  isLocal: boolean;
  locationName: string | null;
  destinationName: string | null;
  urgency: number;
  allowUrgentContact: boolean;
  status: string;
  requiresContract: boolean;
  deadline: string | null;
  timeRange: string | null;
  images: string[];
  offerImages: string[];
  /** "personal" | "business" — business posts carry the snapshotted trading name. */
  postedAs: string;
  posterBusinessName: string | null;
  poster: Poster;
  requiredSkills: { id: string; name: string }[];
  acceptances: {
    id: string;
    userId: string;
    message: string | null;
    status: string;
    /** Offers v2: which offer lines this fulfiller is taking (empty = poster decides). */
    offerIndexes?: number[];
    posterMarkedComplete: boolean;
    fulfillerMarkedComplete: boolean;
    user: {
      id: string;
      fullName: string | null;
      avatarUrl: string | null;
      bio: string | null;
      locationName: string | null;
      isVerified: boolean;
      ratingAvg: number;
      ratingCount: number;
      jobsCompleted: number;
      skills: { id: string; name: string }[];
      credentials: { id: string; title: string; issuedBy: string | null; isVerified: boolean }[];
    };
  }[];
  contracts: { id: string; status: string }[];
  /** Content-screening quarantine — non-null means hidden pending admin review. */
  moderationFlag?: string | null;
  _count?: { watches?: number };
};

export type NeedMessage = {
  id: string;
  content: string;
  createdAt: string;
  acceptanceId: string | null;
  sender: {
    id: string;
    fullName: string | null;
    avatarUrl: string | null;
  };
};

export type Credential = {
  id: string;
  title: string;
  type: string;
  documentNumber: string | null;
  description: string | null;
  issuedBy: string | null;
  expiresAt: string | null;
  isVerified: boolean;
};

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export default function NeedDetailClient({ needId }: { needId: string }) {
  const router = useRouter();
  const supabase = createClient();
  const messagesRef = useRef<HTMLDivElement>(null);

  /* -- state -- */
  const [need, setNeed] = useState<NeedDetail | null>(null);
  const [messages, setMessages] = useState<NeedMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [profileId, setProfileId] = useState<string | null>(null);

  /* interest form */
  const [offerMessage, setOfferMessage] = useState("");
  const [selectedOffers, setSelectedOffers] = useState<number[]>([0]);
  const [submittingOffer, setSubmittingOffer] = useState(false);
  const { toast } = useToast();

  // "pick_one" behaves like a radio (exactly one line); "combine" lets the
  // fulfiller tick several, always keeping at least one selected.
  function toggleOffer(index: number) {
    setSelectedOffers((current) => {
      if (need?.offerSelection === "combine") {
        if (current.includes(index)) {
          return current.length > 1 ? current.filter((i) => i !== index) : current;
        }
        return [...current, index].sort((a, b) => a - b);
      }
      return [index];
    });
  }
  const [showInterestForm, setShowInterestForm] = useState(false);

  /* messaging */
  const [messageInput, setMessageInput] = useState("");
  const [sendingMessage, setSendingMessage] = useState(false);
  const [activeMessageThread, setActiveMessageThread] = useState<string | null>(null);

  /* poster profile expand */
  const [profileExpanded, setProfileExpanded] = useState(false);
  const [credentials, setCredentials] = useState<Credential[]>([]);
  const [hiddenVerifiedCount, setHiddenVerifiedCount] = useState(0);
  const [credLoading, setCredLoading] = useState(false);

  /* description expand */
  const [descExpanded, setDescExpanded] = useState(false);

  /* contract / dialog */
  const [confirmingContract, setConfirmingContract] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    type: "delete" | "contract";
    acceptanceId?: string;
    userName?: string;
  } | null>(null);

  /* free-form completion */
  const [markingComplete, setMarkingComplete] = useState(false);

  /* watching */
  const [isWatching, setIsWatching] = useState(false);
  const [watchCount, setWatchCount] = useState(0);
  const [togglingWatch, setTogglingWatch] = useState(false);

  /* review form */
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [posterReviewAcceptanceId, setPosterReviewAcceptanceId] = useState<string | null>(null);
  const [reviewRating, setReviewRating] = useState(10);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewPrivateFeedback, setReviewPrivateFeedback] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  /* offers v2: typed offer lines (legacy single-offer fallback built in) */
  const offerLines = deriveNeedOffers(need?.offers ?? null, {
    offerType: need?.offerType ?? "service",
    offerDescription: need?.offerDescription ?? "",
    offerValue: need?.offerValue ?? null,
  });

  /* -- init -- */
  useEffect(() => {
    // Content first: the need + messages fetch immediately (the API reads the
    // session cookie itself). Auth/profile resolve in parallel and only gate
    // viewer-specific UI — they no longer block the page's data waterfall.
    fetchNeed();
    fetchMessages();
    (async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          const res = await fetch("/api/v1/profiles/me");
          if (res.ok) {
            const profile = await res.json();
            setProfileId(profile.id);
          }
        }
      } catch {
        /* viewer stays anonymous — page still works */
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  /* record a view once per page load — the API dedupes within 24h */
  useEffect(() => {
    if (!needId) return;
    fetch(`/api/v1/needs/${needId}/view`, { method: "POST", keepalive: true }).catch(() => {});
  }, [needId]);

  async function toggleWatch() {
    if (!profileId) {
      handleAuthRequired();
      return;
    }
    setTogglingWatch(true);
    try {
      const res = await fetch(`/api/v1/needs/${needId}/watch`, {
        method: isWatching ? "DELETE" : "POST",
      });
      if (res.ok) {
        setIsWatching(!isWatching);
        setWatchCount((c) => Math.max(0, c + (isWatching ? -1 : 1)));
      } else {
        const data = await res.json().catch(() => ({}));
        if (res.status === 403 && data.code === "MOBILE_NOT_VERIFIED") {
          toast("Verify your mobile number to watch needs", "error");
          router.push("/verify-mobile");
          return;
        }
        toast(data.error || "Couldn't update watch", "error");
      }
    } catch {
      toast("Couldn't update watch — try again", "error");
    } finally {
      setTogglingWatch(false);
    }
  }

  useEffect(() => {
    if (!needId) return;
    const channel = supabase
      .channel(`need_messages:${needId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "need_messages",
          filter: `need_id=eq.${needId}`,
        },
        () => fetchMessages()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needId]);

  /* -- lazy credentials -- */
  const [credentialsLoaded, setCredentialsLoaded] = useState(false);
  const fetchCredentials = useCallback(
    async (posterId: string) => {
      // Latch on a fetched flag, not list length: an empty result (all
      // credentials private) must not retrigger the fetch on every render.
      if (credentialsLoaded) return;
      setCredentialsLoaded(true);
      setCredLoading(true);
      try {
        const res = await fetch(`/api/v1/profiles/${posterId}/credentials`);
        if (res.ok) {
          const data = await res.json();
          setCredentials(data.credentials ?? []);
          setHiddenVerifiedCount(data.hiddenVerifiedCount ?? 0);
        }
      } catch (err) {
        console.error("Failed to fetch credentials:", err);
      } finally {
        setCredLoading(false);
      }
    },
    [credentialsLoaded]
  );

  useEffect(() => {
    if (profileExpanded && need && profileId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- conditional credential fetch when the profile panel expands
      fetchCredentials(need.poster.id);
    }
  }, [profileExpanded, need, profileId, fetchCredentials]);

  /* -- data fetchers -- */
  async function fetchNeed() {
    try {
      const res = await fetch(`/api/v1/needs/${needId}`);
      if (res.ok) {
        const data = await res.json();
        const normalized = data.need
          ? {
              ...data.need,
              acceptances: data.need.acceptances ?? [],
              contracts: data.need.contracts ?? [],
              requiredSkills: data.need.requiredSkills ?? [],
              images: data.need.images ?? [],
              offerImages: data.need.offerImages ?? [],
              poster: data.need.poster
                ? {
                    ...data.need.poster,
                    skills: data.need.poster.skills ?? [],
                    socialLinks: data.need.poster.socialLinks ?? [],
                  }
                : data.need.poster,
            }
          : null;
        setNeed(normalized);
        setIsWatching(!!data.isWatching);
        setWatchCount(data.need?._count?.watches ?? 0);
      }
    } catch (err) {
      console.error("Failed to fetch need:", err);
    } finally {
      setLoading(false);
    }
  }

  async function fetchMessages() {
    try {
      const res = await fetch(`/api/v1/needs/${needId}/messages`);
      if (res.ok) {
        const data = await res.json();
        setMessages(data.messages ?? []);
      }
    } catch (err) {
      console.error("Failed to fetch messages:", err);
    }
  }

  /* -- handlers -- */
  function handleAuthRequired(register = false) {
    router.push(`/${register ? "register" : "login"}?redirect=/needs/${needId}`);
  }

  function handleEmailNotVerified() {
    router.push(`/verify-email?redirect=/needs/${needId}`);
  }

  function scrollToMessages() {
    messagesRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function submitOffer(e: React.FormEvent) {
    e.preventDefault();
    if (!profileId) {
      handleAuthRequired();
      return;
    }
    setSubmittingOffer(true);
    const body: Record<string, unknown> = { needId, message: offerMessage };
    // Multi-line offers: send which lines the fulfiller picked (one for
    // "pick one" posts, one or more for "combine"). Single-line needs post
    // no indexes — the poster's primary offer is implied.
    if (offerLines.length > 1) body.offerIndexes = selectedOffers;
    const res = await fetch("/api/v1/acceptances", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.status === 403) {
      const data = await res.json().catch(() => ({}));
      if (data.code === "EMAIL_NOT_VERIFIED") {
        handleEmailNotVerified();
        setSubmittingOffer(false);
        return;
      }
    }
    if (res.ok) {
      setOfferMessage("");
      setShowInterestForm(false);
      toast("Your interest has been sent to the poster", "success");
      await fetchNeed();
      await fetchMessages();
    } else {
      const data = await res.json().catch(() => ({ error: "Failed to submit interest" }));
      toast(data.error || "Failed to submit interest", "error");
    }
    setSubmittingOffer(false);
  }

  async function handleAcceptance(id: string, status: "accepted" | "declined" | "removed") {
    const res = await fetch(`/api/v1/acceptances/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) fetchNeed();
  }

  async function executeConfirm() {
    if (!confirmDialog || !need) return;
    if (confirmDialog.type === "delete") {
      try {
        const res = await fetch(`/api/v1/needs/${need.id}`, { method: "DELETE" });
        if (res.ok) {
          router.push("/dashboard");
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (res.status === 403 && data.code === "MOBILE_NOT_VERIFIED") {
          toast("Verify your mobile number to manage needs", "error");
          router.push("/verify-mobile");
          return;
        }
        if (res.status === 403 && data.code === "ACCOUNT_SUSPENDED") {
          toast(data.error || "This account is suspended", "error");
          return;
        }
        toast(data.error || "Failed to delete need", "error");
      } catch {
        toast("Network error — check your connection and try again", "error");
      }
      return;
    } else if (confirmDialog.type === "contract" && confirmDialog.acceptanceId) {
      setConfirmingContract(confirmDialog.acceptanceId);
      const res = await fetch(`/api/v1/acceptances/${confirmDialog.acceptanceId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "selected" }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.contract) {
          router.push(`/contracts/${data.contract.id}`);
          return;
        }
        fetchNeed();
      }
      setConfirmingContract(null);
    }
    setConfirmDialog(null);
  }

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!messageInput.trim()) return;
    if (!profileId) {
      handleAuthRequired();
      return;
    }
    setSendingMessage(true);
    const body: Record<string, unknown> = { content: messageInput };
    if (activeMessageThread) {
      body.acceptanceId = activeMessageThread;
    }
    const res = await fetch(`/api/v1/needs/${needId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.status === 403) {
      const data = await res.json().catch(() => ({}));
      if (data.code === "EMAIL_NOT_VERIFIED") {
        handleEmailNotVerified();
        setSendingMessage(false);
        return;
      }
    }
    if (res.ok) {
      setMessageInput("");
      fetchMessages();
    }
    setSendingMessage(false);
  }

  async function handleMarkComplete(acceptanceId: string) {
    setMarkingComplete(true);
    const res = await fetch(`/api/v1/acceptances/${acceptanceId}/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
    if (res.ok) {
      const data = await res.json();
      toast(
        data.bothComplete
          ? "Deal completed! Leave a review."
          : "Marked as complete. Waiting for the other party.",
        "success"
      );
      fetchNeed();
    } else {
      const data = await res.json().catch(() => ({ error: "Failed to mark complete" }));
      toast(data.error || "Failed to mark complete", "error");
    }
    setMarkingComplete(false);
  }

  async function submitReview(acceptanceId: string, receiverId: string) {
    if (!reviewRating || reviewRating < 1 || reviewRating > 10) {
      toast("Rating must be between 1 and 10", "error");
      return;
    }
    setSubmittingReview(true);
    const res = await fetch("/api/v1/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        acceptanceId,
        receiverId,
        rating: reviewRating,
        comment: reviewComment,
        privateFeedback: reviewPrivateFeedback,
      }),
    });
    if (res.ok) {
      toast("Review submitted!", "success");
      setShowReviewForm(false);
      setReviewRating(10);
      setReviewComment("");
      setReviewPrivateFeedback("");
      fetchNeed();
    } else {
      const data = await res.json().catch(() => ({ error: "Failed to submit review" }));
      toast(data.error || "Failed to submit review", "error");
    }
    setSubmittingReview(false);
  }

  /* -- render guards -- */
  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 md:px-8 py-24 text-center">
        <Loader2 className="h-6 w-6 animate-spin mx-auto text-ash" />
        <p className="text-sm text-ash mt-3">Loading...</p>
      </div>
    );
  }
  if (!need) {
    return (
      <div className="max-w-3xl mx-auto px-4 md:px-8 py-24 text-center">
        <p className="text-sm text-bad">Need not found</p>
        <Button variant="secondary" className="mt-4" asChild>
          <Link href="/needs">Browse Needs</Link>
        </Button>
      </div>
    );
  }

  const isPoster = need.poster.id === profileId;
  const myAcceptance = need.acceptances.find((a) => a.userId === profileId);
  const hasOffered = !!myAcceptance;
  const canMessage = isPoster || hasOffered || need.status === "open";
  const canExpressInterest = need.status === "open" && !isPoster;

  return (
    <>
      <div className="max-w-3xl mx-auto px-4 md:px-8 pb-16">
        {need.moderationFlag && (
          <div className="mb-6 rounded-lg border border-alert/30 bg-alert/[0.04] p-4">
            <p className="text-sm font-medium text-gold">Under review</p>
            <p className="mt-1 text-sm leading-relaxed text-ash">
              This post was auto-flagged for review and is temporarily hidden from the public list.
              Nothing else about it changes — it clears as soon as a human checks it, usually within
              a day. If you think it was flagged by mistake, rewording the highlighted phrasing and
              editing the post can clear it sooner.
            </p>
          </div>
        )}

        <NeedContent
          need={need}
          descExpanded={descExpanded}
          onToggleDesc={() => setDescExpanded(!descExpanded)}
          isPoster={isPoster}
          posterName={need.poster.fullName}
        />

        {need.urgency >= 7 && (
          <UrgentContactCard
            needId={need.id}
            allowContact={need.allowUrgentContact}
            isPoster={isPoster}
          />
        )}

        {/* Watch bar — anyone logged in except the poster can follow the post */}
        {profileId && !isPoster && need.status === "open" && (
          <div className="mb-6 flex items-center justify-between border border-line bg-surface/40 px-4 py-3">
            <p className="text-xs text-ash">
              <span className="font-mono text-parchment">{watchCount}</span>{" "}
              {watchCount === 1 ? "person is" : "people are"} watching this post
            </p>
            <Button
              size="sm"
              variant={isWatching ? "secondary" : "default"}
              onClick={toggleWatch}
              disabled={togglingWatch}
            >
              {togglingWatch && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {isWatching ? "Watching ✓" : "Watch"}
            </Button>
          </div>
        )}

        {/* ========== POSTER PROFILE (collapsible) ========== */}
        <PosterProfileCard
          poster={need.poster}
          profileId={profileId}
          profileExpanded={profileExpanded}
          onToggleExpand={() => setProfileExpanded(!profileExpanded)}
          credentials={credentials}
          credLoading={credLoading}
          hiddenVerifiedCount={hiddenVerifiedCount}
          onAuthRequired={handleAuthRequired}
          postedAs={need.postedAs}
          posterBusinessName={need.posterBusinessName}
        />

        {/* ========== CONTRACT BANNERS ========== */}
        {need.contracts.length > 0 && (
          <div className="mb-6 space-y-2">
            {need.contracts.map((c) => (
              <div
                key={c.id}
                className="bg-ok/5 border-l-2 border-ok p-4 flex items-center justify-between"
              >
                <div>
                  <p className="text-sm font-medium text-ok">contract formed</p>
                  <Badge variant="success" className="mt-1 capitalize text-[10px]">
                    {c.status}
                  </Badge>
                </div>
                <Button size="sm" variant="default" asChild>
                  <Link href={`/contracts/${c.id}`}>View</Link>
                </Button>
              </div>
            ))}
          </div>
        )}

        {/* ========== ACTIONS ========== */}
        {(canMessage || canExpressInterest || messages.length > 0 || isPoster) && (
          <div className="space-y-4 mb-6">
            <InterestSection
              canExpressInterest={canExpressInterest}
              hasOffered={hasOffered}
              profileId={profileId}
              myAcceptance={myAcceptance}
              needStatus={need.status}
              needRequiresContract={need.requiresContract}
              posterId={need.poster.id}
              offerLines={offerLines}
              offerSelection={need.offerSelection ?? null}
              selectedOffers={selectedOffers}
              onToggleOffer={toggleOffer}
              showInterestForm={showInterestForm}
              onToggleInterestForm={() => setShowInterestForm(!showInterestForm)}
              offerMessage={offerMessage}
              onOfferMessageChange={setOfferMessage}
              submittingOffer={submittingOffer}
              onSubmitOffer={submitOffer}
              markingComplete={markingComplete}
              onMarkComplete={handleMarkComplete}
              showReviewForm={showReviewForm}
              onShowReviewForm={() => setShowReviewForm(true)}
              onHideReviewForm={() => setShowReviewForm(false)}
              reviewRating={reviewRating}
              reviewComment={reviewComment}
              reviewPrivateFeedback={reviewPrivateFeedback}
              submittingReview={submittingReview}
              onReviewRatingChange={setReviewRating}
              onReviewCommentChange={setReviewComment}
              onReviewPrivateFeedbackChange={setReviewPrivateFeedback}
              onSubmitReview={submitReview}
              onScrollToMessages={scrollToMessages}
              onAuthRequired={handleAuthRequired}
            />

            {/* Message thread */}
            <MessageThread
              messages={messages}
              profileId={profileId}
              isPoster={isPoster}
              hasOffered={hasOffered}
              needStatus={need.status}
              acceptances={need.acceptances}
              activeMessageThread={activeMessageThread}
              onSetActiveThread={setActiveMessageThread}
              messageInput={messageInput}
              onMessageInputChange={setMessageInput}
              sendingMessage={sendingMessage}
              onSendMessage={sendMessage}
              messagesRef={messagesRef}
              messagesEndRef={messagesEndRef}
              onAuthRequired={handleAuthRequired}
            />
          </div>
        )}

        {/* ========== POSTER MANAGEMENT ========== */}
        {isPoster && need.status === "open" && (
          <div className="flex items-center gap-2 mb-6">
            <Button size="sm" variant="secondary" asChild>
              <Link href={`/needs/${need.id}/edit`}>
                <Pencil className="h-3.5 w-3.5 mr-1" /> edit
              </Link>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setConfirmDialog({ type: "delete" })}
              className="text-ash hover:text-bad"
            >
              <Trash2 className="h-3.5 w-3.5 mr-1" /> delete
            </Button>
          </div>
        )}

        {/* Interested list — poster only */}
        {isPoster &&
          (need.status === "open" || need.status === "negotiating" || need.status === "active") && (
            <InterestedList
              acceptances={need.acceptances}
              needStatus={need.status}
              needRequiresContract={need.requiresContract}
              offerLines={offerLines}
              confirmingContract={confirmingContract}
              markingComplete={markingComplete}
              posterReviewAcceptanceId={posterReviewAcceptanceId}
              reviewRating={reviewRating}
              reviewComment={reviewComment}
              reviewPrivateFeedback={reviewPrivateFeedback}
              submittingReview={submittingReview}
              onAcceptance={handleAcceptance}
              onMarkComplete={handleMarkComplete}
              onSetConfirmDialog={(dialog) =>
                dialog
                  ? setConfirmDialog({
                      type: dialog.type,
                      acceptanceId: dialog.acceptanceId,
                      userName: dialog.userName,
                    })
                  : setConfirmDialog(null)
              }
              onSetPosterReview={setPosterReviewAcceptanceId}
              onSetReviewRating={setReviewRating}
              onSetReviewComment={setReviewComment}
              onSetReviewPrivateFeedback={setReviewPrivateFeedback}
              onSubmitReview={submitReview}
            />
          )}
      </div>

      {/* ========== CONFIRM DIALOG ========== */}
      {confirmDialog && (
        <ConfirmDialog
          type={confirmDialog.type}
          userName={confirmDialog.userName}
          onCancel={() => setConfirmDialog(null)}
          onConfirm={executeConfirm}
        />
      )}
    </>
  );
}
