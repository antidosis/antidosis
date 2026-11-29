"use client";

import { type ReactNode, useEffect, useMemo, useState } from "react";

import { Download, Loader2, Share2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { CopyLinkButton } from "@/components/ui/copy-link";
import { useToast } from "@/components/ui/toast";
import {
  BUSINESS_CARD_TEXTURES,
  formatAbnDisplay,
  renderBusinessCardSvg,
  type BusinessCardTexture,
} from "@/lib/business-card";
import {
  businessPresenceLine,
  parseBusinessSocialLinks,
  type BusinessSocialLink,
} from "@/lib/business-links";
import { exchangeModeLabel, parseExchangeModes } from "@/lib/exchange-modes";
import { professionDisplayLabel } from "@/lib/professions";
import { qrCodeDataUrl } from "@/lib/qr";
import { downloadSvgAsPng, fetchSiteLogoDataUrl, formatRatingLine } from "@/lib/share-card";
import { useApi } from "@/lib/swr-config";
import { cn } from "@/lib/utils";

interface ShareBusinessCardProps {
  profile: {
    id: string;
    /** Public @handle — the card links to the short /pros/<handle> URL. */
    handle?: string | null;
    fullName: string | null;
    businessName: string | null;
    avatarUrl: string | null;
    locationName: string | null;
    businessPhone: string | null;
    businessEmail: string | null;
    businessSocialLinks?: string | BusinessSocialLink[] | null;
    abn: string | null;
    isVerified: boolean;
    ratingAvg: number;
    ratingCount: number;
    acceptedExchanges: string[];
  };
  /** Optional trailing content in the material row (e.g. reveal stats). */
  actions?: ReactNode;
}

interface SpecialtyRecord {
  id: string;
  profession: string;
  headline: string | null;
  slot: number;
}

/** The editor hands links over as an array; the API stores them as JSON text. */
function presenceLinksFrom(raw: ShareBusinessCardProps["profile"]["businessSocialLinks"]) {
  if (typeof raw === "string" || raw == null) return parseBusinessSocialLinks(raw);
  return raw.filter(
    (link): link is BusinessSocialLink =>
      typeof link?.platform === "string" &&
      typeof link?.url === "string" &&
      Boolean(link.platform.trim()) &&
      Boolean(link.url.trim())
  );
}

/**
 * The directory listing's own card. Deliberately not the connection card:
 * texture-led materials (carbon, titanium, circuit, topo, aurora), the
 * trading name leads, and the listing's accepted exchange forms are on the
 * face — it reads as a business card, not a profile card.
 */
export function ShareBusinessCard({ profile, actions }: ShareBusinessCardProps) {
  const { toast } = useToast();
  const [sharing, setSharing] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [texture, setTexture] = useState<BusinessCardTexture>(BUSINESS_CARD_TEXTURES[0]);
  const { data: specialtiesData } = useApi<{ specialties: SpecialtyRecord[] }>(
    "/api/v1/profiles/me/specialties"
  );

  const specialties = useMemo(
    () => (specialtiesData?.specialties ?? []).filter((specialty) => specialty.slot === 1),
    [specialtiesData]
  );
  const name = profile.businessName || profile.fullName || "Antidosis listing";
  const specialtyLabels = useMemo(
    () => specialties.map((specialty) => professionDisplayLabel(specialty.profession)),
    [specialties]
  );
  const acceptLabels = useMemo(
    () => parseExchangeModes(profile.acceptedExchanges).map(exchangeModeLabel),
    [profile.acceptedExchanges]
  );
  const presenceLine = useMemo(
    () => businessPresenceLine(presenceLinksFrom(profile.businessSocialLinks)),
    [profile.businessSocialLinks]
  );
  const listingSlug = profile.handle || profile.id;
  const listingUrl = `${window.location.origin}/pros/${listingSlug}`;
  const contactLine =
    [profile.locationName, profile.businessPhone, profile.businessEmail]
      .filter(Boolean)
      .join("  ·  ") || "Central Coast NSW";
  const ratingLine = formatRatingLine(profile.ratingAvg, profile.ratingCount);

  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    qrCodeDataUrl(listingUrl)
      .then((dataUrl) => {
        if (!cancelled) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [listingUrl]);

  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetchSiteLogoDataUrl()
      .then((logo) => {
        if (!cancelled) setLogoDataUrl(logo);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // One SVG is the single source of truth: the display view renders it
  // directly, and download/share rasterise the exact same markup — what you
  // see is literally what you get.
  const cardSvg = useMemo(
    () =>
      renderBusinessCardSvg({
        name,
        subtitle: specialtyLabels[0] ?? "Directory listing",
        line: `${contactLine}${ratingLine ? `  ·  ${ratingLine}` : ""}`,
        specialties: specialtyLabels,
        accepts: acceptLabels,
        abn: profile.abn ? formatAbnDisplay(profile.abn) : null,
        presence: presenceLine || null,
        qrDataUrl,
        cta: "Find us in the Antidosis directory.",
        url: `antidosis.com/pros/${listingSlug}`,
        texture,
        logoDataUrl,
      }),
    [
      name,
      specialtyLabels,
      contactLine,
      ratingLine,
      acceptLabels,
      profile.abn,
      listingSlug,
      presenceLine,
      qrDataUrl,
      texture,
      logoDataUrl,
    ]
  );

  async function nativeShare() {
    setSharing(true);
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${name} on the Antidosis directory`,
          text: "Find this business on the Antidosis local exchange directory.",
          url: listingUrl,
        });
      } else {
        await navigator.clipboard.writeText(listingUrl);
        toast("Listing link copied", "success");
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      toast("Couldn't share the card — copy the link instead", "error");
    } finally {
      setSharing(false);
    }
  }

  async function downloadCard() {
    setDownloading(true);
    try {
      await downloadSvgAsPng(cardSvg, `antidosis-listing-${profile.id.slice(0, 8)}-card.png`);
      toast("Business card downloaded as PNG", "success");
    } catch {
      toast("Couldn't create the card — please try another browser", "error");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div>
      <div className="mb-2.5 flex items-center gap-1.5">
        <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.2em] text-ash">
          Material
        </span>
        {BUSINESS_CARD_TEXTURES.map((option) => (
          <button
            key={option.id}
            type="button"
            title={`${option.label} card`}
            aria-pressed={texture.id === option.id}
            aria-label={`${option.label} card material`}
            onClick={() => setTexture(option)}
            className={cn(
              "h-6 w-6 rounded-md border transition-transform",
              texture.id === option.id ? "scale-110 border-gold" : "border-line hover:scale-105"
            )}
            style={{ backgroundColor: option.base, backgroundImage: option.cssBackground }}
          />
        ))}
        {actions && <span className="ml-auto flex items-center">{actions}</span>}
      </div>

      {/* The exact SVG that download/share rasterise — display can never drift
          from the saved card. */}
      <div
        className="overflow-hidden rounded-xl border [&>svg]:block [&>svg]:h-auto [&>svg]:w-full"
        style={{ borderColor: `${texture.accent}40`, backgroundColor: texture.base }}
        dangerouslySetInnerHTML={{ __html: cardSvg }}
      />

      <div className="mt-3 flex flex-wrap gap-2">
        <CopyLinkButton url={listingUrl} label="Copy listing link" />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={nativeShare}
          disabled={sharing}
        >
          {sharing ? (
            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
          ) : (
            <Share2 className="mr-1.5 h-3.5 w-3.5" />
          )}
          Share
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={downloadCard}
          disabled={downloading}
        >
          {downloading ? (
            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
          ) : (
            <Download className="mr-1.5 h-3.5 w-3.5" />
          )}
          Card image
        </Button>
      </div>
    </div>
  );
}
