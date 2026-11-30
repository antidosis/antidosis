import type { Metadata } from "next";

import { BandHeader } from "../_components/band-header";
import { RelayEntry } from "../_components/relay-entry";

export const metadata: Metadata = {
  title: "Relay — The Exchange",
  description:
    "The community relay: open local channels and private messages between verified Central Coast members.",
  alternates: { canonical: "https://antidosis.com/exchange/relay" },
};

export default function ExchangeRelayPage() {
  return (
    <>
      <BandHeader
        code="03"
        title="Relay"
        description="Join local channels and direct messages with other verified members."
      />
      <RelayEntry />
    </>
  );
}
