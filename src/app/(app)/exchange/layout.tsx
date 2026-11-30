import { Suspense } from "react";
import type { ReactNode } from "react";

import { ExchangeNav } from "./_components/exchange-nav";
import { LegacyBandRedirect } from "./_components/legacy-band-redirect";

export default function ExchangeLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto max-w-[1440px] px-4 pb-16 md:px-6 lg:px-8">
      <Suspense fallback={null}>
        <LegacyBandRedirect />
      </Suspense>
      <header className="flex flex-col gap-6 py-8 md:py-10">
        <div className="max-w-2xl">
          <p className="mb-3 font-mono text-xs uppercase tracking-[0.18em] text-mercury">
            Community exchange network
          </p>
          <h1 className="heading-display text-3xl text-gold md:text-4xl">
            One network. Every local exchange.
          </h1>
          <p className="mt-3 max-w-xl text-base leading-relaxed text-ash">
            Requests, trusted people and community conversation—without jumping between products.
          </p>
        </div>
      </header>
      <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-8">
        <aside className="min-w-0">
          <ExchangeNav />
        </aside>
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
