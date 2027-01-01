"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import AccountButton, { type AccountText } from "@/components/AccountButton";
import ColorGuide, { type ColorGuideText } from "@/components/ColorGuide";
import HeaderTitle from "@/components/HeaderTitle";
import HyMark from "@/components/HyMark";
import { openSearch } from "@/components/SearchPanel";
import StocksTab from "@/components/StocksTab";
import { ThemeSwitch, type ThemeText } from "@/components/ThemeSwitch";
import {
  EtfIcon,
  HomeIcon,
  MarketIcon,
  CustomIcon,
  StockIcon,
} from "@/components/Icons";
import { useFlags } from "@/lib/flags";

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
  account,
  searchLabel,
}: {
  siteName: string;
  labels: NavLabels;
  guide: ColorGuideText;
  account: AccountText;
  searchLabel: string;
  themeLabels: ThemeText;
}) {
  const path = usePathname();
  const flags = useFlags();
  // the ETF section has a place in the menu only while it is open
  const sections = SECTIONS.filter((s) => s.key !== "etfs" || flags.etf);
  const at = sections.findIndex((s) => s.match(path));
  return (
    <>
      <header className="glass sticky top-0 z-40 border-b text-ink">
        <nav className="relative mx-auto flex h-14 page-edge max-w-[66rem] items-center gap-6">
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
          <span className="-mr-2.5 ml-auto flex items-center sm:ml-0">
            <button type="button" onClick={openSearch} aria-label={searchLabel} title={`${searchLabel}（⌘K）`} className="hidden size-10 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-ink/[0.06] hover:text-ink sm:flex">
              <Search size={19} aria-hidden="true" />
            </button>
            {/* narrower screens have it in the account panel */}
            <span className="mx-2.5 hidden md:flex">
              <ThemeSwitch label={themeLabels.dark_mode} trackHeight={24} />
            </span>
            <ColorGuide
              text={guide}
              buttonClass="flex size-10 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-ink/[0.06] hover:text-ink"
            />
            <AccountButton text={account} theme={themeLabels} />
          </span>
        </nav>
      </header>
      {/* content fades out under the floating bar */}
      <div aria-hidden="true" className="nav-fade sm:hidden" />
      <div className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 flex items-center gap-2 sm:hidden">
      <nav aria-label={siteName} className="glass float min-w-0 flex-1 rounded-full border p-1">
        <ul className="relative grid auto-cols-fr grid-flow-col">
          {at >= 0 && <li aria-hidden="true" className="nav-thumb" style={{ width: `${100 / sections.length}%`, translate: `${at * 100}% 0` }} />}
          {sections.map((s) => {
            const active = s.match(path);
            const className = `relative z-[1] flex h-13 flex-col items-center justify-center gap-0.5 text-[11px] transition-colors ${active ? "tab-on font-semibold text-ink" : "text-muted"}`;
            const content = (
              <>
                <s.Icon size={20} />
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
      <button type="button" onClick={openSearch} aria-label={searchLabel} className="glass float flex size-[3.875rem] shrink-0 items-center justify-center rounded-full border text-ink">
        <Search size={22} aria-hidden="true" />
      </button>
      </div>
    </>
  );
}
