"use client";

import { useEffect, useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { ArrowRight, Radio } from "lucide-react";

import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

import { RelayPreview } from "./relay-preview";

/** Relay entry — members go straight to the relay; visitors get a teaser. */
export function RelayEntry() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        router.replace("/relay");
      } else {
        setChecking(false);
      }
    });
  }, [router]);

  if (checking) {
    return <p className="py-16 text-center font-mono text-sm text-ash">Tuning in…</p>;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="vessel flex flex-col items-start gap-4 rounded-lg p-6 md:p-8">
        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-mercury/30 bg-mercury/10">
          <Radio className="h-5 w-5 text-mercury" />
        </div>
        <div>
          <p className="heading-display text-xl text-gold">The coast, in conversation</p>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-ash">
            Relay is the community radio room of the exchange — open channels for the Central Coast
            plus private direct messages between verified members. Browse the channels below; log in
            to tune in and transmit.
          </p>
        </div>
        <Button asChild className="w-full sm:w-auto">
          <Link href="/login?next=%2Frelay">
            Log in to join the conversation <ArrowRight className="ml-1.5 h-4 w-4" />
          </Link>
        </Button>
      </div>
      <RelayPreview />
    </div>
  );
}
