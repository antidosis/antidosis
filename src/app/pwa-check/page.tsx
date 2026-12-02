import type { Metadata } from "next";

import { PwaCheckClient } from "./pwa-check-client";

export const metadata: Metadata = {
  title: "PWA install check",
  robots: { index: false, follow: false },
};

export default function PwaCheckPage() {
  return <PwaCheckClient />;
}
