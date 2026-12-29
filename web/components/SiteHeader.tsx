"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import ColorGuide, { type ColorGuideText } from "@/components/ColorGuide";
import HeaderTitle from "@/components/HeaderTitle";
import HyMark from "@/components/HyMark";
import StocksTab from "@/components/StocksTab";
import ThemeToggle from "@/components/ThemeToggle";
import { useFlags } from "@/lib/flags";
import {
  EtfIcon,
  HomeIcon,
  MarketIcon,
  CustomIcon,
  StockIcon,
} from "@/components/Icons";

export interface NavLabels {
  home: string;
  market: string;
  stocks: string;
  etfs: string;
  custom: string;
  about: string;
  /** the bubble raised by a long press on the stock tab */
  watch: string;
}

const SECTIONS = [
  {
    key: "home",
    href: "/",
    match: (p: string) => p === "/",
    Icon: HomeIcon,
  },
  {
    key: "market",
    href: "/market/",
    match: (p: string) => p.startsWith("/market"),
    Icon: MarketIcon,
  },
  {
    key: "stocks",
    href: "/stocks/",
    // the watchlist is a view of the stock list
    match: (p: string) => p.startsWith("/stock") || p.startsWith("/watchlist"),
    Icon: StockIcon,
  },
  {
    key: "etfs",
    href: "/etfs/",
    match: (p: string) => p.startsWith("/etf"),
    Icon: EtfIcon,
    // shown only while the etf switch is on (closed for the free trial)
    flag: "etf",
  },
  {
    key: "custom",
    href: "/custom/",
    match: (p: string) => p.startsWith("/custom"),
    Icon: CustomIcon,
  },
] as const;

// Top bar: brand | section links (sm and up) | ⓘ colour guide (with links to the notes and glossary).
// On phones the section links move to a bottom tab bar within thumb reach.
export default function SiteHeader({
  siteName,
  labels,
  guide,
  themeLabels,
}: {
  siteName: string;
  labels: NavLabels;
  guide: ColorGuideText;
  themeLabels: React.ComponentProps<typeof ThemeToggle>["labels"];
}) {
  const path = usePathname();
  const flags = useFlags();
  const sections = SECTIONS.filter((s) => !("flag" in s) || flags[s.flag]);
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-rule bg-paper text-ink">
        <nav className="relative mx-auto flex h-14 max-w-5xl items-center gap-6 px-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2 text-ink"
            aria-label={siteName}
          >
            <HyMark className="h-6 w-auto" />
            <span className="text-[17px] font-semibold tracking-tight">
              {siteName}
            </span>
          </Link>
          <ul className="hidden flex-1 items-center gap-1 sm:flex">
            {sections.slice(1).map((s) => {
              const active = s.match(path);
              return (
                <li key={s.key}>
                  <Link
                    href={s.href}
                    aria-current={active ? "page" : undefined}
                    className={`rounded-full px-3.5 py-1.5 text-sm transition-colors ${active ? "bg-ink/[0.06] font-semibold text-ink dark:bg-white/10" : "text-ink-soft hover:text-ink"}`}
                  >
                    {labels[s.key]}
                  </Link>
                </li>
              );
            })}
          </ul>
          <HeaderTitle path={path} />
          <span className="ml-auto flex items-center sm:ml-0">
            <ThemeToggle labels={themeLabels} />
            <ColorGuide
              text={guide}
              buttonClass="flex size-10 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-ink/[0.06] hover:text-ink"
            />
          </span>
        </nav>
      </header>
      <nav
        aria-label={siteName}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-rule bg-paper pb-[env(safe-area-inset-bottom)] sm:hidden"
      >
        <ul className="grid auto-cols-fr grid-flow-col">
          {sections.map((s) => {
            const active = s.match(path);
            const className = `flex h-14 flex-col items-center justify-center gap-0.5 text-xs transition-colors ${active ? "tab-on font-semibold text-ink" : "text-muted"}`;
            const content = (
              <>
                <s.Icon size={21} />
                {labels[s.key]}
              </>
            );
            return (
              <li key={s.key}>
                {s.key === "stocks" ? (
                  <StocksTab
                    href={s.href}
                    path={path}
                    watchLabel={labels.watch}
                    aria-current={active ? "page" : undefined}
                    className={className}
                  >
                    {content}
                  </StocksTab>
                ) : (
                  <Link href={s.href} aria-current={active ? "page" : undefined} className={className}>
                    {content}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
