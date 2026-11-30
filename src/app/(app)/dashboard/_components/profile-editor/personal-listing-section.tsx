"use client";

import Link from "next/link";

import { ArrowUpRight, EyeOff, Radio, ShieldCheck, Smartphone } from "lucide-react";

import { Button } from "@/components/ui/button";

interface PersonalListingSectionProps {
  showInDirectory: boolean;
  profileId: string;
  mobileVerified: boolean;
  isVerified: boolean;
  onToggle: (live: boolean) => void;
}

/**
 * The individual's way into the directory: a single opt-in that lists their
 * public profile (name, skills, location, ratings) under the People tab.
 * No ABN, no specialty slots — that's the business flow below.
 */
export function PersonalListingSection({
  showInDirectory,
  profileId,
  mobileVerified,
  isVerified,
  onToggle,
}: PersonalListingSectionProps) {
  const eligible = mobileVerified && isVerified;

  return (
    <section className="vessel rounded-lg p-5 sm:p-6">
      <h2 className="text-base font-medium text-gold">Your personal listing</h2>
      <p className="mt-1 text-sm text-ash">
        One switch lists you in the directory under{" "}
        <strong className="text-parchment">People</strong> — your name, skills, location and ratings
        from your public profile. No ABN, no business details. Running a business instead? Claim a
        specialty below and you&apos;ll appear under Businesses.
      </p>

      {!eligible && (
        <div className="mt-4 rounded border border-sun/30 bg-sun/[0.05] p-4">
          <p className="text-sm font-medium text-parchment">Verify first — then go live</p>
          <p className="mt-1 text-xs leading-relaxed text-ash">
            The directory only lists verified members, so people know who they&apos;re dealing with.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {!mobileVerified && (
              <Button asChild variant="secondary" size="sm" className="min-h-[40px]">
                <Link href="/verify-mobile">
                  <Smartphone className="mr-1.5 h-3.5 w-3.5" /> Verify your mobile
                </Link>
              </Button>
            )}
            {!isVerified && (
              <Button asChild variant="secondary" size="sm" className="min-h-[40px]">
                <Link href="/dashboard?tab=profile&profileSection=trust">
                  <ShieldCheck className="mr-1.5 h-3.5 w-3.5" /> Verify your identity
                </Link>
              </Button>
            )}
          </div>
        </div>
      )}

      {eligible &&
        (showInDirectory ? (
          <div className="mt-4 rounded border border-ok/40 bg-ok/[0.05] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="relative flex h-3 w-3">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-60" />
                  <span className="relative inline-flex h-3 w-3 rounded-full bg-ok" />
                </span>
                <div>
                  <p className="text-sm font-medium text-parchment">Live in the directory</p>
                  <p className="mt-0.5 text-xs text-ash">
                    You appear under People — anyone can find and contact you.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Link
                  href={`/pros/${profileId}`}
                  target="_blank"
                  className="inline-flex items-center gap-1 text-xs font-medium text-sun underline-offset-2 hover:underline"
                >
                  View live listing <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={() => onToggle(false)}
                  className="text-xs text-ash underline-offset-2 transition-colors hover:text-gold hover:underline"
                >
                  Hide
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-4 rounded border border-line bg-inset/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <EyeOff className="h-4 w-4 text-ash" />
                <div>
                  <p className="text-sm font-medium text-parchment">Not listed</p>
                  <p className="mt-0.5 text-xs text-ash">
                    You&apos;re hidden from the directory right now.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onToggle(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded border border-ok/40 bg-ok/10 px-3 py-1.5 text-xs font-medium text-ok transition-colors hover:bg-ok/20"
              >
                <Radio className="h-3.5 w-3.5" /> Go live in the directory
              </button>
            </div>
          </div>
        ))}
    </section>
  );
}
