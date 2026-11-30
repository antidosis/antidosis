"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { BookUser, Briefcase, Radio } from "lucide-react";

import { cn } from "@/lib/utils";

const BANDS: {
  href: string;
  label: string;
  code: string;
  icon: typeof Briefcase;
  subtitle: string;
  exact?: boolean;
}[] = [
  {
    href: "/exchange",
    label: "Needs",
    code: "01",
    icon: Briefcase,
    subtitle: "Local requests and offers",
    exact: true,
  },
  {
    href: "/exchange/directory",
    label: "Directory",
    code: "02",
    icon: BookUser,
    subtitle: "People and local businesses",
  },
  {
    href: "/exchange/relay",
    label: "Relay",
    code: "03",
    icon: Radio,
    subtitle: "Community conversations",
  },
];

export function ExchangeNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Exchange sections"
      className="flex snap-x gap-2 overflow-x-auto pb-2 lg:sticky lg:top-24 lg:flex-col lg:gap-0 lg:overflow-visible lg:rounded-lg lg:border lg:border-line lg:bg-surface/45 lg:p-2 lg:pb-2"
    >
      {BANDS.map((item) => {
        const isActive = item.exact ? pathname === item.href : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "group flex min-w-[210px] snap-start items-center gap-3 rounded-md border px-4 py-3.5 text-left transition-colors lg:min-w-0 lg:border-transparent",
              isActive
                ? "border-sun/35 bg-sun/[0.07] lg:border-sun/20"
                : "border-line bg-surface/35 hover:border-linehi hover:bg-surface/70"
            )}
          >
            <span
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-md border",
                isActive
                  ? "border-sun/30 bg-sun/10 text-sun"
                  : "border-line bg-inset text-ash group-hover:text-parchment"
              )}
            >
              <item.icon className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span
                className={cn(
                  "block text-sm font-medium",
                  isActive ? "text-gold" : "text-parchment"
                )}
              >
                {item.label}
              </span>
              <span className="mt-0.5 block text-xs leading-snug text-ash">{item.subtitle}</span>
            </span>
            <span
              className={cn(
                "hidden font-mono text-[11px] lg:block",
                isActive ? "text-sun" : "text-ash/50"
              )}
            >
              {item.code}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
