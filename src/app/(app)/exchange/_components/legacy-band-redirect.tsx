"use client";

import { useEffect } from "react";

import { useRouter, useSearchParams } from "next/navigation";

/** Back-compat shim: /exchange?band=needs|directory|relay → path-based routes.
 * Needs keeps any other params (q, category, …); directory/relay map to their paths. */
export function LegacyBandRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const band = searchParams.get("band");
    if (!band) return;
    if (band === "directory" || band === "relay") {
      router.replace(`/exchange/${band}`);
      return;
    }
    const params = new URLSearchParams(searchParams.toString());
    params.delete("band");
    router.replace(`/exchange${params.size ? `?${params.toString()}` : ""}`);
  }, [router, searchParams]);

  return null;
}
