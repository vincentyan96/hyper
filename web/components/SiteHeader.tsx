"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { HomeIcon, InfoIcon } from "@/components/Icons";

interface Props {
  siteName: string;
  homeLabel: string;
  aboutLabel: string;
}

const ICON_BUTTON =
  "flex size-10 items-center justify-center rounded-lg border border-rule bg-surface text-ink-soft transition-colors hover:border-ink/30 hover:text-ink";

// Sticky top bar: home button (all pages except home) | HY mark | calculation notes
export default function SiteHeader({ siteName, homeLabel, aboutLabel }: Props) {
  const isHome = usePathname() === "/";
  return (
    <header className="sticky top-0 z-40 border-b border-rule bg-paper/90 backdrop-blur supports-[backdrop-filter]:bg-paper/75">
      <nav className="mx-auto grid h-16 max-w-3xl grid-cols-[2.5rem_1fr_2.5rem] items-center px-5">
        {isHome ? (
          <span />
        ) : (
          <Link href="/" aria-label={homeLabel} title={homeLabel} className={ICON_BUTTON}>
            <HomeIcon size={20} />
          </Link>
        )}
        <Link href="/" aria-label={siteName} className="justify-self-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- static export, no image optimizer */}
          <img src="/brand/hy-mark.png" alt="" width={36} height={30} />
        </Link>
        <Link href="/about/" aria-label={aboutLabel} title={aboutLabel} className={ICON_BUTTON}>
          <InfoIcon size={20} />
        </Link>
      </nav>
    </header>
  );
}
