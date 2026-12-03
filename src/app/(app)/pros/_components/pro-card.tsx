import Link from "next/link";

import {
  ArrowLeftRight,
  Award,
  Briefcase,
  Building2,
  Gift,
  Globe,
  Lock,
  MapPin,
  Shield,
  Star,
} from "lucide-react";

import { NodeAvatar } from "@/app/(app)/exchange/_components/node-avatar";
import { formatAbn } from "@/lib/abn";
import { exchangeModeLabel } from "@/lib/exchange-modes";
import {
  attributeHighlights,
  getProfession,
  parseAttributes,
  professionDisplayLabel,
} from "@/lib/professions";
import type { DirectoryProfile } from "@/lib/public-content";

const MAX_SPECIALTIES = 2;
const MAX_EXCHANGES = 2;
const MAX_CONTACT_CHIPS = 2;
const MAX_SKILLS = 3;

function clamp<T>(items: T[], max: number): { shown: T[]; extra: number } {
  return { shown: items.slice(0, max), extra: Math.max(0, items.length - max) };
}

export function ProCard({ pro }: { pro: DirectoryProfile }) {
  const specialties = clamp(pro.specialties, MAX_SPECIALTIES);
  const exchanges = clamp(pro.acceptedExchanges, MAX_EXCHANGES);
  const skills = clamp(pro.skills, MAX_SKILLS);
  const contactChips = clamp(
    [
      ...(pro.contact.website ? [{ key: "website", label: "website" }] : []),
      ...pro.contact.socials.map((platform) => ({ key: platform, label: platform })),
    ],
    MAX_CONTACT_CHIPS
  );
  const hasContact = pro.contact.phone || pro.contact.email || pro.contact.website;
  const hasBadges =
    pro.specialties.length > 0 ||
    pro.acceptedExchanges.length > 0 ||
    contactChips.shown.length > 0 ||
    pro.skills.length > 0;

  return (
    <Link
      href={`/pros/${pro.handle ?? pro.id}`}
      className="vessel flex h-full min-w-0 flex-col gap-2.5 p-3 transition-colors hover:bg-raise sm:p-4"
    >
      <div className="flex items-center gap-2.5">
        <NodeAvatar
          avatarUrl={pro.avatarUrl}
          name={pro.businessName || pro.fullName}
          ratingAvg={pro.ratingAvg}
          ratingCount={pro.ratingCount}
          accountType={pro.accountType}
          size={40}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <h3 className="truncate text-sm font-bold text-gold">
              {pro.businessName || pro.fullName || "anonymous"}
            </h3>
            {pro.isVerified && <Shield className="h-3.5 w-3.5 shrink-0 text-ok" />}
          </div>
          {pro.accountType === "business" && (
            <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] uppercase tracking-wider text-sun">
              <Building2 className="h-3 w-3" /> business
            </span>
          )}
        </div>
      </div>

      {pro.accountType === "business" && pro.abn && (
        <p className="truncate text-[11px] text-ash">
          ABN {formatAbn(pro.abn)}
          {pro.abnVerified && (
            <span className="ml-1 inline-flex items-center gap-0.5 text-ok">
              <Shield className="h-3 w-3" /> verified
            </span>
          )}
        </p>
      )}

      {pro.accountType === "individual" && pro.audienceSize != null && (
        <p className="truncate text-[11px] text-orchid">
          reaches ~{pro.audienceSize.toLocaleString()} people
        </p>
      )}

      <div className="space-y-1 text-[11px] text-parchment">
        {pro.ratingCount > 0 && (
          <span className="flex items-center gap-1">
            <Star className="h-3 w-3 shrink-0 text-sun" />
            <span className="truncate">
              {pro.ratingAvg.toFixed(1)} ({pro.ratingCount} review
              {pro.ratingCount !== 1 ? "s" : ""})
            </span>
          </span>
        )}
        {pro.jobsCompleted > 0 && (
          <span className="flex items-center gap-1">
            <Briefcase className="h-3 w-3 shrink-0" />
            <span className="truncate">{pro.jobsCompleted} completed</span>
          </span>
        )}
        {pro.giveawaysCompleted > 0 && (
          <span className="flex items-center gap-1 text-ember">
            <Gift className="h-3 w-3 shrink-0" />
            <span className="truncate">{pro.giveawaysCompleted} given back</span>
          </span>
        )}
        {pro.locationName && (
          <span className="flex items-center gap-1">
            <MapPin className="h-3 w-3 shrink-0" />
            <span className="truncate">{pro.locationName}</span>
          </span>
        )}
        {pro.credentials.length > 0 && (
          <span className="flex items-center gap-1">
            <Award className="h-3 w-3 shrink-0" />
            <span className="truncate">
              {pro.credentials.length} credential{pro.credentials.length !== 1 ? "s" : ""}
            </span>
          </span>
        )}
        {hasContact && (
          <span className="flex items-center gap-1 text-ash">
            <Lock className="h-3 w-3 shrink-0" />
            <span className="truncate">contact on listing</span>
          </span>
        )}
      </div>

      {pro.directoryBio && <p className="line-clamp-2 text-xs text-ash">{pro.directoryBio}</p>}

      {hasBadges && (
        <div className="mt-auto flex flex-col gap-2 pt-1">
          {pro.specialties.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5" aria-label="Professions">
              {specialties.shown.map((specialty) => {
                const profession = getProfession(specialty.profession);
                const highlights = profession
                  ? attributeHighlights(profession, parseAttributes(specialty.attributes))
                  : [];
                return (
                  <span
                    key={specialty.profession}
                    className="max-w-full truncate rounded-md border border-aero/25 bg-aero/[0.04] px-2 py-1 text-[11px] font-medium text-aero"
                  >
                    {professionDisplayLabel(specialty.profession)}
                    {highlights.length > 0 && (
                      <span className="font-normal text-ash"> · {highlights[0]}</span>
                    )}
                  </span>
                );
              })}
              {specialties.extra > 0 && (
                <span className="text-[11px] text-ash">+{specialties.extra} more</span>
              )}
            </div>
          )}

          {pro.acceptedExchanges.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5" aria-label="Accepted exchange">
              {exchanges.shown.map((mode) => (
                <span
                  key={mode}
                  className="inline-flex items-center gap-1 rounded border border-sun/25 bg-sun/[0.05] px-2 py-1 text-[11px] text-sun"
                >
                  <ArrowLeftRight className="h-3 w-3" />
                  {exchangeModeLabel(mode)}
                </span>
              ))}
              {exchanges.extra > 0 && (
                <span className="text-[11px] text-ash">+{exchanges.extra} more</span>
              )}
            </div>
          )}

          {contactChips.shown.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {contactChips.shown.map((chip) => (
                <span
                  key={chip.key}
                  className="inline-flex items-center gap-1 rounded border border-line bg-raise px-2 py-1 text-[11px] capitalize text-ash"
                >
                  <Globe className="h-3 w-3" />
                  {chip.label}
                </span>
              ))}
              {contactChips.extra > 0 && (
                <span className="text-[11px] text-ash">+{contactChips.extra} more</span>
              )}
            </div>
          )}

          {pro.skills.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {skills.shown.map((s) => (
                <span
                  key={s.name}
                  className="max-w-full truncate rounded border border-line bg-raise px-2 py-1 text-[11px] text-parchment"
                >
                  {s.name}
                </span>
              ))}
              {skills.extra > 0 && (
                <span className="text-[11px] text-ash">+{skills.extra} more</span>
              )}
            </div>
          )}
        </div>
      )}
    </Link>
  );
}
