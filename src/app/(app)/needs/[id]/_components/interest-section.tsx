"use client";

import { Check, X, Star, Loader2, Clock, MessageSquare, Handshake, Lock } from "lucide-react";

import { ActionProgress } from "@/components/ui/action-progress";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatOfferValue, type NeedOfferLine } from "@/lib/need-offers";
import { cn } from "@/lib/utils";

import { ReviewForm } from "./review-form";

interface MyAcceptance {
  id: string;
  status: string;
  message: string | null;
  posterMarkedComplete: boolean;
  fulfillerMarkedComplete: boolean;
}

interface InterestSectionProps {
  canExpressInterest: boolean;
  hasOffered: boolean;
  profileId: string | null;
  myAcceptance: MyAcceptance | undefined;
  needStatus: string;
  needRequiresContract: boolean;
  posterId: string;
  /** Derived offer lines — a multi-line need asks the fulfiller which lines they take. */
  offerLines: NeedOfferLine[];
  /** Offers v2: "pick_one" (one line per person) or "combine" (several allowed). */
  offerSelection: string | null;
  selectedOffers: number[];
  onToggleOffer: (index: number) => void;
  showInterestForm: boolean;
  onToggleInterestForm: () => void;
  offerMessage: string;
  onOfferMessageChange: (value: string) => void;
  submittingOffer: boolean;
  onSubmitOffer: (e: React.FormEvent) => void;
  markingComplete: boolean;
  onMarkComplete: (id: string) => void;
  showReviewForm: boolean;
  onShowReviewForm: () => void;
  onHideReviewForm: () => void;
  reviewRating: number;
  reviewComment: string;
  reviewPrivateFeedback: string;
  submittingReview: boolean;
  onReviewRatingChange: (r: number) => void;
  onReviewCommentChange: (c: string) => void;
  onReviewPrivateFeedbackChange: (p: string) => void;
  onSubmitReview: (acceptanceId: string, receiverId: string) => void;
  onScrollToMessages: () => void;
  onAuthRequired: (register?: boolean) => void;
}

export function InterestSection({
  canExpressInterest,
  hasOffered,
  profileId,
  myAcceptance,
  needStatus,
  needRequiresContract,
  posterId,
  offerLines,
  offerSelection,
  selectedOffers,
  onToggleOffer,
  showInterestForm,
  onToggleInterestForm,
  offerMessage,
  onOfferMessageChange,
  submittingOffer,
  onSubmitOffer,
  markingComplete,
  onMarkComplete,
  showReviewForm,
  onShowReviewForm,
  onHideReviewForm,
  reviewRating,
  reviewComment,
  reviewPrivateFeedback,
  submittingReview,
  onReviewRatingChange,
  onReviewCommentChange,
  onReviewPrivateFeedbackChange,
  onSubmitReview,
  onScrollToMessages,
  onAuthRequired,
}: InterestSectionProps) {
  return (
    <div className="space-y-4 mb-6">
      {/* Action bar — non-poster only */}
      {canExpressInterest && !hasOffered && (
        <div className="flex flex-wrap gap-2">
          {profileId ? (
            <>
              <Button variant="default" size="sm" onClick={onToggleInterestForm}>
                <Handshake className="h-4 w-4 mr-1.5" />
                {showInterestForm ? "Cancel" : "Express Interest"}
              </Button>
              <Button variant="secondary" size="sm" onClick={onScrollToMessages}>
                <MessageSquare className="h-4 w-4 mr-1.5" />
                Message
              </Button>
            </>
          ) : (
            <Button variant="default" size="sm" onClick={() => onAuthRequired(false)}>
              <Lock className="h-4 w-4 mr-1.5" />
              Log in to Interact
            </Button>
          )}
        </div>
      )}

      {/* Interest form — non-poster only */}
      {canExpressInterest && showInterestForm && profileId && !hasOffered && (
        <div className="vessel p-4">
          <p className="text-xs text-ash mb-3">
            tell the poster why you are a good fit. you can also message them below to ask questions
            first.
          </p>
          <form onSubmit={onSubmitOffer} className="space-y-3">
            {offerLines.length > 1 && offerSelection !== "bundle" && (
              <div>
                <p className="text-xs text-ash mb-2">
                  {offerSelection === "pick_one_or_all" || offerSelection === "combine"
                    ? "Which are you taking — one offer, or the whole bundle?"
                    : "Which offer are you taking?"}
                </p>
                <div className="space-y-1.5">
                  {offerLines.map((line, i) => {
                    const selected =
                      offerSelection === "pick_one_or_all" || offerSelection === "combine"
                        ? selectedOffers.length === 1 && selectedOffers[0] === i
                        : selectedOffers.includes(i);
                    return (
                      <label
                        key={i}
                        className={cn(
                          "flex items-center gap-2 border rounded px-3 py-2 cursor-pointer text-sm transition-colors",
                          selected
                            ? "border-sun/50 bg-raise"
                            : "border-line bg-raise/50 hover:border-ash"
                        )}
                      >
                        <input
                          type="radio"
                          name="offer-index"
                          checked={selected}
                          onChange={() => onToggleOffer(i)}
                          className="accent-sun"
                        />
                        <span className="text-parchment">{line.description}</span>
                        {formatOfferValue(line) && (
                          <span className="text-xs text-ash">{formatOfferValue(line)}</span>
                        )}
                      </label>
                    );
                  })}
                  {(offerSelection === "pick_one_or_all" || offerSelection === "combine") && (
                    <label
                      className={cn(
                        "flex items-center gap-2 border rounded px-3 py-2 cursor-pointer text-sm transition-colors",
                        selectedOffers.length > 1
                          ? "border-sun/50 bg-raise"
                          : "border-line bg-raise/50 hover:border-ash"
                      )}
                    >
                      <input
                        type="radio"
                        name="offer-index"
                        checked={selectedOffers.length > 1}
                        onChange={() => onToggleOffer(-1)}
                        className="accent-sun"
                      />
                      <span className="font-medium text-gold">All of them — the full bundle</span>
                    </label>
                  )}
                </div>
              </div>
            )}
            {offerLines.length > 1 && offerSelection === "bundle" && (
              <p className="text-xs leading-relaxed text-magenta">
                This deal includes every offer listed — all {offerLines.length} of them. Nothing to
                pick.
              </p>
            )}
            <div>
              <Textarea
                placeholder="introduce yourself..."
                value={offerMessage}
                onChange={(e) => onOfferMessageChange(e.target.value)}
                rows={3}
                className="text-sm"
                maxLength={1000}
              />
              <p className="text-xs text-ash mt-1 text-right">{offerMessage.length}/1000</p>
            </div>
            <ActionProgress
              active={submittingOffer}
              stages={["Sending your interest", "Notifying the poster"]}
              className="mb-2"
            />
            <Button type="submit" variant="default" size="sm" disabled={submittingOffer}>
              {submittingOffer ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  submitting...
                </>
              ) : (
                "Submit Interest"
              )}
            </Button>
          </form>
        </div>
      )}

      {/* Interest status — non-poster only */}
      {myAcceptance && (
        <div
          className={`p-3 rounded border ${
            myAcceptance.status === "accepted"
              ? "bg-ok/5 border-ok/30"
              : myAcceptance.status === "declined"
                ? "bg-bad/5 border-bad/30"
                : "bg-raise border-line"
          }`}
        >
          <div className="flex items-center gap-2">
            {myAcceptance.status === "pending" && <Clock className="h-4 w-4 text-ash" />}
            {myAcceptance.status === "accepted" && <Check className="h-4 w-4 text-ok" />}
            {myAcceptance.status === "declined" && <X className="h-4 w-4 text-bad" />}
            <p
              className={`text-sm ${
                myAcceptance.status === "accepted"
                  ? "text-ok"
                  : myAcceptance.status === "declined"
                    ? "text-bad"
                    : "text-ash"
              }`}
            >
              {myAcceptance.status === "pending" && "your interest is pending review"}
              {myAcceptance.status === "accepted" &&
                (needRequiresContract
                  ? "poster accepted — ready to form contract"
                  : needStatus === "completed"
                    ? "deal completed"
                    : myAcceptance.posterMarkedComplete && !myAcceptance.fulfillerMarkedComplete
                      ? "poster marked complete — waiting for you"
                      : !myAcceptance.posterMarkedComplete && myAcceptance.fulfillerMarkedComplete
                        ? "you marked complete — waiting for poster"
                        : "poster accepted — deal confirmed")}
              {myAcceptance.status === "declined" && "your interest was declined"}
              {myAcceptance.status === "completed" && "deal completed — thank you!"}
            </p>
          </div>
          {myAcceptance.message && (
            <div className="mt-2 bg-inset p-2.5 rounded text-xs text-parchment">
              <span className="text-ash uppercase tracking-wider text-[9px]">your intro: </span>
              {myAcceptance.message}
            </div>
          )}
          {/* Free-form mark complete — non-poster */}
          {myAcceptance.status === "accepted" &&
            !needRequiresContract &&
            needStatus === "active" && (
              <div className="mt-3">
                {!myAcceptance.fulfillerMarkedComplete ? (
                  <Button
                    size="sm"
                    variant="default"
                    className="h-7 text-xs"
                    onClick={() => onMarkComplete(myAcceptance.id)}
                    disabled={markingComplete}
                  >
                    {markingComplete ? (
                      <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                    ) : (
                      <Check className="h-3 w-3 mr-1" />
                    )}
                    Mark as complete
                  </Button>
                ) : (
                  <span className="text-xs text-ok flex items-center gap-1">
                    <Check className="h-3 w-3" /> you marked complete
                  </span>
                )}
                {myAcceptance.posterMarkedComplete && (
                  <span className="text-xs text-ok flex items-center gap-1 ml-3">
                    <Check className="h-3 w-3" /> poster marked complete
                  </span>
                )}
              </div>
            )}
          {/* Free-form review — non-poster */}
          {myAcceptance.status === "completed" && !needRequiresContract && (
            <div className="mt-3">
              {showReviewForm ? (
                <ReviewForm
                  rating={reviewRating}
                  comment={reviewComment}
                  privateFeedback={reviewPrivateFeedback}
                  submitting={submittingReview}
                  onRatingChange={onReviewRatingChange}
                  onCommentChange={onReviewCommentChange}
                  onPrivateFeedbackChange={onReviewPrivateFeedbackChange}
                  onSubmit={() => onSubmitReview(myAcceptance.id, posterId)}
                  onCancel={onHideReviewForm}
                />
              ) : (
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-7 text-xs"
                  onClick={onShowReviewForm}
                >
                  <Star className="h-3 w-3 mr-1" />
                  Leave a review
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
