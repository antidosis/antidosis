"use client";

import Link from "next/link";

import { ArrowUpRight, EyeOff, Radio, ShieldCheck } from "lucide-react";

interface PersonalListingCardProps {
  accountType: "individual" | "business";
  showInDirectory: boolean;
  listInPeople: boolean;
  profileId: string;
  mobileVerified: boolean;
  isVerified: boolean;
  onToggle: (live: boolean) => void;
}

/**
 * Compact directory switch for the Identity panel — the small sibling of the
 * full PersonalListingSection on the directory tab. Individuals toggle their
 * People listing (showInDirectory); business accounts toggle the extra
 * opt-in that also lists their personal profile under People (listInPeople),
 * leaving the business listing untouched.
 */
export function PersonalListingCard({
  accountType,
  showInDirectory,
  listInPeople,
  profileId,
  mobileVerified,
  isVerified,
  onToggle,
}: PersonalListingCardProps) {
  const isBusiness = accountType === "business";
  const live = isBusiness ? showInDirectory && listInPeople : showInDirectory;
  const eligible = mobileVerified && isVerified;

  if (!eligible) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-sun/30 bg-sun/[0.05] px-3 py-2.5">
        <p className="text-xs text-ash">
          <ShieldCheck className="mr-1 inline h-3.5 w-3.5 text-sun" />
          Verify your mobile and identity to list this profile in the directory.
        </p>
        <Link
          href={!mobileVerified ? "/verify-mobile" : "/dashboard?tab=profile&profileSection=trust"}
          className="text-xs font-medium text-sun underline-offset-2 hover:underline"
        >
          {!mobileVerified ? "Verify mobile" : "Verify identity"}
        </Link>
      </div>
    );
  }

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 rounded border px-3 py-2.5 ${
        live ? "border-ok/40 bg-ok/[0.05]" : "border-line bg-inset/40"
      }`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {live ? (
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-60" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-ok" />
          </span>
        ) : (
          <EyeOff className="h-3.5 w-3.5 shrink-0 text-ash" />
        )}
        <div className="min-w-0">
          <p className="text-xs font-medium text-parchment">
            {live ? "Live in the directory" : "Not listed in the directory"}
          </p>
          <p className="text-[11px] leading-snug text-ash">
            {live
              ? isBusiness
                ? "Your personal profile also appears under People."
                : "Anyone on the platform can find and contact you."
              : isBusiness
                ? "List this personal profile under People as well."
                : "Switch on to appear under People in the directory."}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {live && (
          <Link
            href={`/pros/${profileId}`}
            target="_blank"
            className="inline-flex items-center gap-1 text-xs font-medium text-sun underline-offset-2 hover:underline"
          >
            View live listing <ArrowUpRight className="h-3 w-3" />
          </Link>
        )}
        <button
          type="button"
          onClick={() => onToggle(!live)}
          className={
            live
              ? "text-xs text-ash underline-offset-2 transition-colors hover:text-gold hover:underline"
              : "inline-flex min-h-[32px] items-center gap-1.5 rounded border border-ok/40 bg-ok/10 px-2.5 py-1 text-xs font-medium text-ok transition-colors hover:bg-ok/20"
          }
        >
          {!live && <Radio className="h-3 w-3" />}
          {live ? "Hide" : "Go live"}
        </button>
      </div>
    </div>
  );
}
