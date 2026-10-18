import type { Metadata, Viewport } from "next";
import Link from "next/link";

import Splash from "@/components/Splash";
import { getCopy, t } from "@/lib/data";
import { SPLASH_SEEN_KEY } from "@/lib/splash";

import "./globals.css";

const copy = getCopy();

export const metadata: Metadata = {
  title: { default: t(copy, "site_name"), template: `%s｜${t(copy, "site_name")}` },
  description: t(copy, "tagline"),
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f7f6f3",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-Hant-TW" suppressHydrationWarning>
      <head>
        {/* runs before paint so the splash does not flash on later page loads in the session */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(sessionStorage.getItem("${SPLASH_SEEN_KEY}"))document.documentElement.classList.add("${SPLASH_SEEN_KEY}")}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-dvh antialiased">
        <Splash alt={t(copy, "splash_alt")} />
        <header className="border-b border-rule">
          <nav className="mx-auto flex max-w-2xl items-center justify-between px-5 py-3">
            <Link href="/" aria-label={t(copy, "site_name")} className="flex items-center text-ink">
              {/* eslint-disable-next-line @next/next/no-img-element -- static export, no image optimizer */}
              <img src="/brand/hy-mark.png" alt="" width={34} height={29} />
            </Link>
            <div className="flex items-center gap-5 text-sm">
              <Link href="/market/" className="text-muted hover:text-ink">
                {t(copy, "nav_market")}
              </Link>
              <Link href="/portfolio/" className="text-muted hover:text-ink">
                {t(copy, "nav_portfolio")}
              </Link>
              <Link href="/about/" className="text-muted hover:text-ink">
                {t(copy, "about_link")}
              </Link>
            </div>
          </nav>
        </header>
        <main className="mx-auto max-w-2xl px-5 pb-20 pt-8">{children}</main>
      </body>
    </html>
  );
}
