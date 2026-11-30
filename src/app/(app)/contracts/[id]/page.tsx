"use client";

import { useEffect, useState, useRef } from "react";

import { EB_Garamond } from "next/font/google";
import Link from "next/link";
import { useParams } from "next/navigation";

import {
  ArrowLeft,
  Send,
  Check,
  Shield,
  FileText,
  Lock,
  Unlock,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  Info,
  Printer,
} from "lucide-react";

import { HowDisputesWork } from "@/components/disputes/how-disputes-work";
import { ActionProgress } from "@/components/ui/action-progress";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";

const ebGaramond = EB_Garamond({
  subsets: ["latin"],
  variable: "--font-contract",
  display: "swap",
});

/** Click-to-insert clause starters — plain-language terms that cover the
 * deals the platform actually sees. Clicking appends a bullet to the terms
 * box; members edit the [brackets] to fit. */
const EVENT_LABELS: Record<string, string> = {
  created: "Contract created",
  invited: "Invitation link created",
  invite_claimed: "Invitation accepted",
  terms_updated: "Terms updated",
  terms_submitted: "Terms submitted for review",
  terms_agreed: "Terms agreed",
  terms_rejected: "Terms rejected",
  terms_locked: "Terms locked",
  signed: "Contract signed",
  completion_marked: "Completion marked",
  completed: "Contract completed",
  cancel_requested: "Cancellation requested",
  cancel_request_accepted: "Cancellation accepted",
  cancel_request_declined: "Cancellation declined",
  cancel_escalated: "Escalated to admin",
  cancelled: "Contract cancelled",
  force_cancelled: "Cancelled by admin",
  reminder_sent: "Signature reminder sent",
  review_submitted: "Review submitted",
};

const CLAUSE_PRESETS: { group: string; clauses: string[] }[] = [
  {
    group: "Payment",
    clauses: [
      "Payment of $[amount] to be made within 7 days of completion",
      "50% deposit payable before work begins; balance on completion",
      "Payment by cash or bank transfer on the day of completion",
    ],
  },
  {
    group: "Scope",
    clauses: [
      "Includes one round of revisions",
      "Materials supplied by the poster",
      "Work to be performed at: [location]",
    ],
  },
  {
    group: "Timing",
    clauses: [
      "To be completed by: [date]",
      "Work to commence within 7 days of both parties signing",
    ],
  },
  {
    group: "Exchange",
    clauses: [
      "Exchange items handed over on completion of the work",
      "Pickup at: [location], by prior arrangement",
    ],
  },
  {
    group: "Promo & reviews",
    clauses: [
      "Content published within 7 days of receiving the product or experience",
      "One feed post and one story on the creator's main account",
      "Sponsored content disclosed as required by Australian consumer law",
    ],
  },
];

function appendClause(current: string, clause: string): string {
  const line = `- ${clause}`;
  const trimmed = current.trimEnd();
  return trimmed ? `${trimmed}\n${line}` : line;
}

type ContractData = {
  id: string;
  kind: "exchange" | "direct";
  title: string | null;
  description: string | null;
  inviteExpiresAt: string | null;
  status: string;
  terms: string;
  partyATerms: string | null;
  partyBTerms: string | null;
  deadlineTerms: string | null;
  completionMethodTerms: string | null;
  additionalTerms: string | null;
  partyAUseMessageTerms: boolean;
  partyBUseMessageTerms: boolean;
  pdfUrl: string | null;
  partyASubmittedAt: string | null;
  partyBSubmittedAt: string | null;
  partyAAgreedAt: string | null;
  partyBAgreedAt: string | null;
  termsLockedAt: string | null;
  partyASignedAt: string | null;
  partyBSignedAt: string | null;
  partyASignature: string | null;
  partyBSignature: string | null;
  updatedAt: string;
  aMarkedComplete: boolean;
  bMarkedComplete: boolean;
  completedAt: string | null;
  cancelRequestedById: string | null;
  cancelRequestedAt: string | null;
  cancelResponse: string | null;
  cancelResponseAt: string | null;
  cancelEscalatedAt: string | null;
  cancelReason: string | null;
  need: {
    id: string;
    title: string;
    description: string;
    offerType: string;
    offerDescription: string;
    images: string[];
    /** "personal" | "business" — business-posted needs name the poster's
     *  business (snapshotted at post time) as the contracting entity. */
    postedAs: string;
    posterBusinessName: string | null;
    poster: { fullName: string | null };
  } | null;
  partyA: {
    id: string;
    fullName: string | null;
    avatarUrl: string | null;
    bio: string | null;
    ratingAvg: number;
    ratingCount: number;
    locationName: string | null;
    isVerified: boolean;
    skills: { id: string; name: string }[];
  };
  partyB: {
    id: string;
    fullName: string | null;
    avatarUrl: string | null;
    bio: string | null;
    ratingAvg: number;
    ratingCount: number;
    locationName: string | null;
    isVerified: boolean;
    skills: { id: string; name: string }[];
  } | null;
  messages: {
    id: string;
    content: string;
    createdAt: string;
    sender: { id: string; fullName: string | null; avatarUrl: string | null };
  }[];
  reviews: {
    id: string;
    giverId: string;
    receiverId: string;
    rating: number;
    comment: string | null;
  }[];
  events: {
    id: string;
    action: string;
    detail: Record<string, unknown> | null;
    statusBefore: string | null;
    statusAfter: string | null;
    createdAt: string;
    actor: { id: string; fullName: string | null } | null;
  }[];
  negotiationMessages: Array<{
    senderName: string | null;
    content: string;
    createdAt: string;
  }>;
};

const INVITED_PARTY_PLACEHOLDER: NonNullable<ContractData["partyB"]> = {
  id: "invited",
  fullName: "Invited party",
  avatarUrl: null,
  bio: null,
  ratingAvg: 0,
  ratingCount: 0,
  locationName: null,
  isVerified: false,
  skills: [],
};

function displayNeed(contract: ContractData): NonNullable<ContractData["need"]> {
  if (contract.need) return contract.need;
  return {
    id: "",
    title: contract.title || "Direct agreement",
    description: contract.description || "Terms agreed directly between the parties.",
    offerType: "direct",
    offerDescription: "As recorded in both parties' agreed terms.",
    images: [],
    postedAs: "personal",
    posterBusinessName: null,
    poster: { fullName: contract.partyA.fullName },
  };
}

export default function ContractPage() {
  const params = useParams();
  const contractId = params.id as string;
  const supabase = createClient();
  const [contract, setContract] = useState<ContractData | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingTerms, setSavingTerms] = useState(false);
  const [submittingTerms, setSubmittingTerms] = useState(false);
  const [agreeing, setAgreeing] = useState(false);
  const [signing, setSigning] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [sendingMsg, setSendingMsg] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [showCompleteConfirm, setShowCompleteConfirm] = useState(false);
  const [showRequestCancelModal, setShowRequestCancelModal] = useState(false);
  const [showRespondCancelModal, setShowRespondCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [requestingCancel, setRequestingCancel] = useState(false);
  const [respondingCancel, setRespondingCancel] = useState(false);
  const [escalating, setEscalating] = useState(false);
  const [showSignModal, setShowSignModal] = useState(false);
  const [signatureInput, setSignatureInput] = useState("");
  const [agreedToTermsCheck, setAgreedToTermsCheck] = useState(false);
  const { toast } = useToast();
  const [profileId, setProfileId] = useState<string | null>(null);
  const [messageInput, setMessageInput] = useState("");
  const [rating, setRating] = useState(10);
  const [reviewComment, setReviewComment] = useState("");
  const [privateFeedback, setPrivateFeedback] = useState("");
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [showNeedDetails, setShowNeedDetails] = useState(true);
  const [reminding, setReminding] = useState(false);
  const [copyingInvite, setCopyingInvite] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Local term state
  const [myTerms, setMyTerms] = useState("");
  const [useMessageTerms, setUseMessageTerms] = useState(false);

  useEffect(() => {
    async function init() {
      let currentProfileId: string | null = null;
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        try {
          const res = await fetch("/api/v1/profiles/me");
          if (res.ok) {
            const profile = await res.json();
            setProfileId(profile.id);
            currentProfileId = profile.id;
          }
        } catch {
          /* ignore */
        }
      }
      fetchContract(currentProfileId);
    }
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [contract?.messages]);

  useEffect(() => {
    if (!contractId) return;
    const msgChannel = supabase
      .channel(`contract_messages:${contractId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `contract_id=eq.${contractId}`,
        },
        () => {
          fetchContract();
        }
      )
      .subscribe();
    const contractChannel = supabase
      .channel(`contract_updates:${contractId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "contracts",
          filter: `id=eq.${contractId}`,
        },
        () => {
          fetchContract();
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(msgChannel);
      supabase.removeChannel(contractChannel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contractId]);

  async function fetchContract(currentProfileId?: string | null) {
    try {
      const res = await fetch(`/api/v1/contracts/${contractId}`);
      if (!res.ok) {
        setLoading(false);
        return;
      }
      const data = await res.json();
      setContract(data.contract);

      const pid = currentProfileId ?? profileId;
      const isA = data.contract.partyA.id === pid;
      setMyTerms(isA ? data.contract.partyATerms || "" : data.contract.partyBTerms || "");
      setUseMessageTerms(
        isA ? data.contract.partyAUseMessageTerms : data.contract.partyBUseMessageTerms
      );
    } catch {
      /* ignore */
    }
    setLoading(false);
  }

  async function saveTerms() {
    if (!contract) return;
    setSavingTerms(true);
    const isA = contract.partyA.id === profileId;
    const body: Record<string, unknown> = {};
    if (isA) {
      body.partyATerms = useMessageTerms ? null : myTerms;
      body.partyAUseMessageTerms = useMessageTerms;
    } else {
      body.partyBTerms = useMessageTerms ? null : myTerms;
      body.partyBUseMessageTerms = useMessageTerms;
    }
    const res = await fetch(`/api/v1/contracts/${contractId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({ error: "Failed to save terms" }));
      toast(data.error || "Failed to save terms", "error");
    } else {
      toast("Terms saved", "success");
    }
    await fetchContract();
    setSavingTerms(false);
  }

  async function submitTerms() {
    if (!contract) return;
    setSubmittingTerms(true);
    const res = await fetch(`/api/v1/contracts/${contractId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ submitTerms: true }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({ error: "Failed to submit terms" }));
      toast(data.error || "Failed to submit terms", "error");
    } else {
      toast("Terms submitted for review", "success");
    }
    await fetchContract();
    setSubmittingTerms(false);
  }

  async function agreeToTerms() {
    if (!contract) return;
    setAgreeing(true);
    const res = await fetch(`/api/v1/contracts/${contractId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agree: true, updatedAt: contract.updatedAt }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({ error: "Failed to agree" }));
      if (res.status === 409 && data.code === "TERMS_CHANGED") {
        toast(
          "Terms were updated by the other party. Please review the latest terms before accepting.",
          "error"
        );
      } else {
        toast(data.error || "Failed to agree to terms", "error");
      }
    } else {
      toast("You have agreed to the terms", "success");
    }
    await fetchContract();
    setAgreeing(false);
  }

  async function copyInvitation() {
    setCopyingInvite(true);
    try {
      const response = await fetch(`/api/v1/contracts/${contractId}/invite`, { method: "POST" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data.inviteUrl !== "string") {
        toast(data.error || "Couldn't create an invitation link", "error");
        return;
      }
      await navigator.clipboard.writeText(data.inviteUrl);
      toast("Fresh invitation link copied — previous links no longer work", "success");
      await fetchContract();
    } catch {
      toast("Couldn't copy the invitation link", "error");
    } finally {
      setCopyingInvite(false);
    }
  }

  async function generatePdf() {
    setGeneratingPdf(true);
    await fetch(`/api/v1/contracts/${contractId}/pdf`, { method: "POST" });
    fetchContract();
    setGeneratingPdf(false);
  }

  async function signContract(signature: string) {
    setSigning(true);
    const res = await fetch(`/api/v1/contracts/${contractId}/sign`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ signature }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({ error: "Failed to sign" }));
      toast(data.error || "Failed to sign contract", "error");
    } else {
      toast("Contract signed", "success");
      setShowSignModal(false);
      setSignatureInput("");
      setAgreedToTermsCheck(false);
    }
    await fetchContract();
    setSigning(false);
  }

  async function remindToSign() {
    setReminding(true);
    const res = await fetch(`/api/v1/contracts/${contractId}/remind-sign`, {
      method: "POST",
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({ error: "Failed to send reminder" }));
      toast(data.error || "Failed to send reminder", "error");
    } else {
      toast("Reminder sent to the other party", "success");
    }
    setReminding(false);
  }

  async function markComplete() {
    setCompleting(true);
    const res = await fetch(`/api/v1/contracts/${contractId}/complete`, {
      method: "POST",
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({ error: "Failed to mark complete" }));
      toast(data.error || "Failed to mark complete", "error");
    } else {
      toast("Marked as complete", "success");
    }
    await fetchContract();
    setCompleting(false);
    setShowCompleteConfirm(false);
  }

  async function cancelContract() {
    setCancelling(true);
    const res = await fetch(`/api/v1/contracts/${contractId}/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({ error: "Failed to cancel" }));
      toast(data.error || "Failed to cancel contract", "error");
    } else {
      toast("Contract cancelled", "info");
    }
    await fetchContract();
    setCancelling(false);
    setShowCancelConfirm(false);
  }

  async function requestCancel() {
    setRequestingCancel(true);
    const res = await fetch(`/api/v1/contracts/${contractId}/request-cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: cancelReason }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({ error: "Failed to request cancellation" }));
      toast(data.error || "Failed to request cancellation", "error");
    } else {
      toast("Cancellation requested", "info");
    }
    await fetchContract();
    setRequestingCancel(false);
    setShowRequestCancelModal(false);
    setCancelReason("");
  }

  async function respondCancel(agree: boolean) {
    setRespondingCancel(true);
    const res = await fetch(`/api/v1/contracts/${contractId}/respond-cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agree }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({ error: "Failed to respond" }));
      toast(data.error || "Failed to respond to cancellation request", "error");
    } else {
      toast(
        agree ? "Cancellation agreed — contract is cancelled" : "Cancellation declined",
        agree ? "info" : "success"
      );
    }
    await fetchContract();
    setRespondingCancel(false);
    setShowRespondCancelModal(false);
  }

  async function escalateCancel() {
    setEscalating(true);
    const res = await fetch(`/api/v1/contracts/${contractId}/escalate-cancel`, {
      method: "POST",
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({ error: "Failed to escalate" }));
      toast(data.error || "Failed to escalate to admin", "error");
    } else {
      toast("Escalated to admin for review", "info");
    }
    await fetchContract();
    setEscalating(false);
  }

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!messageInput.trim()) return;
    setSendingMsg(true);
    const res = await fetch("/api/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contractId, content: messageInput }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({ error: "Failed to send message" }));
      toast(data.error || "Failed to send message", "error");
    }
    setMessageInput("");
    await fetchContract();
    setSendingMsg(false);
  }

  async function submitReview() {
    if (!contract) return;
    setSubmittingReview(true);
    const isPartyA = contract.partyA.id === profileId;
    const receiverId = isPartyA ? partyB.id : contract.partyA.id;
    const res = await fetch("/api/v1/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contractId,
        receiverId,
        rating,
        comment: reviewComment,
        privateFeedback,
      }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({ error: "Failed to submit review" }));
      toast(data.error || "Failed to submit review", "error");
    } else {
      toast("Review submitted", "success");
      setReviewComment("");
      setPrivateFeedback("");
    }
    await fetchContract();
    setSubmittingReview(false);
  }

  if (loading)
    return <div className="max-w-3xl mx-auto py-24 text-center text-ash">loading contract...</div>;
  if (!contract)
    return (
      <div className="max-w-3xl mx-auto py-24 text-center text-bad">error: contract not found</div>
    );

  const isDirect = contract.kind === "direct";
  const need = displayNeed(contract);
  const partyB = contract.partyB ?? INVITED_PARTY_PLACEHOLDER;
  const awaitingInvite = isDirect && !contract.partyB;
  const isPartyA = contract.partyA.id === profileId;
  const isPartyB = partyB.id === profileId;
  const otherParty = isPartyA ? partyB : contract.partyA;
  const bothSigned = contract.partyASignedAt && contract.partyBSignedAt;
  const iSigned = isPartyA ? !!contract.partyASignedAt : !!contract.partyBSignedAt;
  const iMarkedComplete = isPartyA ? contract.aMarkedComplete : contract.bMarkedComplete;
  const otherMarkedComplete = isPartyA ? contract.bMarkedComplete : contract.aMarkedComplete;
  const hasReviewed = contract.reviews.some((r) => r.giverId === profileId);
  const otherReview = contract.reviews.find((r) => r.receiverId === profileId);

  const aAgreed = !!contract.partyAAgreedAt;
  const bAgreed = !!contract.partyBAgreedAt;
  const iAgreed = isPartyA ? aAgreed : bAgreed;
  const termsLocked = !!contract.termsLockedAt;

  const cancelRequested = !!contract.cancelRequestedAt;
  const isCancelRequester = contract.cancelRequestedById === profileId;
  const cancelPending = cancelRequested && !contract.cancelResponse;
  const cancelDeclined = contract.cancelResponse === "declined";
  const cancelAgreed = contract.cancelResponse === "agreed";
  const cancelEscalated = !!contract.cancelEscalatedAt;

  // One-line summary of where this contract sits in the dispute process —
  // the banners below carry the actions; this states the position plainly.
  const disputeSummary = cancelEscalated
    ? "Escalated to Antidosis — an admin is reviewing the full contract log. We aim to review within 2 business days."
    : cancelPending
      ? isCancelRequester
        ? "You requested cancellation — waiting for the other party to respond."
        : `${otherParty.fullName || "The other party"} requested cancellation — your response is needed.`
      : cancelDeclined
        ? isCancelRequester
          ? "Your cancellation request was declined — you can escalate to Antidosis for review."
          : "A cancellation request was declined — the contract continues unless the requester escalates."
        : "No dispute. If something goes wrong, talk it out in the contract messages first.";

  const aSubmitted = !!contract.partyASubmittedAt;
  const bSubmitted = !!contract.partyBSubmittedAt;
  const iSubmitted = isPartyA ? aSubmitted : bSubmitted;
  const bothSubmitted = aSubmitted && bSubmitted;

  const statusLabels: Record<string, string> = {
    draft: "draft",
    pending_terms: "pending_signatures",
    active: "active",
    pending_completion: "pending_completion",
    completed: "completed",
    cancelled: "cancelled",
  };

  // Write phase: can edit terms until submitted (and not locked)
  const canEditTerms =
    !termsLocked &&
    !iSubmitted &&
    (contract.status === "draft" || contract.status === "pending_terms");
  const canSign =
    termsLocked && !iSigned && (contract.status === "draft" || contract.status === "pending_terms");

  const theirTerms = isPartyA ? contract.partyBTerms : contract.partyATerms;
  const theyUseMessageTerms = isPartyA
    ? contract.partyBUseMessageTerms
    : contract.partyAUseMessageTerms;

  return (
    <div className={`${ebGaramond.variable} min-h-screen contract-parchment`}>
      {/* Top nav bar — dark strip for UI chrome */}
      <div className="print-hidden bg-void border-b border-line">
        <div className="max-w-3xl mx-auto px-4 md:px-8 py-4 flex items-center justify-between">
          <Link
            href={isDirect ? "/dashboard?tab=contracts" : `/needs/${need.id}`}
            className="inline-flex items-center text-sm text-ash hover:text-gold transition-colors"
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            {isDirect ? "Back to contracts" : "Back to need"}
          </Link>
          <Button variant="secondary" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5 mr-1.5" />
            Print Contract
          </Button>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 md:px-8 space-y-8 pb-12 pt-8">
        {/* Contract Document Header */}
        <div className="text-center pb-6 border-b border-paperline">
          <div className="contract-seal mb-4">Antidosis</div>
          <h1 className="contract-heading text-3xl md:text-4xl mb-2">
            {isDirect ? "Direct Agreement" : "Binding Exchange Contract"}
          </h1>
          {isDirect && (
            <p className="contract-body mx-auto mb-3 max-w-xl text-sm text-linestrong">
              Created directly between the parties without an Exchange listing.
            </p>
          )}
          <p className="contract-body text-sm text-linestrong">
            Contract Reference:{" "}
            <span className="font-mono text-xs">{contract.id.slice(0, 8).toUpperCase()}</span>
          </p>
          <div className="flex items-center justify-center gap-2 mt-3">
            <Badge
              variant={
                contract.status === "active" || contract.status === "completed"
                  ? "quintessence"
                  : contract.status === "cancelled"
                    ? "destructive"
                    : "outline"
              }
              className="text-[10px]"
            >
              {statusLabels[contract.status] || contract.status}
            </Badge>
          </div>
        </div>

        <div className="contract-page p-4 text-xs leading-relaxed text-linestrong">
          <strong>Document notice:</strong> This general-purpose agreement records information and
          terms supplied by the parties. Antidosis does not provide legal advice, assess suitability
          or represent either party. Each party is responsible for capacity, authority, licensing,
          insurance, tax obligations and independent advice. Signing records assent; it does not by
          itself prove identity or guarantee enforceability.
        </div>

        {/* Full audit trail — every action on this contract, timestamped */}
        {contract.events.length > 0 && (
          <details className="contract-page vessel rounded-lg p-5 print-hidden group">
            <summary className="flex cursor-pointer list-none items-center justify-between">
              <span>
                <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-mercury">
                  Audit log
                </span>
                <span className="ml-2 text-xs text-ash">
                  {contract.events.length} recorded event{contract.events.length !== 1 ? "s" : ""}—
                  every action timestamped
                </span>
              </span>
              <span className="text-xs text-ash transition-transform group-open:rotate-180">▾</span>
            </summary>
            <ol className="mt-4 space-y-0">
              {contract.events.map((event, index) => (
                <li key={event.id} className="relative flex gap-3 pb-4 text-sm last:pb-0">
                  {index < contract.events.length - 1 && (
                    <span className="absolute left-[5px] top-4 h-full w-px bg-line/60" />
                  )}
                  <span className="mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full border-2 border-sun bg-void" />
                  <div className="min-w-0">
                    <p className="text-parchment">
                      <span className="font-medium text-gold">
                        {EVENT_LABELS[event.action] || event.action}
                      </span>{" "}
                      <span className="text-ash">
                        {event.actor?.fullName || "Antidosis system"}
                      </span>
                    </p>
                    <p className="font-mono text-[11px] text-ash">
                      {new Date(event.createdAt).toLocaleString("en-AU", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                        hour12: false,
                      })}
                      {event.statusBefore &&
                        event.statusAfter &&
                        event.statusBefore !== event.statusAfter && (
                          <span className="ml-2 text-mercury">
                            {event.statusBefore} → {event.statusAfter}
                          </span>
                        )}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </details>
        )}

        {/* Cancelled banner */}
        {contract.status === "cancelled" && (
          <div className="contract-page p-4 print-hidden border-l-2 border-l-bad bg-bad/5">
            <p className="text-sm font-medium text-bad">This contract has been cancelled</p>
            <p className="text-xs text-ash mt-1">
              No further actions can be taken.
              {!isDirect && " The need is available for new interest."}
            </p>
          </div>
        )}

        {awaitingInvite && isPartyA && (
          <div className="contract-page border-l-2 border-l-sun p-5 print-hidden">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-medium text-paperhead">Invite the other party</p>
                <p className="mt-1 text-xs leading-relaxed text-linestrong">
                  They will create an account, verify their mobile and accept the invitation before
                  reviewing these terms. The private link expires after 30 days.
                </p>
              </div>
              <Button
                onClick={copyInvitation}
                disabled={copyingInvite}
                size="sm"
                className="shrink-0"
              >
                {copyingInvite ? "Creating link…" : "Copy invitation link"}
              </Button>
            </div>
          </div>
        )}

        {/* Contract Lifecycle Stepper */}
        <div className="contract-page p-5 print-hidden">
          <div className="flex items-center justify-between gap-1">
            {[
              {
                label: "Write Terms",
                active: !bothSubmitted && !termsLocked,
                done: bothSubmitted || termsLocked,
              },
              {
                label: "Review & Accept",
                active: bothSubmitted && !termsLocked,
                done: termsLocked,
              },
              {
                label: "Sign",
                active: termsLocked && !bothSigned,
                done: bothSigned || contract.status === "completed",
              },
            ].map((step, i, arr) => (
              <div key={step.label} className="flex items-center gap-1 flex-1">
                <div
                  className={`flex-1 h-1.5 rounded-full transition-colors ${
                    step.done ? "bg-emerald-600" : step.active ? "bg-amber-600" : "bg-goldsoft"
                  }`}
                />
                <span
                  className={`text-[10px] uppercase tracking-wider whitespace-nowrap ${
                    step.done ? "text-emerald-700" : step.active ? "text-amber-700" : "text-ash2"
                  }`}
                >
                  {step.label}
                </span>
                {i < arr.length - 1 && (
                  <div
                    className={`flex-1 h-1.5 rounded-full ${step.done ? "bg-emerald-600" : "bg-goldsoft"}`}
                  />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Poster cancel notice — shown when fulfiller hasn't signed yet */}
        {isPartyA &&
          !contract.partyBSignedAt &&
          (contract.status === "draft" || contract.status === "pending_terms") && (
            <div className="contract-page p-4 print-hidden border-l-2 border-l-bad/40 bg-bad/5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-bad">
                    Waiting for {partyB.fullName || "the fulfiller"} to sign
                  </p>
                  <p className="text-xs text-ash mt-0.5">
                    You can cancel before both parties sign.
                    {!isDirect && " The need will be archived so you can edit and re-post it."}
                  </p>
                </div>
                <Button
                  onClick={() =>
                    termsLocked ? setShowRequestCancelModal(true) : setShowCancelConfirm(true)
                  }
                  variant="outline"
                  size="sm"
                  className="text-bad border-bad/30 hover:border-bad/60 hover:bg-bad/10 shrink-0"
                >
                  {termsLocked ? "Request Cancellation" : "Cancel Contract"}
                </Button>
              </div>
            </div>
          )}

        {/* Original Need Post — Collapsible */}
        <div className="contract-page p-5 print-hidden">
          <button
            onClick={() => setShowNeedDetails(!showNeedDetails)}
            className="w-full flex items-center justify-between text-left hover:bg-raise transition-colors"
          >
            <span className="text-xs font-medium uppercase tracking-wide text-ash">
              {isDirect ? "Agreement overview" : "Original need post"}
            </span>
            {showNeedDetails ? (
              <ChevronUp className="h-4 w-4 text-ash" />
            ) : (
              <ChevronDown className="h-4 w-4 text-ash" />
            )}
          </button>
          {showNeedDetails && (
            <div className="pt-4 space-y-4">
              <p className="text-sm text-parchment leading-relaxed whitespace-pre-line">
                {need.description}
              </p>
              <div className="flex items-start gap-3">
                <div className="text-sm text-parchment">
                  <span className="text-xs uppercase tracking-wide text-ash block mb-1">
                    {isDirect ? "Agreed value or consideration" : "Offering In Exchange"}
                  </span>
                  {need.offerDescription}
                </div>
              </div>
              {need.images.length > 0 && (
                <div className="flex flex-wrap gap-3">
                  {need.images.map((url, i) => (
                    <img
                      key={i}
                      src={url}
                      alt=""
                      className="h-24 w-24 object-cover border border-line"
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Parties */}
        <div className="contract-page p-6">
          <p className="contract-label mb-4">Parties to this Agreement</p>
          <div className="grid sm:grid-cols-2 gap-6">
            <PartySection
              party={contract.partyA}
              label={isDirect ? "Party A — Agreement creator" : "Party A — Need Poster"}
              isMe={isPartyA}
              businessName={
                contract.need?.postedAs === "business" ? contract.need.posterBusinessName : null
              }
            />
            <PartySection
              party={partyB}
              label={isDirect ? "Party B — Invited party" : "Party B — Fulfiller"}
              isMe={isPartyB}
            />
          </div>
        </div>

        {/* Negotiation Transcript */}
        {contract.negotiationMessages.length > 0 && (
          <div className="contract-page p-5">
            <h2 className="text-lg heading-display text-gold mb-4 flex items-center gap-2">
              <MessageSquare className="h-4 w-4" />
              Negotiation Transcript
            </h2>
            <div className="space-y-4 max-h-72 overflow-y-auto pr-2">
              {contract.negotiationMessages.map((msg, idx) => (
                <div key={idx} className="border-l-2 border-l-line pl-3">
                  <p className="text-xs text-ash">
                    {msg.senderName || "anonymous"} —{" "}
                    {new Date(msg.createdAt).toLocaleString("en-AU", {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                  <p className="text-sm text-parchment mt-1">{msg.content}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Terms Section */}
        <div className="contract-page p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-paperline pb-4">
            <h2 className="contract-heading text-xl">1. Terms of Agreement</h2>
            {termsLocked ? (
              <span className="text-xs font-medium uppercase tracking-wide text-ok flex items-center gap-1">
                <Lock className="h-3 w-3" />
                locked
              </span>
            ) : bothSubmitted ? (
              <span className="text-xs font-medium uppercase tracking-wide text-sun flex items-center gap-1">
                <Info className="h-3 w-3" />
                review phase
              </span>
            ) : (
              <span className="text-xs font-medium uppercase tracking-wide text-bad flex items-center gap-1">
                <Unlock className="h-3 w-3" />
                writing terms
              </span>
            )}
          </div>

          {/* Phase 1: Write Terms */}
          {!bothSubmitted && !termsLocked && (
            <>
              <div className="bg-paper border border-paperline rounded-sm p-4 print-hidden">
                <p className="text-sm text-linestrong font-medium mb-1">
                  Phase 1: Write Your Terms
                </p>
                <p className="text-xs text-ash">
                  Both parties must write and submit their own terms before review can begin. You
                  can edit your terms until you submit them.
                </p>
              </div>

              <div className="grid md:grid-cols-2 gap-6 print-hidden">
                {/* My Terms — Write Mode */}
                <div className="border border-paperline p-5 bg-paper">
                  <div className="flex items-center justify-between mb-4">
                    <p className="text-xs font-medium uppercase tracking-wide text-ash">
                      Your Terms
                    </p>
                    {iSubmitted && (
                      <span className="text-[10px] font-medium uppercase tracking-wide text-ok flex items-center gap-1">
                        <Check className="h-3 w-3" />
                        submitted
                      </span>
                    )}
                  </div>
                  {canEditTerms ? (
                    <>
                      <label className="flex items-center gap-2 mb-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={useMessageTerms}
                          onChange={(e) => setUseMessageTerms(e.target.checked)}
                          className="accent-sun"
                        />
                        <span className="text-sm text-linestrong">
                          use message thread as my terms
                        </span>
                      </label>
                      {useMessageTerms ? (
                        <p className="text-sm text-ash italic">
                          your terms will be derived from the message thread.
                        </p>
                      ) : (
                        <>
                          <Textarea
                            value={myTerms}
                            onChange={(e) => setMyTerms(e.target.value)}
                            placeholder="scope, timing, payment or exchange details, pickup, revisions — or tap a clause below to start"
                            rows={4}
                            className="bg-paper border-paperline text-paperink placeholder:text-paperlabel"
                          />
                          {/* Click-to-insert clause starters */}
                          <div className="mt-3 space-y-2">
                            {CLAUSE_PRESETS.map((preset) => (
                              <div key={preset.group}>
                                <p className="text-[10px] font-medium uppercase tracking-wide text-paperlabel mb-1">
                                  {preset.group}
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {preset.clauses.map((clause) => (
                                    <button
                                      key={clause}
                                      type="button"
                                      onClick={() =>
                                        setMyTerms((prev) => appendClause(prev, clause))
                                      }
                                      className="rounded border border-paperline bg-paperbg/60 px-2 py-1 text-left text-[11px] leading-snug text-paperhead transition-colors hover:border-paperlabel hover:bg-paperbg"
                                    >
                                      + {clause}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            ))}
                            <p className="text-[10px] italic text-paperlabel">
                              Tap to insert — replace anything in [brackets] with your details.
                            </p>
                          </div>
                        </>
                      )}
                      <div className="flex flex-wrap gap-2 mt-3">
                        <div className="w-full">
                          <ActionProgress
                            active={savingTerms}
                            stages={["Saving your terms", "Recording the change"]}
                            className="mb-2"
                          />
                        </div>
                        <Button
                          onClick={saveTerms}
                          disabled={savingTerms}
                          size="sm"
                          className="flex-1 sm:flex-none"
                        >
                          {savingTerms ? "Saving..." : "Save Terms"}
                        </Button>
                        <Button
                          onClick={submitTerms}
                          disabled={submittingTerms || (!useMessageTerms && !myTerms.trim())}
                          className="bg-bad hover:bg-bad text-white border-bad shadow-lg shadow-bad/30 font-semibold px-4 flex-1 sm:flex-none"
                        >
                          <Send className="h-4 w-4 mr-2 shrink-0" />
                          {submittingTerms ? "Submitting..." : "Submit for Review"}
                        </Button>
                      </div>
                    </>
                  ) : (
                    <>
                      {(
                        isPartyA ? contract.partyAUseMessageTerms : contract.partyBUseMessageTerms
                      ) ? (
                        <p className="text-sm text-ash italic">using message thread as terms</p>
                      ) : (
                        <p className="text-sm text-parchment whitespace-pre-line">
                          {myTerms || "no terms provided."}
                        </p>
                      )}
                      <p className="text-xs text-ash mt-3 italic">
                        your terms have been submitted and cannot be edited until the other party
                        submits theirs or terms are rejected.
                      </p>
                    </>
                  )}
                </div>

                {/* Their Terms — Write Mode (waiting) */}
                <div className="border border-paperline p-5 bg-paper">
                  <div className="flex items-center justify-between mb-4">
                    <p className="text-xs font-medium uppercase tracking-wide text-ash">
                      {otherParty.fullName || "Other Party"}&apos;s Terms
                    </p>
                    {(isPartyA ? bSubmitted : aSubmitted) ? (
                      <span className="text-[10px] font-medium uppercase tracking-wide text-ok flex items-center gap-1">
                        <Check className="h-3 w-3" />
                        submitted
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium uppercase tracking-wide text-bad">
                        waiting...
                      </span>
                    )}
                  </div>
                  {(isPartyA ? bSubmitted : aSubmitted) ? (
                    theyUseMessageTerms ? (
                      <p className="text-sm text-ash italic">
                        {otherParty.fullName || "the other party"} is using the message thread as
                        their terms.
                      </p>
                    ) : (
                      <p className="text-sm text-parchment whitespace-pre-line">
                        {theirTerms || "no terms provided."}
                      </p>
                    )
                  ) : (
                    <p className="text-sm text-ash italic">
                      waiting for {otherParty.fullName || "the other party"} to submit their
                      terms...
                    </p>
                  )}
                </div>
              </div>
            </>
          )}

          {/* Phase 2: Review & Accept */}
          {(bothSubmitted || termsLocked) && (
            <>
              {!termsLocked && (
                <div className="bg-paper border border-paperline rounded-sm p-4 print-hidden">
                  <p className="text-sm text-linestrong font-medium mb-1">
                    Phase 2: Review & Accept
                  </p>
                  <p className="text-xs text-ash">
                    Both parties have submitted their terms. Review them carefully before accepting.
                    Once both parties accept, terms will be locked and the contract moves to
                    signing.
                  </p>
                </div>
              )}

              {/* Both parties' terms side by side — readonly */}
              <div className="grid md:grid-cols-2 gap-6">
                <div className="border border-paperline p-5 bg-paper">
                  <p className="text-xs font-medium uppercase tracking-wide text-ash mb-3">
                    {contract.partyA.fullName || "Party A"}&apos;s Terms
                  </p>
                  {contract.partyAUseMessageTerms ? (
                    <p className="text-sm text-ash italic">using message thread as terms</p>
                  ) : (
                    <p className="text-sm text-paperink whitespace-pre-line leading-relaxed">
                      {contract.partyATerms || "no terms provided."}
                    </p>
                  )}
                </div>
                <div className="border border-paperline p-5 bg-paper">
                  <p className="text-xs font-medium uppercase tracking-wide text-ash mb-3">
                    {partyB.fullName || "Party B"}&apos;s Terms
                  </p>
                  {contract.partyBUseMessageTerms ? (
                    <p className="text-sm text-ash italic">using message thread as terms</p>
                  ) : (
                    <p className="text-sm text-paperink whitespace-pre-line leading-relaxed">
                      {contract.partyBTerms || "no terms provided."}
                    </p>
                  )}
                </div>
              </div>

              {/* Agreement status + Accept button */}
              {!termsLocked && (
                <div className="border border-paperline p-5 bg-paper print-hidden">
                  <p className="text-xs font-medium uppercase tracking-wide text-ash mb-4">
                    Acceptance Status
                  </p>
                  <div className="space-y-3">
                    <AgreementRow name={contract.partyA.fullName} agreed={aAgreed} />
                    <AgreementRow name={partyB.fullName} agreed={bAgreed} />
                  </div>
                  {!iAgreed && (
                    <div className="mt-5 space-y-3">
                      <Button
                        onClick={agreeToTerms}
                        disabled={agreeing}
                        className="w-full"
                        style={{
                          background: "#1a0f08",
                          color: "#f5e6c8",
                          border: "1px solid #2c1810",
                        }}
                      >
                        <Check className="h-4 w-4 mr-2" />
                        {agreeing ? "Accepting..." : "I Accept These Terms"}
                      </Button>
                      <p className="text-center text-xs text-ash">
                        By clicking accept, you agree to be bound by both parties&apos; terms as
                        shown above.
                      </p>
                    </div>
                  )}
                  {iAgreed && !termsLocked && (
                    <div className="mt-5 text-center">
                      <p className="text-sm text-linestrong font-medium">
                        You have accepted these terms
                      </p>
                      <p className="text-xs text-ash mt-1">
                        waiting for the other party to accept...
                      </p>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* PDF Section */}
        {termsLocked && (
          <div className="contract-page p-5 print-hidden">
            <h2 className="text-lg heading-display text-gold mb-4 flex items-center gap-2">
              <FileText className="h-4 w-4" />
              Contract Document
            </h2>
            {contract.pdfUrl ? (
              <div className="space-y-3">
                <p className="text-sm text-ok">contract pdf generated and ready for signing</p>
                <Button size="sm" variant="mercury" asChild>
                  <a href={contract.pdfUrl} target="_blank" rel="noopener noreferrer">
                    <FileText className="h-3.5 w-3.5 mr-2" />
                    Download PDF
                  </a>
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-parchment">
                  terms are locked. generate the contract document to proceed.
                </p>
                <Button size="sm" onClick={generatePdf} disabled={generatingPdf}>
                  {generatingPdf ? "generating..." : "Generate Contract PDF"}
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Signatures */}
        {termsLocked && (
          <div className="contract-page p-6">
            <h2 className="contract-heading text-xl mb-4 border-b border-paperline pb-2">
              2. Digital Signatures
            </h2>
            <div className="space-y-4">
              <SignatureRow
                name={contract.partyA.fullName}
                signed={!!contract.partyASignedAt}
                signedAt={contract.partyASignedAt}
                signatureText={contract.partyASignature}
              />
              <div className="border-t border-line" />
              <SignatureRow
                name={partyB.fullName}
                signed={!!contract.partyBSignedAt}
                signedAt={contract.partyBSignedAt}
                signatureText={contract.partyBSignature}
              />
              {canSign && (
                <Button onClick={() => setShowSignModal(true)} className="w-full mt-4">
                  <FileText className="h-3.5 w-3.5 mr-2" />
                  Sign Contract
                </Button>
              )}
              {iSigned && !bothSigned && (
                <div className="space-y-3 mt-4">
                  <p className="text-center text-sm text-ash">
                    waiting for {otherParty.fullName || "the other party"} to sign...
                  </p>
                  <Button
                    onClick={remindToSign}
                    disabled={reminding}
                    variant="mercury"
                    className="w-full"
                  >
                    {reminding ? "sending reminder..." : "Remind to Sign"}
                  </Button>
                </div>
              )}
              {bothSigned && contract.status !== "completed" && contract.status !== "cancelled" && (
                <p className="text-center text-sm text-quint mt-4">
                  contract is active — both parties have digitally signed
                </p>
              )}
              {contract.status === "completed" && (
                <p className="text-center text-sm text-ok mt-4">
                  contract complete — both parties fulfilled their obligations
                </p>
              )}
            </div>
          </div>
        )}

        {/* Active / Completion */}
        {(contract.status === "active" || contract.status === "pending_completion") && (
          <div className="contract-page p-5 print-hidden">
            <h2 className="text-lg heading-display text-gold mb-4">Completion</h2>
            <div className="space-y-0">
              <div className="flex items-center justify-between py-3">
                <span className="text-sm text-parchment">
                  {contract.partyA.fullName || "party_a"}
                </span>
                {contract.aMarkedComplete ? (
                  <Badge variant="success">done</Badge>
                ) : (
                  <span className="text-xs text-ash uppercase tracking-wide">pending</span>
                )}
              </div>
              <div className="border-t border-line" />
              <div className="flex items-center justify-between py-3">
                <span className="text-sm text-parchment">{partyB.fullName || "party_b"}</span>
                {contract.bMarkedComplete ? (
                  <Badge variant="success">done</Badge>
                ) : (
                  <span className="text-xs text-ash uppercase tracking-wide">pending</span>
                )}
              </div>
            </div>
            {!iMarkedComplete && (
              <Button onClick={() => setShowCompleteConfirm(true)} className="w-full mt-4">
                Mark Complete
              </Button>
            )}
            {iMarkedComplete && !otherMarkedComplete && (
              <p className="text-center text-sm text-ash mt-4">waiting for the other party...</p>
            )}
            {iMarkedComplete && otherMarkedComplete && (
              <p className="text-center text-sm text-ok mt-4">contract complete</p>
            )}
          </div>
        )}

        {/* Messages */}
        <div className="contract-page p-5 print-hidden">
          <h2 className="text-lg heading-display text-gold mb-2">Messages</h2>
          <p className="text-xs text-ash mb-4">
            messages in this thread are part of the contract record.
            {(contract.status === "completed" || contract.status === "cancelled") && (
              <span className="text-sun ml-1">(read-only)</span>
            )}
          </p>
          <div className="space-y-4 max-h-96 overflow-y-auto pr-2">
            {contract.messages.length === 0 && (
              <p className="text-sm text-ash text-center py-4">no messages yet</p>
            )}
            {contract.messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 ${msg.sender.id === profileId ? "flex-row-reverse" : ""}`}
              >
                <Avatar src={msg.sender.avatarUrl} name={msg.sender.fullName} size="sm" />
                <div
                  className={`max-w-lg px-4 py-2.5 text-sm ${
                    msg.sender.id === profileId
                      ? "bg-raise text-gold border-l-2 border-l-sun"
                      : "bg-surface text-parchment border border-line"
                  }`}
                >
                  <p>{msg.content}</p>
                  <p className="text-xs text-ash mt-1">
                    {new Date(msg.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>
          {!awaitingInvite &&
            contract.status !== "completed" &&
            contract.status !== "cancelled" && (
              <form onSubmit={sendMessage} className="mt-4 flex gap-2">
                <Input
                  placeholder="type a message..."
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                  disabled={sendingMsg}
                  className="bg-paper border-paperline text-paperink placeholder:text-ash2"
                />
                <Button type="submit" size="icon" disabled={sendingMsg}>
                  <Send className="h-4 w-4" />
                </Button>
              </form>
            )}
        </div>

        {/* Reviews */}
        {contract.status === "completed" && (
          <div className="contract-page p-5 print-hidden">
            <h2 className="text-lg heading-display text-gold mb-4">Reviews</h2>
            <div className="space-y-6">
              {!hasReviewed && (
                <div className="space-y-4">
                  {/* Rating Guidance */}
                  <div className="vessel-lit p-5">
                    <div className="flex items-center gap-2 mb-2">
                      <Info className="h-4 w-4 text-sun" />
                      <p className="text-sm font-medium text-gold">Rating Guide</p>
                    </div>
                    <p className="text-sm text-parchment mb-2">
                      Default excellence. Unless there was a significant problem, keep it at 10.
                      Constructive feedback is more valuable than a low score.
                    </p>
                    <div className="text-xs text-ash space-y-1">
                      <p>• 10: default — everything went well, no change needed</p>
                      <p>• 8-9: good — minor suggestions go in private feedback</p>
                      <p>• 5-7: average — explain what was missing in your review</p>
                      <p>• 1-4: poor — only for significant problems</p>
                    </div>
                  </div>

                  <p className="text-sm text-parchment">
                    rate {otherParty.fullName || "the other party"}
                  </p>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min={1}
                      max={10}
                      value={rating}
                      onChange={(e) => setRating(parseInt(e.target.value))}
                      className={`flex-1 transition-all duration-300 ${rating === 10 ? "accent-ok" : "accent-sun"}`}
                    />
                    <span
                      className={`text-lg font-bold w-12 text-center transition-colors duration-300 ${rating === 10 ? "text-ok" : "text-gold"}`}
                    >
                      {rating}
                    </span>
                  </div>

                  <div className="space-y-2">
                    <Label>Public Review (shown on their profile)</Label>
                    <Textarea
                      placeholder="share your experience publicly..."
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      rows={3}
                      className="bg-paper border-paperline text-paperink placeholder:text-ash2"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>
                      Private Feedback (only visible to {otherParty.fullName || "them"}, not on
                      their public profile)
                    </Label>
                    <Textarea
                      placeholder="share constructive criticism privately..."
                      value={privateFeedback}
                      onChange={(e) => setPrivateFeedback(e.target.value)}
                      rows={3}
                      className="bg-paper border-paperline text-paperink placeholder:text-ash2"
                    />
                  </div>

                  <Button onClick={submitReview} disabled={submittingReview} className="w-full">
                    {submittingReview ? "Submitting..." : "Submit Review"}
                  </Button>
                </div>
              )}
              {hasReviewed && (
                <p className="text-center text-sm text-ash">you have submitted your review</p>
              )}
              {otherReview && (
                <div className="vessel p-4 mt-4">
                  <p className="text-xs text-ash uppercase tracking-wide mb-2">
                    {otherParty.fullName || "the other party"} reviewed you
                  </p>
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-lg font-bold text-sun">{otherReview.rating}</span>
                    <span className="text-xs text-ash">/ 10</span>
                  </div>
                  {otherReview.comment && (
                    <p className="text-sm text-parchment">{otherReview.comment}</p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Dispute status — always visible while the contract is live */}
        {contract.status !== "cancelled" && contract.status !== "completed" && (
          <div className="contract-page p-4 print-hidden border-l-2 border-l-line">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-ash">
                  Dispute status
                </p>
                <p className="mt-1 text-sm text-parchment">{disputeSummary}</p>
              </div>
              <Link
                href="/dashboard?tab=support#disputes"
                className="shrink-0 text-xs font-medium text-sun hover:underline"
              >
                How disputes work →
              </Link>
            </div>
          </div>
        )}

        {/* Cancellation UI */}
        {contract.status !== "cancelled" && contract.status !== "completed" && !cancelAgreed && (
          <div className="space-y-4 py-8">
            {/* Escalated banner */}
            {cancelEscalated && (
              <div className="contract-page p-4 border-l-2 border-l-amber-500 bg-amber-500/5">
                <p className="text-sm font-medium text-amber-500">Escalated to admin</p>
                <p className="text-xs text-ash mt-1">
                  This cancellation request has been escalated to an admin for review.
                </p>
              </div>
            )}

            {/* Pending request — requester view */}
            {cancelPending && isCancelRequester && (
              <div className="contract-page p-4 border-l-2 border-l-amber-500 bg-amber-500/5">
                <p className="text-sm font-medium text-amber-500">Cancellation requested</p>
                <p className="text-xs text-ash mt-1">
                  Waiting for {otherParty.fullName || "the other party"} to respond.
                </p>
              </div>
            )}

            {/* Pending request — other party view */}
            {cancelPending && !isCancelRequester && (
              <div className="contract-page p-4 border-l-2 border-l-bad bg-bad/5">
                <p className="text-sm font-medium text-bad">
                  {contract.cancelRequestedById === contract.partyA.id
                    ? contract.partyA.fullName || "The poster"
                    : partyB.fullName || "The fulfiller"}{" "}
                  requested to cancel this contract
                </p>
                {contract.cancelReason && (
                  <p className="text-xs text-ash mt-1">Reason: {contract.cancelReason}</p>
                )}
                <div className="flex gap-2 mt-3">
                  <Button
                    onClick={() => setShowRespondCancelModal(true)}
                    variant="outline"
                    size="sm"
                    className="text-bad border-bad/30"
                  >
                    Respond
                  </Button>
                </div>
              </div>
            )}

            {/* Declined — requester view */}
            {cancelDeclined && isCancelRequester && (
              <div className="contract-page p-4 border-l-2 border-l-bad bg-bad/5">
                <p className="text-sm font-medium text-bad">
                  {otherParty.fullName || "The other party"} declined your cancellation request
                </p>
                <p className="text-xs text-ash mt-1">
                  The contract will continue. You can escalate to an admin for review.
                </p>
                <Button
                  onClick={escalateCancel}
                  disabled={escalating}
                  variant="ghost"
                  size="sm"
                  className="text-bad mt-2"
                >
                  {escalating ? "Escalating..." : "Escalate to Admin"}
                </Button>
              </div>
            )}

            {/* No pending request — show action button */}
            {!cancelPending && !cancelDeclined && !cancelEscalated && (
              <div className="text-center">
                {!termsLocked &&
                (contract.status === "draft" || contract.status === "pending_terms") ? (
                  <Button
                    onClick={() => setShowCancelConfirm(true)}
                    variant="ghost"
                    className="text-bad"
                  >
                    Cancel Contract
                  </Button>
                ) : (
                  <Button
                    onClick={() => setShowRequestCancelModal(true)}
                    variant="ghost"
                    className="text-bad"
                  >
                    Request Cancellation
                  </Button>
                )}
              </div>
            )}
          </div>
        )}

        {/* How disputes work — the full process, collapsed by default */}
        <details className="contract-page vessel rounded-lg p-5 print-hidden group">
          <summary className="flex cursor-pointer list-none items-center justify-between">
            <span>
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-mercury">
                Disputes
              </span>
              <span className="ml-2 text-xs text-ash">
                How disputes work — the 4-step process if this contract goes wrong
              </span>
            </span>
            <span className="text-xs text-ash transition-transform group-open:rotate-180">▾</span>
          </summary>
          <div className="mt-4">
            <HowDisputesWork />
          </div>
        </details>

        {/* Confirmation Dialogs */}
        {showCancelConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
            <div className="bg-surface border border-line p-6 rounded-md max-w-sm w-full mx-4">
              <p className="text-sm text-gold mb-4">
                Cancel this contract?
                {!isDirect && " The need will be archived so you can edit and re-post it later."}
              </p>
              <div className="flex gap-3">
                <Button
                  onClick={cancelContract}
                  disabled={cancelling}
                  variant="ghost"
                  className="flex-1 text-bad"
                >
                  {cancelling ? "Cancelling..." : "Yes, Cancel"}
                </Button>
                <Button
                  onClick={() => setShowCancelConfirm(false)}
                  variant="secondary"
                  className="flex-1"
                >
                  Keep Contract
                </Button>
              </div>
            </div>
          </div>
        )}
        {showCompleteConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
            <div className="bg-surface border border-line p-6 rounded-md max-w-sm w-full mx-4">
              <p className="text-sm text-gold mb-4">
                Are you sure both parties have fulfilled their obligations?
              </p>
              <ActionProgress
                active={completing}
                stages={["Marking the work complete", "Recording completion", "Opening reviews"]}
                className="mb-3"
              />
              <div className="flex gap-3">
                <Button
                  onClick={markComplete}
                  disabled={completing}
                  variant="secondary"
                  className="flex-1"
                >
                  {completing ? "Marking..." : "Yes, Complete"}
                </Button>
                <Button
                  onClick={() => setShowCompleteConfirm(false)}
                  variant="outline"
                  className="flex-1"
                >
                  Not Yet
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Request Cancellation Modal */}
        {showRequestCancelModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
            <div className="bg-surface border border-line p-6 rounded-md max-w-sm w-full mx-4">
              <p className="text-sm text-gold mb-2">Request Cancellation</p>
              <p className="text-xs text-ash mb-4">
                The other party must agree to cancel this contract. You can optionally provide a
                reason.
              </p>
              <Textarea
                placeholder="Reason for cancellation (optional)..."
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                rows={3}
                className="bg-inset border-line text-gold placeholder:text-ash mb-4"
              />
              <div className="flex gap-3">
                <Button
                  onClick={requestCancel}
                  disabled={requestingCancel}
                  variant="ghost"
                  className="flex-1 text-bad"
                >
                  {requestingCancel ? "Requesting..." : "Request Cancellation"}
                </Button>
                <Button
                  onClick={() => {
                    setShowRequestCancelModal(false);
                    setCancelReason("");
                  }}
                  variant="secondary"
                  className="flex-1"
                >
                  Back
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Respond Cancellation Modal */}
        {showRespondCancelModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
            <div className="bg-surface border border-line p-6 rounded-md max-w-sm w-full mx-4">
              <p className="text-sm text-gold mb-2">Respond to Cancellation Request</p>
              <p className="text-xs text-ash mb-4">
                {contract?.cancelRequestedById === contract?.partyA.id
                  ? contract?.partyA.fullName || "The poster"
                  : partyB.fullName || "The fulfiller"}{" "}
                requested to cancel this contract.
                {contract?.cancelReason && ` Reason: "${contract.cancelReason}"`}
              </p>
              <div className="flex gap-3">
                <Button
                  onClick={() => respondCancel(true)}
                  disabled={respondingCancel}
                  variant="ghost"
                  className="flex-1 text-bad"
                >
                  {respondingCancel ? "Processing..." : "Agree to Cancel"}
                </Button>
                <Button
                  onClick={() => respondCancel(false)}
                  disabled={respondingCancel}
                  variant="secondary"
                  className="flex-1"
                >
                  Decline
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Signature Modal */}
        {showSignModal && contract && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70">
            <div className="bg-paperbg border border-paperline p-6 rounded-sm max-w-md w-full mx-4 shadow-2xl">
              <div className="text-center mb-5">
                <div className="contract-seal text-lg mb-2">Antidosis</div>
                <h3 className="contract-heading text-xl text-paperhead">Digital Signature</h3>
                <p className="text-xs text-linestrong mt-1">
                  Sign to record your acceptance of this agreement
                </p>
              </div>

              <div className="bg-paper border border-paperline p-3 mb-4 text-xs text-linestrong">
                <p className="font-medium mb-1">Contract Summary:</p>
                <p>
                  <strong>{isDirect ? "Agreement" : "Need"}:</strong> {need.title}
                </p>
                <p>
                  <strong>Party A:</strong> {contract.partyA.fullName}
                </p>
                <p>
                  <strong>Party B:</strong> {partyB.fullName}
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <Label className="text-xs text-linestrong uppercase tracking-wider mb-1.5 block">
                    Type your full name as your signature
                  </Label>
                  <Input
                    value={signatureInput}
                    onChange={(e) => setSignatureInput(e.target.value)}
                    placeholder={`e.g. ${isPartyA ? contract.partyA.fullName : partyB.fullName}`}
                    className="bg-paper border-paperline text-paperink placeholder:text-ash2"
                  />
                </div>

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agreedToTermsCheck}
                    onChange={(e) => setAgreedToTermsCheck(e.target.checked)}
                    className="accent-sun mt-0.5"
                  />
                  <span className="text-xs text-linestrong leading-relaxed">
                    I have read and understood the terms of this contract. I agree to be legally
                    bound by both parties&apos; terms as shown above. I intend this typed name to
                    record my electronic signature under applicable electronic-transactions law.
                  </span>
                </label>
              </div>

              <div className="flex gap-3 mt-5">
                <div className="flex-1">
                  <ActionProgress
                    active={signing}
                    stages={[
                      "Recording your signature",
                      "Sealing the contract",
                      "Notifying the other party",
                    ]}
                    className="mb-2"
                  />
                  <Button
                    onClick={() => signContract(signatureInput.trim())}
                    disabled={signing || !signatureInput.trim() || !agreedToTermsCheck}
                    className="w-full"
                    style={{ background: "#1a0f08", color: "#f5e6c8", border: "1px solid #2c1810" }}
                  >
                    {signing ? "Signing..." : "Sign Contract"}
                  </Button>
                </div>
                <Button
                  onClick={() => {
                    setShowSignModal(false);
                    setSignatureInput("");
                    setAgreedToTermsCheck(false);
                  }}
                  variant="outline"
                  className="flex-1 border-paperline text-linestrong hover:bg-paper"
                >
                  Cancel
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function PartySection({
  party,
  label,
  isMe,
  businessName,
}: {
  party: ContractData["partyA"];
  label: string;
  isMe: boolean;
  /** Set when the need was posted as a business — the contracting entity is
   *  the business (snapshotted at post time), with the person named under it. */
  businessName?: string | null;
}) {
  const entityName = businessName || party.fullName || "anonymous";
  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <span className="contract-label">{label}</span>
        {isMe && (
          <span className="text-[10px] font-medium uppercase tracking-wider text-ash2">you</span>
        )}
      </div>
      <div className="flex items-center gap-3">
        <Link href={`/profile/${party.id}`} className="print-hidden">
          <Avatar src={party.avatarUrl} name={party.fullName} size="md" />
        </Link>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Link
              href={`/profile/${party.id}`}
              className="text-base font-semibold truncate text-paperhead hover:text-linestrong transition-colors print:hidden"
            >
              {entityName}
            </Link>
            <span className="text-base font-semibold text-paperhead hidden print:inline">
              {entityName}
            </span>
            {businessName && (
              <span className="rounded-sm border border-linestrong/40 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wider text-linestrong">
                Business
              </span>
            )}
            {party.isVerified && <Shield className="h-3.5 w-3.5 text-emerald-600" />}
          </div>
          {businessName && party.fullName && (
            <p className="text-xs text-linestrong mt-0.5">represented by {party.fullName}</p>
          )}
          <div className="text-sm text-linestrong mt-0.5">
            {party.ratingCount > 0 && <span>{party.ratingAvg.toFixed(1)} ★</span>}
            {party.locationName && <span className="ml-2">{party.locationName}</span>}
          </div>
        </div>
      </div>
      {party.skills.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-3">
          {party.skills.map((skill) => (
            <span
              key={skill.id}
              className="px-2 py-0.5 text-xs font-medium uppercase tracking-wide border border-faint text-linestrong"
            >
              {skill.name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function SignatureRow({
  name,
  signed,
  signedAt,
  signatureText,
}: {
  name: string | null;
  signed: boolean;
  signedAt?: string | null;
  signatureText?: string | null;
}) {
  return (
    <div className="py-4">
      <div className="flex items-center justify-between mb-2">
        <span className="contract-body font-semibold">{name || "anonymous"}</span>
        {signed ? (
          <Badge variant="success" className="gap-1 print-hidden">
            <Check className="h-3 w-3" />
            signed
          </Badge>
        ) : (
          <span className="text-xs text-ash2 uppercase tracking-wide print-hidden">pending</span>
        )}
      </div>
      {signed && signedAt && (
        <p className="text-xs text-linestrong mb-2 print-hidden">
          digitally signed on{" "}
          {new Date(signedAt).toLocaleString("en-AU", {
            day: "numeric",
            month: "long",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </p>
      )}
      <div className="signature-line" />
      {signed && signatureText ? (
        <p
          className="text-sm text-paperink mt-1 font-serif italic"
          style={{ fontFamily: "'Georgia', serif" }}
        >
          {signatureText}
        </p>
      ) : (
        <p className="text-[10px] text-ash2 mt-1 uppercase tracking-wider">Signature</p>
      )}
    </div>
  );
}

function AgreementRow({ name, agreed }: { name: string | null; agreed: boolean }) {
  return (
    <div className="flex items-center justify-between py-2">
      <span className="contract-body font-medium">{name || "anonymous"}</span>
      {agreed ? (
        <div className="flex items-center gap-2">
          <div className="h-2 w-2 rounded-full bg-emerald-600" />
          <Badge variant="success" className="gap-1 print-hidden">
            <Check className="h-3 w-3" />
            agreed
          </Badge>
          <span className="text-xs text-emerald-700 uppercase tracking-wide hidden print:inline">
            agreed
          </span>
        </div>
      ) : (
        <div className="flex items-center gap-2 print-hidden">
          <div className="h-2 w-2 rounded-full bg-ash2" />
          <span className="text-xs text-ash2 uppercase tracking-wide">pending agreement</span>
        </div>
      )}
    </div>
  );
}
