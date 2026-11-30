import { ArrowUpCircle, CheckCircle2, MessageSquare, Scale, XCircle } from "lucide-react";

/**
 * The plain-English dispute process, shared by the dashboard support panel
 * (full section) and contract pages (linked / collapsible). Wording is
 * deliberately honest: a review target, not a service-level promise.
 */
export function HowDisputesWork() {
  return (
    <section
      id="disputes"
      aria-label="How disputes work"
      className="vessel rounded-lg border-line/60 bg-surface/30 p-4 sm:p-6"
    >
      <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-mercury">
        Trust &amp; safety
      </p>
      <h2 className="heading-display mt-1 text-xl text-gold">How disputes work</h2>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-ash">
        Most exchanges never need this — but if a contract goes wrong, there is a clear path, and
        every step is recorded on the contract with a timestamp. Nothing depends on who remembers
        what.
      </p>

      <ol className="mt-5 space-y-4">
        <li className="flex items-start gap-3">
          <MessageSquare className="mt-0.5 h-5 w-5 shrink-0 text-mercury" />
          <div>
            <p className="text-sm font-medium text-gold">1. Talk it out in the contract messages</p>
            <p className="mt-1 text-sm leading-relaxed text-ash">
              Use the message thread on the contract page (or the Relay). Messages are part of the
              contract record, so keep the discussion there — most disagreements end here.
            </p>
          </div>
        </li>
        <li className="flex items-start gap-3">
          <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-mercury" />
          <div>
            <p className="text-sm font-medium text-gold">
              2. Either party can request cancellation
            </p>
            <p className="mt-1 text-sm leading-relaxed text-ash">
              From the contract page (or /request-cancel in the Relay), either party can ask to
              cancel, with an optional reason. The other party can accept — the contract ends — or
              decline.
            </p>
          </div>
        </li>
        <li className="flex items-start gap-3">
          <ArrowUpCircle className="mt-0.5 h-5 w-5 shrink-0 text-mercury" />
          <div>
            <p className="text-sm font-medium text-gold">
              3. If it&apos;s declined, escalate to Antidosis
            </p>
            <p className="mt-1 text-sm leading-relaxed text-ash">
              The requester can escalate a declined cancellation for mediation. An admin reviews the
              full contract log — terms, signatures, messages and every change, all timestamped —
              and decides. We aim to review escalations within 2 business days; complex cases can
              take longer, and we&apos;ll tell you where things stand rather than leave you
              guessing.
            </p>
          </div>
        </li>
        <li className="flex items-start gap-3">
          <Scale className="mt-0.5 h-5 w-5 shrink-0 text-mercury" />
          <div>
            <p className="text-sm font-medium text-gold">4. The outcome is recorded</p>
            <p className="mt-1 text-sm leading-relaxed text-ash">
              An escalated review ends in one of three outcomes: the contract is{" "}
              <strong className="text-parchment">cancelled</strong>, marked{" "}
              <strong className="text-parchment">complete</strong> where the work was clearly done,
              or <strong className="text-parchment">left unchanged</strong>. The decision and its
              reason are written onto the contract, visible to both parties.
            </p>
          </div>
        </li>
      </ol>

      <div className="mt-5 flex items-start gap-3 rounded-md border border-line/60 bg-inset/40 p-3">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
        <p className="text-xs leading-relaxed text-ash">
          Antidosis mediation is a fair-process review of the contract record — it is not legal
          advice, arbitration or a court, and it doesn&apos;t take away any rights you have under
          Australian Consumer Law or at law.
        </p>
      </div>
    </section>
  );
}
