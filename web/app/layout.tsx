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
  themeColor: "#f8fafc",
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
        <header className="border-b border-gray-200 bg-white">
          <nav className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
            <Link href="/" className="text-lg font-bold text-gray-900">
              {t(copy, "site_name")}
            </Link>
            <Link href="/about/" className="text-sm font-medium text-blue-700 underline-offset-4 hover:underline">
              {t(copy, "about_link")}
            </Link>
          </nav>
        </header>
        <main className="mx-auto max-w-2xl px-4 pb-16 pt-6">{children}</main>
      </body>
    </html>
  );
}
