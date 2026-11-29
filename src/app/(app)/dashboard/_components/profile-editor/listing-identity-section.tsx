import type { ComponentProps } from "react";

import Link from "next/link";

import {
  ArrowUpRight,
  Building2,
  EyeOff,
  FileText,
  Mail,
  Phone,
  Radio,
  ShieldCheck,
} from "lucide-react";
import type { Control, FieldErrors, UseFormRegister, UseFormSetValue } from "react-hook-form";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { AcceptedExchangesSection } from "./accepted-exchanges-section";
import { SectionCard } from "./section-card";
import type { ProfileFormData } from "./types";
import { RevealStatsDisclosure } from "../reveal-analytics";
import { ShareBusinessCard } from "../share-business-card";

interface ListingIdentitySectionProps {
  register: UseFormRegister<ProfileFormData>;
  setValue: UseFormSetValue<ProfileFormData>;
  control: Control<ProfileFormData>;
  errors: FieldErrors<ProfileFormData>;
  abnVerified: boolean;
  showInDirectory: boolean;
  /** Own profile id, used for the "view live listing" deep link. */
  profileId: string;
  /** Profile data for the embedded business card. */
  shareProfile: ComponentProps<typeof ShareBusinessCard>["profile"];
  /** Marks the form dirty when accepted-exchange chips change. */
  onExchangesChanged: () => void;
}

/**
 * The directory tab's answer to the public tab's Identity section: the
 * listing's identity fields on the left, the shareable business card as the
 * right-hand aside — the same layout members already learned on their public
 * profile. The aside uses the space under the wide card for the listing's
 * accepted-exchange chips, so the tab doesn't grow another full section.
 */
export function ListingIdentitySection({
  register,
  setValue,
  control,
  errors,
  abnVerified,
  showInDirectory,
  profileId,
  shareProfile,
  onExchangesChanged,
}: ListingIdentitySectionProps) {
  return (
    <SectionCard
      tone="directory"
      title="Listing identity"
      description="How the business appears in the directory — trading name, ABN, live status and contact. Never your personal details."
      aside={
        <div className="space-y-4">
          <div>
            <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.2em] text-ash">
              Your business card
            </p>
            <ShareBusinessCard
              profile={shareProfile}
              actions={<RevealStatsDisclosure scope="listing" />}
            />
          </div>
          <AcceptedExchangesSection
            compact
            control={control}
            setValue={setValue}
            onChanged={onExchangesChanged}
          />
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="profile-businessName">
              <span className="inline-flex items-center gap-1.5 normal-case tracking-normal">
                <Building2 className="h-3.5 w-3.5 text-aero" /> Business name
              </span>
            </Label>
            <Input
              id="profile-businessName"
              {...register("businessName")}
              placeholder="e.g. Khoury Plumbing Co"
              maxLength={100}
              autoComplete="organization"
              className="text-base"
            />
            {errors.businessName && (
              <p className="text-xs text-bad">{errors.businessName.message}</p>
            )}
            <p className="text-xs text-ash">
              Your trading name — the directory shows this instead of your personal name.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="profile-abn">
              <span className="inline-flex items-center gap-1.5 normal-case tracking-normal">
                <FileText className="h-3.5 w-3.5 text-aero" /> ABN{" "}
                <span className="text-bad">*</span>
              </span>
            </Label>
            <Input
              id="profile-abn"
              {...register("abn")}
              placeholder="12 345 678 901"
              inputMode="numeric"
              className="text-base"
            />
            {errors.abn && <p className="text-xs text-bad">{errors.abn.message}</p>}
            {abnVerified ? (
              <p className="inline-flex items-center gap-1 text-xs text-ok">
                <ShieldCheck className="h-3 w-3" /> Confirmed against the Australian Business
                Register.
              </p>
            ) : (
              <p className="text-xs text-ash">
                11 digits, required for directory listings — appears on ATO (SERR) reports and
                business contracts.
              </p>
            )}
          </div>
        </div>

        {/* Live / hidden status — flips its whole face with the toggle */}
        {showInDirectory ? (
          <div className="rounded border border-ok/40 bg-ok/[0.05] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="relative flex h-3 w-3">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-60" />
                  <span className="relative inline-flex h-3 w-3 rounded-full bg-ok" />
                </span>
                <div>
                  <p className="text-sm font-medium text-parchment">Live in the directory</p>
                  <p className="mt-0.5 text-xs text-ash">
                    Anyone on the platform can find and contact you.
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
                  onClick={() => setValue("showInDirectory", false, { shouldDirty: true })}
                  className="text-xs text-ash underline-offset-2 transition-colors hover:text-gold hover:underline"
                >
                  Hide
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded border border-sun/30 bg-sun/[0.05] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <EyeOff className="h-4 w-4 text-sun" />
                <div>
                  <p className="text-sm font-medium text-parchment">Hidden from the directory</p>
                  <p className="mt-0.5 text-xs text-ash">
                    Your directory profile is not visible to the public right now.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setValue("showInDirectory", true, { shouldDirty: true })}
                className="inline-flex items-center gap-1.5 rounded border border-ok/40 bg-ok/10 px-3 py-1.5 text-xs font-medium text-ok transition-colors hover:bg-ok/20"
              >
                <Radio className="h-3.5 w-3.5" /> Go live
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 border-t border-line/40 pt-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="profile-businessPhone">
              <span className="inline-flex items-center gap-1.5 normal-case tracking-normal">
                <Phone className="h-3.5 w-3.5 text-aero" /> Business phone
              </span>
            </Label>
            <Input
              id="profile-businessPhone"
              {...register("businessPhone")}
              placeholder="02 XXXX XXXX"
              type="tel"
              autoComplete="tel"
              className="text-base"
            />
            {errors.businessPhone && (
              <p className="text-xs text-bad">{errors.businessPhone.message}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="profile-businessEmail">
              <span className="inline-flex items-center gap-1.5 normal-case tracking-normal">
                <Mail className="h-3.5 w-3.5 text-aero" /> Business email
              </span>
            </Label>
            <Input
              id="profile-businessEmail"
              {...register("businessEmail")}
              placeholder="bookings@yourbusiness.com.au"
              type="email"
              autoComplete="email"
              className="text-base"
            />
            {errors.businessEmail && (
              <p className="text-xs text-bad">{errors.businessEmail.message}</p>
            )}
          </div>
        </div>
      </div>
    </SectionCard>
  );
}
