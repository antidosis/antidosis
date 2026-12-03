import { PDFDocument, rgb, StandardFonts } from "pdf-lib";

import { DIRECT_AGREEMENT_NOTICE, DIRECT_AGREEMENT_PREAMBLE } from "./direct-contract";

export interface ContractPartyPdfData {
  fullName: string | null;
  email: string;
  locationName: string | null;
  isVerified: boolean;
  accountType?: string;
  abn?: string | null;
  abnVerified?: boolean;
}

export function isBusinessParty(party: ContractPartyPdfData): boolean {
  return party.accountType === "business";
}

/** True when at least one party is a business account. */
export function isBusinessContract(parties: {
  partyA: ContractPartyPdfData;
  partyB: ContractPartyPdfData;
}): boolean {
  return isBusinessParty(parties.partyA) || isBusinessParty(parties.partyB);
}

/** Single-line party identity for the PARTIES section, e.g.:
 *  "Acme Plumbing Pty Ltd (ABN 12 345 678 901, verified)  |  Email: …"
 *  ASCII only — pdf-lib standard fonts encode WinAnsi, no checkmark glyphs. */
export function formatPartyIdentityLine(party: ContractPartyPdfData): string {
  const name = party.fullName || "N/A";
  const parts: string[] = [];
  if (isBusinessParty(party)) {
    parts.push(`Business: ${name}`);
    if (party.abn) {
      const abnLabel = party.abnVerified ? "ABN (verified)" : "ABN (unverified)";
      parts.push(`${abnLabel}: ${party.abn}`);
    }
  } else {
    parts.push(`Name: ${name}`);
  }
  parts.push(`Email: ${party.email}`);
  if (party.isVerified) parts.push("(verified)");
  return parts.join("  |  ");
}

/** Recorded on the PDF whenever a business is a party — payment happens
 * off-platform by design. */
export const BUSINESS_PAYMENT_NOTICE =
  "Payment terms: where this contract records a payment, the parties arrange payment directly between themselves as described in the agreed terms. Antidosis does not hold, transfer, or guarantee funds.";

/** The need-posting identity relevant to contract documents. */
export interface NeedPostingIdentity {
  postedAs: string;
  posterBusinessName: string | null;
  posterAbn: string | null;
}

/**
 * Resolve a party's identity for contract documents based on how the need was
 * posted. A business-posted need presents the poster as that business, using
 * the name + ABN snapshotted at post time (never the live profile, which may
 * have changed since). A personally-posted need strips business framing even
 * when the account is a business — the deal's identity is the one chosen at
 * post time. Non-posters and direct agreements pass through untouched.
 */
export function applyPostingIdentityToParty<T extends ContractPartyPdfData>(
  party: T,
  identity: NeedPostingIdentity | null | undefined,
  partyIsPoster: boolean
): T {
  if (!partyIsPoster || !identity) return party;
  if (identity.postedAs === "business") {
    return {
      ...party,
      fullName: identity.posterBusinessName ?? party.fullName,
      accountType: "business",
      abn: identity.posterAbn ?? party.abn ?? null,
    };
  }
  return { ...party, accountType: "individual", abn: null, abnVerified: false };
}

/** Preamble — frames every contract: what it is, who is (and isn't) a party,
 * and the consumer-law ground rules for business, payment, and promo deals. */
export const CONTRACT_PREAMBLE =
  "This agreement records an exchange arranged through antidosis.com: Party A posts the need described below, and Party B agrees to fulfil it in return for the offer described below. " +
  "Antidosis is a matching and records platform only — it is not a party to this agreement and does not hold, transfer, or guarantee any payment, goods, or services. " +
  "Where a party supplies goods or services in trade or commerce, the consumer guarantees of the Australian Consumer Law apply to that supplier as they would to any business. " +
  "Where an exchange involves promotion or reviews, the publisher must disclose any consideration received, as required by Australian consumer law.";

export const CONTRACT_TEMPLATE_NOTICE =
  "Document notice: this general-purpose record is generated from information and terms supplied by the parties. Antidosis does not provide legal advice, assess suitability, or represent either party. Each party is responsible for its capacity, authority, licensing, insurance, tax obligations and independent legal advice. An electronic signature records assent; it does not by itself prove identity or guarantee enforceability.";

export interface ContractPdfData {
  contractId: string;
  kind?: string;
  generatedAt: string;
  needTitle: string;
  needDescription: string;
  needDeadline: string | null;
  needTimeRange: string | null;
  needLocation: string | null;
  offerType: string;
  offerDescription: string;
  offerValue: number | null;
  terms: {
    startDate?: string | null;
    deadline?: string | null;
    timeRange?: string | null;
    workLocation?: string | null;
    reciprocationLocation?: string | null;
    customTerms?: string | null;
    notes?: string | null;
  };
  partyATerms: string | null;
  partyBTerms: string | null;
  deadlineTerms: string | null;
  completionMethodTerms: string | null;
  additionalTerms: string | null;
  partyAUseMessageTerms: boolean;
  partyBUseMessageTerms: boolean;
  partyA: {
    fullName: string | null;
    email: string;
    locationName: string | null;
    isVerified: boolean;
    accountType?: string;
    abn?: string | null;
    abnVerified?: boolean;
  };
  partyB: {
    fullName: string | null;
    email: string;
    locationName: string | null;
    isVerified: boolean;
    accountType?: string;
    abn?: string | null;
    abnVerified?: boolean;
  };
  negotiationMessages: Array<{
    senderName: string | null;
    content: string;
    createdAt: string;
  }>;
  partyASignedAt: string | null;
  partyBSignedAt: string | null;
  partyASignature: string | null;
  partyBSignature: string | null;
}

export async function generateContractPdf(data: ContractPdfData): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let page = pdfDoc.addPage([612, 792]);
  const { width, height } = page.getSize();

  let y = height - 50;
  const margin = 50;
  const contentWidth = width - margin * 2;

  function drawText(
    text: string,
    options: {
      x?: number;
      y?: number;
      size?: number;
      bold?: boolean;
      color?: ReturnType<typeof rgb>;
    }
  ) {
    const font = options.bold ? helveticaBold : helvetica;
    const size = options.size || 10;
    const color = options.color || rgb(0.1, 0.1, 0.1);
    page.drawText(text, { x: options.x ?? margin, y: options.y ?? y, size, font, color });
  }

  function wrapText(text: string, maxWidth: number, size: number): string[] {
    const words = text.replace(/\r/g, "").split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let currentLine = "";
    for (let word of words) {
      while (helvetica.widthOfTextAtSize(word, size) > maxWidth) {
        let end = 1;
        while (
          end < word.length &&
          helvetica.widthOfTextAtSize(word.slice(0, end + 1), size) <= maxWidth
        ) {
          end += 1;
        }
        if (currentLine) {
          lines.push(currentLine);
          currentLine = "";
        }
        lines.push(word.slice(0, end));
        word = word.slice(end);
      }
      const testLine = currentLine ? currentLine + " " + word : word;
      const lineWidth = helvetica.widthOfTextAtSize(testLine, size);
      if (lineWidth > maxWidth && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine) lines.push(currentLine);
    return lines;
  }

  function newPageIfNeeded(requiredSpace: number) {
    if (y - requiredSpace < 60) {
      page = pdfDoc.addPage([612, 792]);
      y = height - 50;
    }
  }

  const isDirect = data.kind === "direct";

  // Header
  drawText("ANTIDOSIS", { size: 24, bold: true, color: rgb(0.15, 0.15, 0.15) });
  y -= 18;
  drawText(isDirect ? "Direct Agreement" : "Exchange Agreement", {
    size: 12,
    color: rgb(0.4, 0.4, 0.4),
  });
  y -= 30;

  // Contract metadata
  drawText(`Contract ID: ${data.contractId.slice(0, 8)}`, { size: 9, color: rgb(0.4, 0.4, 0.4) });
  y -= 14;
  drawText(`Generated: ${new Date(data.generatedAt).toLocaleString("en-AU")}`, {
    size: 9,
    color: rgb(0.4, 0.4, 0.4),
  });
  y -= 30;

  // Horizontal line
  page.drawLine({
    start: { x: margin, y },
    end: { x: width - margin, y },
    thickness: 1,
    color: rgb(0.8, 0.8, 0.8),
  });
  y -= 20;

  // Preamble — the legal and philosophical frame of every contract
  const preambleLines = wrapText(
    isDirect ? DIRECT_AGREEMENT_PREAMBLE : CONTRACT_PREAMBLE,
    contentWidth,
    8.5
  );
  for (const line of preambleLines) {
    newPageIfNeeded(11);
    drawText(line, { size: 8.5, color: rgb(0.42, 0.42, 0.42) });
    y -= 11;
  }
  y -= 8;
  if (isDirect) {
    for (const line of wrapText(DIRECT_AGREEMENT_NOTICE, contentWidth, 8.5)) {
      newPageIfNeeded(11);
      drawText(line, { size: 8.5, bold: true, color: rgb(0.32, 0.32, 0.32) });
      y -= 11;
    }
    y -= 8;
  }
  for (const line of wrapText(CONTRACT_TEMPLATE_NOTICE, contentWidth, 8)) {
    newPageIfNeeded(11);
    drawText(line, { size: 8, color: rgb(0.42, 0.42, 0.42) });
    y -= 11;
  }
  y -= 14;
  newPageIfNeeded(100);

  // Section 1: Need or direct-agreement details
  drawText(isDirect ? "1. AGREEMENT DETAILS" : "1. NEED DETAILS", {
    size: 13,
    bold: true,
    color: rgb(0.2, 0.2, 0.2),
  });
  y -= 18;
  drawText("Title:", { size: 9, bold: true, color: rgb(0.4, 0.4, 0.4) });
  y -= 12;
  drawText(data.needTitle, { size: 11 });
  y -= 16;

  drawText("Description:", { size: 9, bold: true, color: rgb(0.4, 0.4, 0.4) });
  y -= 12;
  const descLines = wrapText(data.needDescription, contentWidth, 10);
  for (const line of descLines) {
    newPageIfNeeded(14);
    drawText(line, { size: 10 });
    y -= 14;
  }
  y -= 6;

  if (data.needDeadline || data.needTimeRange || data.needLocation) {
    const metaItems = [];
    if (data.needDeadline)
      metaItems.push(`Deadline: ${new Date(data.needDeadline).toLocaleDateString("en-AU")}`);
    if (data.needTimeRange) metaItems.push(`Time estimate: ${data.needTimeRange}`);
    if (data.needLocation) metaItems.push(`Location: ${data.needLocation}`);
    drawText(metaItems.join("  |  "), { size: 9, color: rgb(0.4, 0.4, 0.4) });
    y -= 16;
  }

  y -= 10;
  newPageIfNeeded(100);

  // Section 2: Offer Details
  drawText(isDirect ? "2. EXCHANGE AND CONSIDERATION" : "2. OFFER IN EXCHANGE", {
    size: 13,
    bold: true,
    color: rgb(0.2, 0.2, 0.2),
  });
  y -= 18;
  // Community asks are contract-free by design; "nothing" is handled
  // defensively so a stray record never prints the raw enum value.
  const offerTypeLine =
    data.offerType === "nothing" ? "NOTHING IN RETURN" : data.offerType.toUpperCase();
  drawText(isDirect ? "Form: direct private agreement" : `Type: ${offerTypeLine}`, {
    size: 10,
  });
  y -= 14;
  const offerLines = wrapText(data.offerDescription, contentWidth, 10);
  for (const line of offerLines) {
    newPageIfNeeded(14);
    drawText(line, { size: 10 });
    y -= 14;
  }
  if (data.offerValue) {
    y -= 6;
    drawText(`Estimated value: $${data.offerValue.toLocaleString()}`, {
      size: 10,
      color: rgb(0.4, 0.4, 0.4),
    });
    y -= 14;
  }
  y -= 10;
  newPageIfNeeded(100);

  // Section 3: Unified Agreed Terms
  drawText("3. AGREED TERMS", { size: 13, bold: true, color: rgb(0.2, 0.2, 0.2) });
  y -= 18;

  // Unified statement
  drawText("Both parties have reviewed and agreed to the following terms:", {
    size: 10,
    color: rgb(0.4, 0.4, 0.4),
  });
  y -= 16;

  // Party A contributions
  const hasPartyATerms = data.partyATerms || data.partyAUseMessageTerms;
  const hasPartyBTerms = data.partyBTerms || data.partyBUseMessageTerms;

  if (hasPartyATerms || hasPartyBTerms) {
    drawText("Terms proposed by Party A (Need Poster):", {
      size: 10,
      bold: true,
      color: rgb(0.3, 0.3, 0.3),
    });
    y -= 12;
    if (data.partyAUseMessageTerms) {
      drawText("Terms derived from message thread (see Section 5)", {
        size: 10,
        color: rgb(0.4, 0.4, 0.4),
      });
      y -= 14;
    } else if (data.partyATerms) {
      const lines = wrapText(data.partyATerms, contentWidth, 10);
      for (const line of lines) {
        newPageIfNeeded(14);
        drawText(line, { size: 10 });
        y -= 14;
      }
    } else {
      drawText("No specific terms provided.", { size: 10, color: rgb(0.4, 0.4, 0.4) });
      y -= 14;
    }
    y -= 10;

    drawText("Terms proposed by Party B (Fulfiller):", {
      size: 10,
      bold: true,
      color: rgb(0.3, 0.3, 0.3),
    });
    y -= 12;
    if (data.partyBUseMessageTerms) {
      drawText("Terms derived from message thread (see Section 5)", {
        size: 10,
        color: rgb(0.4, 0.4, 0.4),
      });
      y -= 14;
    } else if (data.partyBTerms) {
      const lines = wrapText(data.partyBTerms, contentWidth, 10);
      for (const line of lines) {
        newPageIfNeeded(14);
        drawText(line, { size: 10 });
        y -= 14;
      }
    } else {
      drawText("No specific terms provided.", { size: 10, color: rgb(0.4, 0.4, 0.4) });
      y -= 14;
    }
    y -= 10;
  }

  // Shared optional terms
  const sharedTermFields = [
    { label: "Deadline terms", value: data.deadlineTerms },
    { label: "Completion method", value: data.completionMethodTerms },
    { label: "Additional terms", value: data.additionalTerms },
  ];

  let hasSharedTerms = false;
  for (const field of sharedTermFields) {
    if (field.value) {
      if (!hasSharedTerms) {
        drawText("Shared terms and conditions:", {
          size: 10,
          bold: true,
          color: rgb(0.3, 0.3, 0.3),
        });
        y -= 12;
        hasSharedTerms = true;
      }
      newPageIfNeeded(40);
      drawText(`${field.label}:`, { size: 9, bold: true, color: rgb(0.4, 0.4, 0.4) });
      y -= 12;
      const lines = wrapText(String(field.value), contentWidth, 10);
      for (const line of lines) {
        newPageIfNeeded(14);
        drawText(line, { size: 10 });
        y -= 14;
      }
      y -= 4;
    }
  }

  if (!hasPartyATerms && !hasPartyBTerms && !hasSharedTerms) {
    drawText(
      "No specific terms were recorded. Both parties agree to complete the exchange in good faith.",
      { size: 10, color: rgb(0.4, 0.4, 0.4) }
    );
    y -= 14;
  }

  y -= 10;
  newPageIfNeeded(100);

  // Legacy terms (backward compatibility)
  const termFields = [
    { label: "Start date", value: data.terms.startDate },
    { label: "Deadline", value: data.terms.deadline },
    { label: "Time range", value: data.terms.timeRange },
    { label: "Work location", value: data.terms.workLocation },
    { label: "Reciprocation location", value: data.terms.reciprocationLocation },
    { label: "Custom terms", value: data.terms.customTerms },
    { label: "Notes", value: data.terms.notes },
  ];

  for (const field of termFields) {
    if (field.value) {
      newPageIfNeeded(40);
      drawText(`${field.label}:`, { size: 9, bold: true, color: rgb(0.4, 0.4, 0.4) });
      y -= 12;
      const lines = wrapText(String(field.value), contentWidth, 10);
      for (const line of lines) {
        newPageIfNeeded(14);
        drawText(line, { size: 10 });
        y -= 14;
      }
      y -= 4;
    }
  }
  y -= 10;
  newPageIfNeeded(100);

  // Section 4: Parties
  drawText("4. PARTIES", { size: 13, bold: true, color: rgb(0.2, 0.2, 0.2) });
  y -= 18;

  drawText("Party A (Need Poster):", { size: 10, bold: true });
  y -= 14;
  drawText(formatPartyIdentityLine(data.partyA), { size: 9 });
  if (data.partyA.locationName) {
    y -= 14;
    drawText(`Location: ${data.partyA.locationName}`, { size: 9, color: rgb(0.4, 0.4, 0.4) });
  }
  y -= 20;

  drawText("Party B (Fulfiller):", { size: 10, bold: true });
  y -= 14;
  drawText(formatPartyIdentityLine(data.partyB), { size: 9 });
  if (data.partyB.locationName) {
    y -= 14;
    drawText(`Location: ${data.partyB.locationName}`, { size: 9, color: rgb(0.4, 0.4, 0.4) });
  }
  if (isBusinessContract(data)) {
    y -= 14;
    const noticeLines = wrapText(BUSINESS_PAYMENT_NOTICE, contentWidth, 9);
    for (const line of noticeLines) {
      newPageIfNeeded(12);
      drawText(line, { size: 9, color: rgb(0.4, 0.4, 0.4) });
      y -= 12;
    }
  }
  y -= 20;
  newPageIfNeeded(100);

  // Section 5: Negotiation Transcript
  if (data.negotiationMessages.length > 0) {
    drawText("5. NEGOTIATION TRANSCRIPT", { size: 13, bold: true, color: rgb(0.2, 0.2, 0.2) });
    y -= 18;
    for (const msg of data.negotiationMessages) {
      newPageIfNeeded(40);
      const sender = msg.senderName || "Anonymous";
      const time = new Date(msg.createdAt).toLocaleString("en-AU");
      drawText(`${sender}  —  ${time}`, { size: 8, color: rgb(0.5, 0.5, 0.5) });
      y -= 12;
      const msgLines = wrapText(msg.content, contentWidth, 9);
      for (const line of msgLines) {
        newPageIfNeeded(12);
        drawText(line, { size: 9 });
        y -= 12;
      }
      y -= 8;
    }
    y -= 10;
    newPageIfNeeded(100);
  }

  // Section 6: Signatures
  drawText("6. DIGITAL SIGNATURES", { size: 13, bold: true, color: rgb(0.2, 0.2, 0.2) });
  y -= 18;

  drawText(
    "By signing below, both parties acknowledge they have read, understood, and agree to be bound by the terms of this contract.",
    { size: 9, color: rgb(0.4, 0.4, 0.4) }
  );
  y -= 20;

  if (data.partyASignedAt) {
    drawText(`Party A: ${data.partyA.fullName || "N/A"}`, { size: 10, bold: true });
    y -= 14;
    if (data.partyASignature) {
      drawText(`Signature: ${data.partyASignature}`, { size: 11, color: rgb(0.1, 0.1, 0.1) });
      y -= 14;
    }
    drawText(`Signed: ${new Date(data.partyASignedAt).toLocaleString("en-AU")}`, {
      size: 9,
      color: rgb(0.2, 0.5, 0.2),
    });
  } else {
    drawText("Party A: ________________________________  Date: _______________", {
      size: 10,
      color: rgb(0.4, 0.4, 0.4),
    });
  }
  y -= 36;

  if (data.partyBSignedAt) {
    drawText(`Party B: ${data.partyB.fullName || "N/A"}`, { size: 10, bold: true });
    y -= 14;
    if (data.partyBSignature) {
      drawText(`Signature: ${data.partyBSignature}`, { size: 11, color: rgb(0.1, 0.1, 0.1) });
      y -= 14;
    }
    drawText(`Signed: ${new Date(data.partyBSignedAt).toLocaleString("en-AU")}`, {
      size: 9,
      color: rgb(0.2, 0.5, 0.2),
    });
  } else {
    drawText("Party B: ________________________________  Date: _______________", {
      size: 10,
      color: rgb(0.4, 0.4, 0.4),
    });
  }
  y -= 30;

  // Footer
  newPageIfNeeded(30);
  page.drawLine({
    start: { x: margin, y },
    end: { x: width - margin, y },
    thickness: 0.5,
    color: rgb(0.8, 0.8, 0.8),
  });
  y -= 14;
  drawText("This contract was generated by antidosis.com", { size: 8, color: rgb(0.5, 0.5, 0.5) });
  y -= 12;
  drawText(
    "Both parties agree to fulfil the terms above in good faith. Disputes should first be resolved through direct communication; this document, the negotiation transcript, and the parties' platform records together form the complete record of the agreement.",
    { size: 8, color: rgb(0.5, 0.5, 0.5) }
  );

  return await pdfDoc.save();
}
