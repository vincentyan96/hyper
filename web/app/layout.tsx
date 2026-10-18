import type { Metadata, Viewport } from "next";
import Link from "next/link";

import Splash, { SPLASH_SEEN_KEY } from "@/components/Splash";
import { getCopy, t } from "@/lib/data";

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
        <Splash alt={t(copy, "splash_alt")} skipLabel={t(copy, "splash_skip")} />
        <header className="border-b border-rule">
          <nav className="mx-auto flex max-w-2xl items-center justify-between px-5 py-3">
            <Link href="/" className="flex items-center gap-2.5 text-ink">
              {/* eslint-disable-next-line @next/next/no-img-element -- static export, no image optimizer */}
              <img src="/brand/hy-mark.png" alt="" width={29} height={24} />
              <span className="text-[15px] font-semibold tracking-wide">{t(copy, "site_name")}</span>
            </Link>
            <Link href="/about/" className="text-sm text-muted hover:text-ink">
              {t(copy, "about_link")}
            </Link>
          </nav>
        </header>
        <main className="mx-auto max-w-2xl px-5 pb-20 pt-8">{children}</main>
      </body>
    </html>
  );
}
