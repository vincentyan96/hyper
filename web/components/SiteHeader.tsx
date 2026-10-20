"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import ColorGuide, { type ColorGuideText } from "@/components/ColorGuide";
import HyMark from "@/components/HyMark";
import {
  EtfIcon,
  HomeIcon,
  MarketIcon,
  PortfolioIcon,
  StockIcon,
} from "@/components/Icons";

export interface NavLabels {
  home: string;
  market: string;
  stocks: string;
  etfs: string;
  portfolio: string;
  about: string;
}

// Each section has its own hue (globals.css) so people can tell where they are.
const SECTIONS = [
  {
    key: "home",
    href: "/",
    match: (p: string) => p === "/",
    Icon: HomeIcon,
    color: "text-brand",
  },
  {
    key: "market",
    href: "/market/",
    match: (p: string) => p.startsWith("/market"),
    Icon: MarketIcon,
    color: "text-market",
  },
  {
    key: "stocks",
    href: "/stocks/",
    match: (p: string) => p.startsWith("/stock"),
    Icon: StockIcon,
    color: "text-stock",
  },
  {
    key: "etfs",
    href: "/etfs/",
    match: (p: string) => p.startsWith("/etf"),
    Icon: EtfIcon,
    color: "text-etf",
  },
  {
    key: "portfolio",
    href: "/portfolio/",
    match: (p: string) => p.startsWith("/portfolio"),
    Icon: PortfolioIcon,
    color: "text-portfolio",
  },
] as const;

// Top bar: brand | section links (sm and up) | ⓘ colour guide (with links to the notes and glossary).
// On phones the section links move to a bottom tab bar within thumb reach.
export default function SiteHeader({
  siteName,
  labels,
  guide,
}: {
  siteName: string;
  labels: NavLabels;
  guide: ColorGuideText;
}) {
  const path = usePathname();
  return (
    <>
      <header className="sticky top-0 z-40 bg-navy/95 text-white backdrop-blur supports-[backdrop-filter]:bg-navy/85">
        <nav className="mx-auto flex h-14 max-w-5xl items-center gap-6 px-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2 text-white"
            aria-label={siteName}
          >
            <HyMark className="h-7 w-auto" />
            <span className="font-display text-[17px] font-semibold tracking-[0.08em]">
              {siteName}
            </span>
          </Link>
          <ul className="hidden flex-1 items-center gap-1 sm:flex">
            {SECTIONS.slice(1).map((s) => {
              const active = s.match(path);
              return (
                <li key={s.key}>
                  <Link
                    href={s.href}
                    aria-current={active ? "page" : undefined}
                    className={`rounded-full px-3.5 py-1.5 text-sm transition-colors ${active ? "bg-white/12 font-semibold text-gold" : "text-white/75 hover:bg-white/8 hover:text-white"}`}
                  >
                    {labels[s.key]}
                  </Link>
                </li>
              );
            })}
          </ul>
          <ColorGuide
            text={guide}
            buttonClass="ml-auto flex size-10 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/10 hover:text-white sm:ml-0"
          />
        </nav>
      </header>
      <nav
        aria-label={siteName}
        className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] z-40 rounded-2xl border border-rule/70 bg-surface/90 shadow-[0_12px_32px_-12px_rgb(12_34_64/0.35)] backdrop-blur sm:hidden"
      >
        <ul className="grid grid-cols-5">
          {SECTIONS.map((s) => {
            const active = s.match(path);
            return (
              <li key={s.key}>
                <Link
                  href={s.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] transition-colors ${active ? `font-semibold ${s.color}` : "text-muted"}`}
                >
                  <s.Icon size={22} />
                  {labels[s.key]}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
