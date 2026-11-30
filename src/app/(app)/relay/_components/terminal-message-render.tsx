"use client";

import { CornerDownRight } from "lucide-react";

function renderMentions(text: string, keyPrefix: string): React.ReactNode[] {
  const mentionRegex = /@([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})/gi;
  const parts: React.ReactNode[] = [];
  let lastIdx = 0;
  let match;
  let count = 0;
  while ((match = mentionRegex.exec(text)) !== null) {
    parts.push(<span key={keyPrefix + "-m" + count++}>{text.slice(lastIdx, match.index)}</span>);
    parts.push(
      <span
        key={keyPrefix + "-m" + count++}
        style={{ color: "var(--term-accent)", fontWeight: 600 }}
      >
        @{match[1].slice(0, 8)}
      </span>
    );
    lastIdx = match.index + match[0].length;
  }
  parts.push(<span key={keyPrefix + "-m" + count++}>{text.slice(lastIdx)}</span>);
  return parts;
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let remaining = text;
  let safety = 0;

  const patterns = [
    {
      regex: /\*\*(.+?)\*\*/,
      el: (t: string, k: string) => (
        <strong key={k} style={{ color: "var(--term-accent)" }}>
          {t}
        </strong>
      ),
    },
    {
      regex: /__(.+?)__/,
      el: (t: string, k: string) => (
        <strong key={k} style={{ color: "var(--term-accent)" }}>
          {t}
        </strong>
      ),
    },
    {
      regex: /~~(.+?)~~/,
      el: (t: string, k: string) => (
        <del key={k} style={{ color: "var(--term-muted)" }}>
          {t}
        </del>
      ),
    },
    {
      regex: /`(.+?)`/,
      el: (t: string, k: string) => (
        <code
          key={k}
          style={{
            background: "var(--term-border)",
            padding: "0 4px",
            borderRadius: 2,
            fontSize: "0.9em",
          }}
        >
          {t}
        </code>
      ),
    },
    { regex: /\*(.+?)\*/, el: (t: string, k: string) => <em key={k}>{t}</em> },
  ];

  while (remaining && safety++ < 50) {
    let bestIdx = -1;
    let bestMatch: RegExpMatchArray | null = null;
    let bestPat = patterns[0];

    for (const pat of patterns) {
      const m = remaining.match(pat.regex);
      if (m && (bestIdx === -1 || (m.index !== undefined && m.index < bestIdx))) {
        bestIdx = m.index ?? -1;
        bestMatch = m;
        bestPat = pat;
      }
    }

    if (bestMatch && bestIdx !== -1 && bestIdx >= 0) {
      if (bestIdx > 0) {
        nodes.push(...renderMentions(remaining.slice(0, bestIdx), keyPrefix + "-pre" + safety));
      }
      nodes.push(bestPat.el(bestMatch[1], keyPrefix + "-fmt" + safety));
      remaining = remaining.slice(bestIdx + bestMatch[0].length);
    } else {
      nodes.push(...renderMentions(remaining, keyPrefix + "-txt" + safety));
      break;
    }
  }

  return nodes;
}

export function TerminalMessageRender({ content }: { content: string }) {
  // Only a real message id (uuid) marks a reply header — anything else is
  // plain text a user typed and must render as-is, not as a forged quote.
  const replyRegex =
    /^>reply:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}):([^:]+):(.+)\n/i;
  const replyMatch = content.match(replyRegex);
  const actualContent = replyMatch ? content.slice(replyMatch[0].length) : content;

  const linkRegex = /(https?:\/\/[^\s]+)/g;
  const segments = actualContent.split(linkRegex);
  // Non-global twin for membership tests — .test() on a /g regex is stateful
  // (lastIndex) and can intermittently fail to linkify a URL.
  const linkTestRegex = /^https?:\/\/[^\s]+$/;
  const trailingPunctRegex = /[.,!?;:'"()\[\]]+$/;

  const isSafeUrl = (url: string): boolean => {
    try {
      const u = new URL(url);
      return u.protocol === "http:" || u.protocol === "https:";
    } catch {
      return false;
    }
  };

  // Slice without splitting a surrogate pair — a lone half renders as �
  const sliceSafe = (text: string, max: number): string => {
    if (text.length <= max) return text;
    let cut = max;
    const code = text.charCodeAt(cut - 1);
    if (code >= 0xd800 && code <= 0xdbff) cut -= 1;
    return text.slice(0, cut) + "…";
  };

  const rendered = segments.map((seg, i) => {
    if (linkTestRegex.test(seg) && isSafeUrl(seg)) {
      // Keep sentence punctuation (., !, ?, ) …) out of the href
      const punctMatch = seg.match(trailingPunctRegex);
      const trailing = punctMatch ? punctMatch[0] : "";
      const href = trailing ? seg.slice(0, seg.length - trailing.length) : seg;
      return (
        <span key={"link-" + i}>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="break-all"
            style={{ color: "var(--term-accent)", textDecoration: "underline" }}
          >
            {sliceSafe(href, 50)}
          </a>
          {trailing}
        </span>
      );
    }
    return <span key={"txt-" + i}>{renderInline(seg, "seg-" + i)}</span>;
  });

  if (!replyMatch) return <>{rendered}</>;

  return (
    <>
      <div
        className="mb-1 break-words border-l-2 pl-2 text-xs italic"
        style={{ borderColor: "var(--term-muted)", color: "var(--term-muted)" }}
      >
        <CornerDownRight className="mr-1 inline h-3 w-3" />
        {replyMatch[2]}: {sliceSafe(replyMatch[3], 60)}
      </div>
      {rendered}
    </>
  );
}
