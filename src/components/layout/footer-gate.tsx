"use client";

import { usePathname } from "next/navigation";

import { Footer } from "./footer";

/**
 * The Relay is a full-height chat surface — a marketing footer below it just
 * adds scroll and distracts. Everywhere else the footer renders as normal.
 */
export function FooterGate() {
  const pathname = usePathname();
  if (pathname?.startsWith("/relay") || pathname?.startsWith("/terminal")) return null;
  return <Footer />;
}
