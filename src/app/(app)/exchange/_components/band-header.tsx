import type { ReactNode } from "react";

export function BandHeader({
  code,
  title,
  description,
  action,
}: {
  code: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-ash">
          Exchange / {code}
        </p>
        <h2 className="heading-display mt-1 text-2xl text-gold">{title}</h2>
        <p className="mt-1 text-sm leading-relaxed text-ash">{description}</p>
      </div>
      {action && <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">{action}</div>}
    </div>
  );
}
