"use client";

import { useEffect, useState } from "react";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { ArrowUpRight, Copy, Eye, Loader2, Lock, Mail, Phone } from "lucide-react";

import { useToast } from "@/components/ui/toast";
import { displayHostname } from "@/lib/security/link-policy";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

interface RevealedLink {
  platform: string;
  url: string;
}

interface RevealGroup {
  phone: string | null;
  email?: string | null;
  links: RevealedLink[];
}

interface RevealResponse {
  listing: RevealGroup | null;
  personal: RevealGroup | null;
}

type RevealField = "phone" | "email" | "website" | "socials";

interface RevealedValues {
  phone?: string;
  email?: string;
  website?: string;
  socials?: RevealedLink[];
}

interface ContactRevealProps {
  profileId: string;
  /** Which contact group this surface shows: directory listing or personal profile. */
  scope: "listing" | "personal";
  /** Availability flags from the public payload — controls which rows render pre-reveal. */
  flags: { phone: boolean; email?: boolean; website?: boolean; socials: string[] };
  className?: string;
}

/**
 * Contact details are never in the page payload. Logged-in members reveal
 * each row individually — every reveal is rate-limited, audit-logged, and
 * counted against that field only, so the owner's per-field stats reflect
 * what was actually taken. Logged-out visitors are sent to login and
 * returned here after.
 */
export function ContactReveal({ profileId, scope, flags, className }: ContactRevealProps) {
  const { toast } = useToast();
  const pathname = usePathname();
  const [supabase] = useState(() => createClient());
  const [authState, setAuthState] = useState<"loading" | "in" | "out">("loading");
  const [pending, setPending] = useState<RevealField | "all" | null>(null);
  const [values, setValues] = useState<RevealedValues>({});

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setAuthState(data.user ? "in" : "out");
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") setAuthState("out");
      else if (session?.user) setAuthState("in");
    });
    return () => listener.subscription.unsubscribe();
  }, [supabase]);

  async function authHeaders(): Promise<HeadersInit | undefined> {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    return session?.access_token
      ? { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" }
      : { "Content-Type": "application/json" };
  }

  function handleFailure(status: number) {
    if (status === 401) setAuthState("out");
    else if (status === 429) toast("Too many reveals — please try again a little later", "error");
    else toast("Couldn't reveal contact details — please try again", "error");
  }

  async function revealField(field: RevealField) {
    setPending(field);
    try {
      const response = await fetch(`/api/v1/profiles/${profileId}/reveal-contact`, {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({ scope, field }),
      });
      if (!response.ok) {
        handleFailure(response.status);
        return;
      }
      const data = (await response.json()) as {
        value: string | null;
        links: RevealedLink[];
      };
      setValues((previous) => ({
        ...previous,
        [field]: field === "socials" ? (data.links ?? []) : (data.value ?? undefined),
      }));
    } catch {
      toast("Couldn't reveal contact details — please try again", "error");
    } finally {
      setPending(null);
    }
  }

  async function revealAll() {
    setPending("all");
    try {
      const response = await fetch(`/api/v1/profiles/${profileId}/reveal-contact`, {
        method: "POST",
        headers: await authHeaders(),
      });
      if (!response.ok) {
        handleFailure(response.status);
        return;
      }
      const data = (await response.json()) as RevealResponse;
      const group = scope === "listing" ? data.listing : data.personal;
      if (group) {
        const website = group.links.find((link) => link.platform.toLowerCase() === "website");
        setValues((previous) => ({
          ...previous,
          ...(group.phone ? { phone: group.phone } : {}),
          ...(group.email ? { email: group.email } : {}),
          ...(website ? { website: website.url } : {}),
          socials: group.links.filter((link) => link.platform.toLowerCase() !== "website"),
        }));
      }
    } catch {
      toast("Couldn't reveal contact details — please try again", "error");
    } finally {
      setPending(null);
    }
  }

  function copy(value: string, label: string) {
    navigator.clipboard
      .writeText(value)
      .then(() => toast(`${label} copied`, "success"))
      .catch(() => toast(`Couldn't copy the ${label.toLowerCase()}`, "error"));
  }

  const socialLinks = values.socials ?? [];
  const hasMaskedRows =
    (flags.phone && !values.phone) ||
    (flags.email && !values.email) ||
    (flags.website && !values.website) ||
    (flags.socials.length > 0 && values.socials === undefined);

  const rows: { key: string; node: React.ReactNode }[] = [];

  function maskedRow(key: string, field: RevealField, icon: React.ElementType, label: string) {
    rows.push({
      key,
      node: (
        <MaskedRow
          icon={icon}
          label={label}
          interactive={authState === "in"}
          busy={pending === field}
          onReveal={() => revealField(field)}
        />
      ),
    });
  }

  if (flags.phone) {
    if (values.phone) {
      const phone = values.phone;
      rows.push({
        key: "phone",
        node: (
          <RevealedRow
            icon={Phone}
            value={phone}
            href={`tel:${phone}`}
            onCopy={() => copy(phone, "Phone number")}
          />
        ),
      });
    } else maskedRow("phone", "phone", Phone, "Phone");
  }

  if (flags.email) {
    if (values.email) {
      const email = values.email;
      rows.push({
        key: "email",
        node: (
          <RevealedRow
            icon={Mail}
            value={email}
            href={`mailto:${email}`}
            onCopy={() => copy(email, "Email")}
          />
        ),
      });
    } else maskedRow("email", "email", Mail, "Email");
  }

  if (flags.website) {
    if (values.website) {
      const website = values.website;
      rows.push({
        key: "website",
        node: (
          <RevealedRow
            icon={ArrowUpRight}
            value={displayHostname(website)}
            href={website}
            external
            onCopy={() => copy(website, "Website")}
          />
        ),
      });
    } else maskedRow("website", "website", ArrowUpRight, "Website");
  }

  if (flags.socials.length > 0) {
    if (values.socials !== undefined) {
      for (const link of socialLinks) {
        rows.push({
          key: `social-${link.platform}`,
          node: (
            <RevealedRow
              icon={Eye}
              value={`${link.platform} — ${displayHostname(link.url)}`}
              href={link.url}
              external
              onCopy={() => copy(link.url, link.platform)}
            />
          ),
        });
      }
    } else {
      for (const platform of flags.socials) {
        maskedRow(`social-${platform}`, "socials", Eye, platform);
      }
    }
  }

  if (rows.length === 0) return null;

  return (
    <div className={cn("space-y-2", className)}>
      {rows.map((row) => (
        <div key={row.key}>{row.node}</div>
      ))}

      {authState === "out" ? (
        <Link
          href={`/login?next=${encodeURIComponent(pathname)}`}
          className="inline-flex items-center gap-2 rounded-md border border-sun/40 bg-sun/10 px-4 py-2 text-sm font-medium text-sun transition-colors hover:bg-sun/20"
        >
          <Lock className="h-3.5 w-3.5" /> Log in to reveal contact details
        </Link>
      ) : (
        hasMaskedRows && (
          <button
            type="button"
            onClick={revealAll}
            disabled={pending !== null || authState === "loading"}
            className="inline-flex items-center gap-2 text-xs font-medium text-ash transition-colors hover:text-sun disabled:opacity-60"
          >
            {pending === "all" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Eye className="h-3.5 w-3.5" />
            )}
            Reveal everything at once
          </button>
        )
      )}
    </div>
  );
}

function MaskedRow({
  icon: Icon,
  label,
  interactive,
  busy,
  onReveal,
}: {
  icon: React.ElementType;
  label: string;
  /** Logged-in members can reveal this row with a tap; visitors cannot. */
  interactive: boolean;
  busy: boolean;
  onReveal: () => void;
}) {
  const inner = (
    <>
      <Icon className={cn("h-4 w-4 shrink-0", interactive ? "text-sun" : "text-sun/60")} />
      <span className="font-medium text-parchment">{label}</span>
      <span className="font-mono text-xs tracking-widest text-ash/70">••••••••</span>
      {interactive &&
        (busy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-ash" />
        ) : (
          <span className="text-[11px] font-medium text-sun opacity-0 transition-opacity group-hover:opacity-100">
            reveal
          </span>
        ))}
    </>
  );
  if (!interactive) {
    return <p className="flex items-center gap-2.5 text-sm text-ash">{inner}</p>;
  }
  return (
    <button
      type="button"
      onClick={onReveal}
      disabled={busy}
      aria-label={`Reveal ${label}`}
      className="group flex w-full items-center gap-2.5 rounded px-1 py-0.5 text-left text-sm text-ash transition-colors hover:bg-sun/[0.06] disabled:opacity-60"
    >
      {inner}
    </button>
  );
}

function RevealedRow({
  icon: Icon,
  value,
  href,
  external,
  onCopy,
}: {
  icon: React.ElementType;
  value: string;
  href: string;
  external?: boolean;
  onCopy: () => void;
}) {
  return (
    <p className="flex items-center gap-2.5 text-sm">
      <Icon className="h-4 w-4 shrink-0 text-sun" />
      <a
        href={href}
        {...(external ? { target: "_blank", rel: "noopener noreferrer nofollow" } : {})}
        className="min-w-0 truncate text-parchment underline-offset-4 transition-colors hover:text-gold hover:underline"
      >
        {value}
      </a>
      <button
        type="button"
        onClick={onCopy}
        aria-label={`Copy ${value}`}
        className="shrink-0 rounded p-1 text-ash transition-colors hover:text-gold"
      >
        <Copy className="h-3.5 w-3.5" />
      </button>
    </p>
  );
}
