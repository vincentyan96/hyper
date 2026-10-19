"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import HyMark from "@/components/HyMark";
import { EtfIcon, HomeIcon, InfoIcon, MarketIcon, PortfolioIcon, StockIcon } from "@/components/Icons";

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
  { key: "home", href: "/", match: (p: string) => p === "/", Icon: HomeIcon, color: "text-brand" },
  { key: "market", href: "/market/", match: (p: string) => p.startsWith("/market"), Icon: MarketIcon, color: "text-market" },
  { key: "stocks", href: "/stocks/", match: (p: string) => p.startsWith("/stock"), Icon: StockIcon, color: "text-stock" },
  { key: "etfs", href: "/etfs/", match: (p: string) => p.startsWith("/etf"), Icon: EtfIcon, color: "text-etf" },
  { key: "portfolio", href: "/portfolio/", match: (p: string) => p.startsWith("/portfolio"), Icon: PortfolioIcon, color: "text-portfolio" },
] as const;

// Top bar: brand | section links (sm and up) | calculation notes.
// On phones the section links move to a bottom tab bar within thumb reach.
export default function SiteHeader({ siteName, labels }: { siteName: string; labels: NavLabels }) {
  const path = usePathname();
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-rule bg-surface/85 backdrop-blur supports-[backdrop-filter]:bg-surface/70">
        <nav className="mx-auto flex h-14 max-w-5xl items-center gap-6 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2 text-ink" aria-label={siteName}>
            <HyMark className="h-7 w-auto" />
            <span className="text-[15px] font-semibold tracking-wide">{siteName}</span>
          </Link>
          <ul className="hidden flex-1 items-center gap-1 sm:flex">
            {SECTIONS.slice(1).map((s) => {
              const active = s.match(path);
              return (
                <li key={s.key}>
                  <Link
                    href={s.href}
                    aria-current={active ? "page" : undefined}
                    className={`rounded-lg px-3 py-2 text-sm transition-colors ${active ? `bg-paper font-semibold ${s.color}` : "text-ink-soft hover:bg-paper hover:text-ink"}`}
                  >
                    {labels[s.key]}
                  </Link>
                </li>
              );
            })}
          </ul>
          <Link
            href="/about/"
            aria-label={labels.about}
            title={labels.about}
            className="ml-auto flex size-10 items-center justify-center rounded-lg text-ink-soft transition-colors hover:bg-paper hover:text-ink sm:ml-0"
          >
            <InfoIcon size={20} />
          </Link>
        </nav>
      </header>
      <nav
        aria-label={siteName}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-rule bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
      >
        <ul className="grid grid-cols-5">
          {SECTIONS.map((s) => {
            const active = s.match(path);
            return (
              <li key={s.key}>
                <Link
                  href={s.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] ${active ? `font-semibold ${s.color}` : "text-muted"}`}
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
