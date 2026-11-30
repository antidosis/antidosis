import { Resend } from "resend";

import { prisma } from "@/lib/prisma";

const API_KEY = process.env.RESEND_API_KEY;
const isPlaceholder = !API_KEY || API_KEY.includes("placeholder") || API_KEY.includes("test");

const resend = isPlaceholder ? null : new Resend(API_KEY);

const FROM_EMAIL = "Antidosis <noreply@antidosis.com>";
const ADMIN_EMAIL = "admin@antidosis.com";
const SITE_URL = "https://antidosis.com";
const LOGO_URL = `${SITE_URL}/images/logo.png`;

const FONT = "-apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const GOLD = "#d97706";
const INK = "#18181b";
const BODY_TEXT = "#3f3f46";
const MUTED = "#71717a";

const TRUST_NOTICE =
  "Antidosis will never ask you to click a link to verify your account, enter a password, or share a code. We will never email you asking for personal details.";

const LEGAL_ENTITY = "Martin Khoury trading as antidosis · ABN 96 557 008 393";
const LEGAL_ADDRESS = "Noraville NSW, Australia";

// Resend free tier: 100 emails/day, 3,000/month
// To verify domain: add DNS records from Resend dashboard to GoDaddy
// To configure Supabase Auth SMTP: Project Settings > Auth > Email > SMTP

function appUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL || SITE_URL;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Escape then wrap in <strong> — for user-supplied names/titles in copy. */
function strong(value: string): string {
  return `<strong>${escapeHtml(value)}</strong>`;
}

function p(html: string): string {
  return `<p style="margin:0 0 16px;font-family:${FONT};font-size:15px;line-height:22px;color:${BODY_TEXT};">${html}</p>`;
}

function quote(text: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;"><tr><td style="background-color:#f4f4f5;border-left:4px solid #d4d4d8;padding:12px 16px;font-family:${FONT};font-size:14px;line-height:21px;color:${BODY_TEXT};font-style:italic;">&ldquo;${escapeHtml(text).replace(/\n/g, "<br/>")}&rdquo;</td></tr></table>`;
}

function ctaButton(label: string, url: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;"><tr><td align="center" bgcolor="${GOLD}" style="border-radius:8px;"><a href="${url}" style="display:inline-block;padding:12px 28px;font-family:${FONT};font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;">${escapeHtml(label)}</a></td></tr></table>`;
}

interface BrandedEmail {
  heading: string;
  /** Pre-built body HTML (use p()/quote()/list helpers — already escaped). */
  bodyHtml: string;
  cta?: { label: string; url: string };
}

/**
 * The one branded shell every Antidosis email uses: email-safe table layout,
 * 600px max, explicit colours so dark-mode clients render predictably, and a
 * permanent anti-phishing trust notice in every message.
 */
function renderEmail({ heading, bodyHtml, cta }: BrandedEmail): string {
  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f4f5;">
<div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(heading)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f4f5;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:100%;">
<tr><td align="center" style="background-color:#141519;border-radius:12px 12px 0 0;padding:20px 32px;">
<img src="${LOGO_URL}" width="150" alt="Antidosis" style="display:block;border:0;max-width:150px;height:auto;" />
</td></tr>
<tr><td style="background-color:${GOLD};height:4px;line-height:4px;font-size:0;">&nbsp;</td></tr>
<tr><td style="background-color:#ffffff;padding:32px;">
<h1 style="margin:0 0 16px;font-family:${FONT};font-size:22px;line-height:28px;color:${INK};">${escapeHtml(heading)}</h1>
${bodyHtml}
${cta ? ctaButton(cta.label, cta.url) : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="background-color:#fffbeb;border-left:4px solid ${GOLD};padding:12px 16px;font-family:${FONT};font-size:13px;line-height:19px;color:#78350f;"><strong>Stay safe:</strong> ${TRUST_NOTICE}</td></tr></table>
</td></tr>
<tr><td align="center" style="padding:24px 32px;">
<p style="margin:0 0 8px;font-family:${FONT};font-size:12px;line-height:18px;color:${MUTED};">${LEGAL_ENTITY}<br/>${LEGAL_ADDRESS}</p>
<p style="margin:0;font-family:${FONT};font-size:12px;line-height:18px;color:${MUTED};">You received this email because you have an Antidosis account.</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

// ─── Delivery + logging ───

type EmailStatus = "sent" | "failed" | "skipped";

interface EmailLogEntry {
  to: string;
  subject: string;
  template: string;
  status: EmailStatus;
  error?: string | null;
  resendId?: string | null;
}

/** Persist the delivery record. Logging must never break the request path. */
async function logEmail(entry: EmailLogEntry): Promise<void> {
  try {
    await prisma.emailLog.create({
      data: {
        to: entry.to,
        subject: entry.subject,
        template: entry.template,
        status: entry.status,
        error: entry.error ?? null,
        resendId: entry.resendId ?? null,
      },
    });
  } catch (logErr) {
    console.warn(
      "[email] Failed to write EmailLog:",
      logErr instanceof Error ? logErr.message : logErr
    );
  }
}

/** Single delivery path — never throws, always writes an EmailLog row. */
async function send(options: {
  to: string;
  subject: string;
  template: string;
  html: string;
}): Promise<void> {
  const { to, subject, template, html } = options;

  if (!to) {
    await logEmail({ to: "", subject, template, status: "skipped", error: "missing recipient" });
    return;
  }

  if (isPlaceholder || !resend) {
    console.warn("[email] RESEND_API_KEY is not configured. Emails will not be sent.");
    await logEmail({ to, subject, template, status: "skipped" });
    return;
  }

  try {
    const { data, error } = await resend.emails.send({ from: FROM_EMAIL, to, subject, html });
    if (error) {
      await logEmail({
        to,
        subject,
        template,
        status: "failed",
        error: error.message ?? String(error),
      });
      return;
    }
    await logEmail({ to, subject, template, status: "sent", resendId: data?.id ?? null });
  } catch (err) {
    await logEmail({
      to,
      subject,
      template,
      status: "failed",
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

// ─── Interest (acceptances) ───

export async function sendInterestReceivedEmail(
  to: string,
  needTitle: string,
  interestedName: string
) {
  await send({
    to,
    subject: `Someone is interested in your need: "${needTitle}"`,
    template: "interest_received",
    html: renderEmail({
      heading: "Someone is interested in your need",
      bodyHtml:
        p(`${strong(interestedName)} is interested in your need ${strong(needTitle)}.`) +
        p("Log in to review their profile and message."),
      cta: { label: "View interest", url: `${appUrl()}/needs` },
    }),
  });
}

export async function sendInterestAcceptedEmail(
  to: string,
  needTitle: string,
  posterName: string,
  needId?: string
) {
  const url = needId ? `${appUrl()}/needs/${needId}` : `${appUrl()}/needs`;
  await send({
    to,
    subject: `Your interest was accepted: ${needTitle}`,
    template: "interest_accepted",
    html: renderEmail({
      heading: "Your interest was accepted",
      bodyHtml:
        p(`${strong(posterName)} has accepted your interest in ${strong(needTitle)}.`) +
        p("The poster will now form a contract draft with you."),
      cta: { label: "View need", url },
    }),
  });
}

export async function sendInterestDeclinedEmail(to: string, needTitle: string) {
  await send({
    to,
    subject: `Update on your interest: ${needTitle}`,
    template: "interest_declined",
    html: renderEmail({
      heading: "Your interest was not accepted",
      bodyHtml:
        p(
          `The poster of ${strong(needTitle)} has decided not to proceed with your interest this time.`
        ) + p("There are plenty of other needs on the board — take a look."),
      cta: { label: "Browse needs", url: `${appUrl()}/needs` },
    }),
  });
}

// ─── Contracts ───

export async function sendContractFormedEmail(
  to: string,
  needTitle: string,
  otherPartyName: string,
  contractId?: string
) {
  const url = contractId ? `${appUrl()}/contracts/${contractId}` : `${appUrl()}/needs`;
  await send({
    to,
    subject: `Contract formed: ${needTitle}`,
    template: "contract_formed",
    html: renderEmail({
      heading: "A contract has been formed",
      bodyHtml:
        p(
          `A contract between you and ${strong(otherPartyName)} has been formed for ${strong(needTitle)}.`
        ) + p("Review the terms, add your own, and agree to proceed."),
      cta: { label: "View contract", url },
    }),
  });
}

export async function sendContractTermsUpdatedEmail(
  to: string,
  needTitle: string,
  otherPartyName: string,
  contractId?: string
) {
  const url = contractId ? `${appUrl()}/contracts/${contractId}` : `${appUrl()}/needs`;
  await send({
    to,
    subject: `Terms updated: ${needTitle}`,
    template: "contract_terms_updated",
    html: renderEmail({
      heading: "Contract terms updated",
      bodyHtml:
        p(
          `${strong(otherPartyName)} has proposed or updated terms on your contract for ${strong(needTitle)}.`
        ) + p("Any previous agreements and signatures were reset — review the latest terms."),
      cta: { label: "Review terms", url },
    }),
  });
}

export async function sendContractTermsSubmittedEmail(
  to: string,
  needTitle: string,
  otherPartyName: string,
  contractId?: string
) {
  const url = contractId ? `${appUrl()}/contracts/${contractId}` : `${appUrl()}/needs`;
  await send({
    to,
    subject: `Terms submitted for review: ${needTitle}`,
    template: "contract_terms_submitted",
    html: renderEmail({
      heading: "Terms ready for your review",
      bodyHtml:
        p(`${strong(otherPartyName)} has submitted their terms for ${strong(needTitle)}.`) +
        p("Once both of you have submitted, you can review and accept each other's terms."),
      cta: { label: "Review terms", url },
    }),
  });
}

export async function sendContractSignReminderEmail(
  to: string,
  needTitle: string,
  requesterName: string,
  contractId?: string
) {
  const url = contractId ? `${appUrl()}/contracts/${contractId}` : `${appUrl()}/needs`;
  await send({
    to,
    subject: `Reminder: please sign the contract for ${needTitle}`,
    template: "contract_sign_reminder",
    html: renderEmail({
      heading: "Waiting for your signature",
      bodyHtml:
        p(
          `${strong(requesterName)} has signed the contract for ${strong(needTitle)} and is waiting for you.`
        ) + p("Please log in to review and sign the contract."),
      cta: { label: "Sign contract", url },
    }),
  });
}

export async function sendContractSignedEmail(
  to: string,
  needTitle: string,
  otherPartyName: string
) {
  await send({
    to,
    subject: `Contract active: ${needTitle}`,
    template: "contract_signed",
    html: renderEmail({
      heading: "Contract is now active",
      bodyHtml:
        p(
          `Both you and ${strong(otherPartyName)} have signed the contract for ${strong(needTitle)}.`
        ) + p("You can now begin work and communicate through the contract page."),
      cta: { label: "View contracts", url: `${appUrl()}/needs` },
    }),
  });
}

export async function sendContractCompletionMarkedEmail(
  to: string,
  needTitle: string,
  otherPartyName: string,
  contractId?: string
) {
  const url = contractId ? `${appUrl()}/contracts/${contractId}` : `${appUrl()}/needs`;
  await send({
    to,
    subject: `Waiting on your confirmation: ${needTitle}`,
    template: "contract_completion_marked",
    html: renderEmail({
      heading: "Completion marked — your confirmation needed",
      bodyHtml:
        p(`${strong(otherPartyName)} has marked ${strong(needTitle)} as complete.`) +
        p("Once both parties confirm, the exchange is completed and you can leave a review."),
      cta: { label: "Confirm completion", url },
    }),
  });
}

export async function sendContractCompletedEmail(
  to: string,
  needTitle: string,
  kind: "contract" | "exchange" = "contract"
) {
  await send({
    to,
    subject:
      kind === "contract" ? `Contract completed: ${needTitle}` : `Exchange completed: ${needTitle}`,
    template: "contract_completed",
    html: renderEmail({
      heading: kind === "contract" ? "Contract completed" : "Exchange completed",
      bodyHtml:
        p(
          kind === "contract"
            ? `The contract for ${strong(needTitle)} has been marked complete by both parties.`
            : `Your exchange for ${strong(needTitle)} has been marked complete by both parties.`
        ) + p("Please leave a review to help build trust in the community."),
      cta: { label: "Leave review", url: `${appUrl()}/needs` },
    }),
  });
}

// ─── Cancellations & disputes ───

export async function sendCancellationRequestedEmail(
  to: string,
  needTitle: string,
  requesterName: string,
  reason?: string | null,
  contractId?: string
) {
  const url = contractId ? `${appUrl()}/contracts/${contractId}` : `${appUrl()}/needs`;
  await send({
    to,
    subject: `Cancellation requested: ${needTitle}`,
    template: "contract_cancel_requested",
    html: renderEmail({
      heading: "Cancellation requested",
      bodyHtml:
        p(
          `${strong(requesterName)} has requested to cancel the contract for ${strong(needTitle)}.`
        ) +
        (reason ? quote(reason) : "") +
        p("Log in to agree or decline the request."),
      cta: { label: "Review request", url },
    }),
  });
}

export async function sendCancellationRespondedEmail(
  to: string,
  needTitle: string,
  responderName: string,
  agreed: boolean,
  contractId?: string
) {
  const url = contractId ? `${appUrl()}/contracts/${contractId}` : `${appUrl()}/needs`;
  await send({
    to,
    subject: agreed ? `Cancellation agreed: ${needTitle}` : `Cancellation declined: ${needTitle}`,
    template: "contract_cancel_responded",
    html: renderEmail({
      heading: agreed ? "Cancellation agreed" : "Cancellation declined",
      bodyHtml: agreed
        ? p(
            `${strong(responderName)} has agreed to cancel the contract for ${strong(needTitle)}. The contract is now cancelled.`
          )
        : p(
            `${strong(responderName)} has declined to cancel the contract for ${strong(needTitle)}. The contract will continue.`
          ),
      cta: { label: "View contract", url },
    }),
  });
}

export async function sendDisputeEscalatedEmail(
  to: string,
  needTitle: string,
  otherPartyName: string,
  contractId?: string
) {
  const url = contractId ? `${appUrl()}/contracts/${contractId}` : `${appUrl()}/needs`;
  await send({
    to,
    subject: `Cancellation escalated to admin: ${needTitle}`,
    template: "contract_cancel_escalated",
    html: renderEmail({
      heading: "Escalated to our team",
      bodyHtml:
        p(
          `The cancellation request for ${strong(needTitle)} between you and ${strong(otherPartyName)} has been escalated to our team for review.`
        ) + p("An admin will review the contract history and get in touch with both parties."),
      cta: { label: "View contract", url },
    }),
  });
}

// ─── Reviews ───

export async function sendReviewReceivedEmail(
  to: string,
  rating: number,
  comment?: string | null,
  needTitle?: string
) {
  await send({
    to,
    subject: `You received a ${rating}-star review`,
    template: "review_received",
    html: renderEmail({
      heading: "You received a review",
      bodyHtml:
        p(
          `You received a ${strong(`${rating} out of 5`)} rating${needTitle ? ` for ${strong(needTitle)}` : ""}.`
        ) +
        (comment ? quote(comment) : "") +
        p("Reviews build the trust that keeps the community safe."),
      cta: { label: "View your profile", url: `${appUrl()}/dashboard` },
    }),
  });
}

// ─── Credentials ───

export async function sendCredentialVerifiedEmail(to: string, credentialTitle: string) {
  await send({
    to,
    subject: `Credential verified: ${credentialTitle}`,
    template: "credential_verified",
    html: renderEmail({
      heading: "Your credential was verified",
      bodyHtml: p(
        `${strong(credentialTitle)} has been reviewed and verified. It now forms part of your trust profile.`
      ),
      cta: { label: "View credentials", url: `${appUrl()}/dashboard` },
    }),
  });
}

export async function sendCredentialRejectedEmail(
  to: string,
  credentialTitle: string,
  reason?: string | null
) {
  await send({
    to,
    subject: `Credential needs attention: ${credentialTitle}`,
    template: "credential_rejected",
    html: renderEmail({
      heading: "We couldn't verify your credential",
      bodyHtml:
        p(`We reviewed ${strong(credentialTitle)} and couldn't verify it.`) +
        (reason ? quote(reason) : "") +
        p("To fix this:") +
        `<ul style="margin:0 0 16px;padding-left:20px;font-family:${FONT};font-size:15px;line-height:22px;color:${BODY_TEXT};">` +
        `<li style="margin-bottom:8px;">Upload a clear, in-focus photo or scan of the document</li>` +
        `<li style="margin-bottom:8px;">Make sure the name on the document matches your profile</li>` +
        `<li style="margin-bottom:8px;">Resubmit from Dashboard &rarr; Trust &amp; ID</li>` +
        `</ul>`,
      cta: { label: "Fix and resubmit", url: `${appUrl()}/dashboard` },
    }),
  });
}

// ─── Support ───

export async function sendSupportTicketReceivedEmail(
  to: string,
  reference: string,
  subjectLabel: string
) {
  await send({
    to,
    subject: `We've received your support request (${reference})`,
    template: "support_ticket_received",
    html: renderEmail({
      heading: "Support request received",
      bodyHtml:
        p(
          `Thanks for contacting us. Your request about ${strong(subjectLabel)} has been logged as ${strong(reference)}.`
        ) + p("We usually reply within one business day."),
      cta: { label: "View your requests", url: `${appUrl()}/dashboard` },
    }),
  });
}

export async function sendSupportReplyEmail(
  to: string,
  reference: string,
  subjectLabel: string,
  reply: string
) {
  await send({
    to,
    subject: `Reply to your support request (${reference})`,
    template: "support_ticket_reply",
    html: renderEmail({
      heading: "We've replied to your request",
      bodyHtml:
        p(`Our team has replied to your request about ${strong(subjectLabel)}:`) + quote(reply),
      cta: { label: "View the reply", url: `${appUrl()}/dashboard` },
    }),
  });
}

// ─── Trust & safety ───

/** Operational alert to the admin inbox. */
export async function sendAdminAlert(subject: string, lines: string[]): Promise<void> {
  await send({
    to: ADMIN_EMAIL,
    subject,
    template: "admin_alert",
    html: renderEmail({
      heading: subject,
      bodyHtml:
        `<ul style="margin:0 0 16px;padding-left:20px;font-family:${FONT};font-size:15px;line-height:22px;color:${BODY_TEXT};">` +
        lines.map((line) => `<li style="margin-bottom:8px;">${escapeHtml(line)}</li>`).join("") +
        `</ul>`,
      cta: { label: "Open admin", url: `${appUrl()}/admin` },
    }),
  });
}

export async function sendReportReceivedEmail(to: string, targetLabel: string): Promise<void> {
  await send({
    to,
    subject: "We've received your report",
    template: "report_received",
    html: renderEmail({
      heading: "Report received",
      bodyHtml:
        p(
          `Thanks for looking out for the community. Your report about ${strong(targetLabel)} has been received by our trust and safety team.`
        ) + p("We review every report. If we need more information, we'll contact you."),
    }),
  });
}

export async function sendReportResolvedEmail(
  to: string,
  upheld: boolean,
  note?: string
): Promise<void> {
  await send({
    to,
    subject: upheld ? "Update on your report — action taken" : "Update on your report",
    template: "report_resolved",
    html: renderEmail({
      heading: "Update on your report",
      bodyHtml:
        p(
          upheld
            ? "Thanks for your report. After review, we found a breach of our community rules and have taken action."
            : "Thanks for your report. After careful review, we didn't find a breach of our community rules in this case."
        ) +
        (note ? quote(note) : "") +
        p("If you see something else concerning, please report it — it genuinely helps."),
    }),
  });
}

export async function sendRegulatedWorkEmail(
  to: string,
  needTitle: string,
  credentialName: string,
  steps: string[]
): Promise<void> {
  await send({
    to,
    subject: `Action needed: verification required for "${needTitle}"`,
    template: "regulated_work_required",
    html: renderEmail({
      heading: "This work needs a verified check first",
      bodyHtml:
        p(
          `Posting ${strong(needTitle)} involves work with children or vulnerable people, so a verified ${strong(credentialName)} is required before it can go live.`
        ) +
        p("Here's how to get verified:") +
        `<ol style="margin:0 0 16px;padding-left:20px;font-family:${FONT};font-size:15px;line-height:22px;color:${BODY_TEXT};">` +
        steps.map((step) => `<li style="margin-bottom:8px;">${escapeHtml(step)}</li>`).join("") +
        `</ol>`,
      cta: { label: "Upload your check", url: `${appUrl()}/dashboard` },
    }),
  });
}

// ─── Mesh store ───

const MESH_INTEREST_COPY: Record<string, { subject: string; heading: string; body: string }> = {
  node: {
    subject: "You're on the list for the Antidosis node",
    heading: "Node pilot interest received",
    body: "We'll email you the moment pilot batch pricing and availability are confirmed. Expressing interest is free and is not an order.",
  },
  byo_device: {
    subject: "Your device can join the Antidosis mesh",
    heading: "Channel access interest received",
    body: "We'll send setup guidance for your 915 MHz device and explain how channel access works for verified members.",
  },
  updates: {
    subject: "Mesh network updates — you're subscribed",
    heading: "You're subscribed to mesh updates",
    body: "Occasional updates on the Antidosis mesh: pilot progress, range-test results and how to get connected.",
  },
};

export async function sendMeshInterestConfirmationEmail(to: string, kind: string) {
  const copy = MESH_INTEREST_COPY[kind] ?? MESH_INTEREST_COPY.updates;

  await send({
    to,
    subject: copy.subject,
    template: "mesh_interest_confirmation",
    html: renderEmail({
      heading: copy.heading,
      bodyHtml:
        p(copy.body) +
        `<p style="margin:0 0 16px;font-family:${FONT};font-size:14px;line-height:21px;color:${MUTED};">When the internet stops, the mesh doesn't.</p>`,
      cta: { label: "Visit the mesh store", url: `${appUrl()}/store` },
    }),
  });
}

export async function sendMeshBuilderApplicationEmail(to: string, businessName: string) {
  await send({
    to,
    subject: "Mesh builder application received",
    template: "mesh_builder_application",
    html: renderEmail({
      heading: `Application received: ${escapeHtml(businessName)}`,
      bodyHtml:
        p(
          "We review builder applications manually — hardware specifications, range-test evidence and buyer support terms. You can add products to your shelf once the application is approved."
        ) + p("Track your application status from your dashboard under Mesh store."),
      cta: { label: "View application", url: `${appUrl()}/dashboard?tab=mesh-store` },
    }),
  });
}
