import type { Metadata, Viewport } from "next";
import { Fraunces } from "next/font/google";

import DelayNotice from "@/components/DelayNotice";
import ServiceWorker from "@/components/ServiceWorker";
import SiteHeader from "@/components/SiteHeader";
import Splash from "@/components/Splash";
import { getContent } from "@/lib/content";
import { getCopy, getStatus, t } from "@/lib/data";
import { SPLASH_SEEN_KEY } from "@/lib/splash";

import "./globals.css";

const copy = getCopy();
const content = getContent();

// Display face for headings and numbers; self-hosted at build time, Latin only (Chinese uses the system font)
const fraunces = Fraunces({
  subsets: ["latin"],
  weight: ["500", "600"],
  display: "swap",
  variable: "--font-fraunces",
});

export const metadata: Metadata = {
  title: {
    default: t(copy, "site_name"),
    template: `%s｜${t(copy, "site_name")}`,
  },
  applicationName: t(copy, "site_name"),
  icons: {
    // light and dark versions of the mark, following the system setting (spec 2.4)
    icon: [
      {
        url: "/icons/favicon-32.png",
        sizes: "32x32",
        type: "image/png",
        media: "(prefers-color-scheme: light)",
      },
      {
        url: "/icons/favicon-32-dark.png",
        sizes: "32x32",
        type: "image/png",
        media: "(prefers-color-scheme: dark)",
      },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  // iPhone "Add to Home Screen": full screen, HYPER as the icon label
  appleWebApp: {
    capable: true,
    title: t(copy, "site_name"),
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0c2240" },
    { media: "(prefers-color-scheme: dark)", color: "#0a1424" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="zh-Hant-TW"
      suppressHydrationWarning
      className={fraunces.variable}
    >
      <head>
        {/* runs before paint so the splash does not flash on later page loads in the session */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(sessionStorage.getItem("${SPLASH_SEEN_KEY}"))document.documentElement.classList.add("${SPLASH_SEEN_KEY}")}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-dvh antialiased">
        <ServiceWorker />
        <Splash
          alt={t(copy, "splash_alt")}
          brand={t(copy, "splash_brand")}
          tagline={t(copy, "splash_tagline")}
        />
        <SiteHeader
          siteName={t(copy, "site_name")}
          labels={{
            home: t(copy, "nav_short_home"),
            market: t(copy, "nav_short_market"),
            stocks: t(copy, "nav_short_stocks"),
            etfs: t(copy, "nav_short_etfs"),
            portfolio: t(copy, "nav_short_portfolio"),
            about: t(copy, "nav_about"),
          }}
          guide={{ ...content.color_guide, mood: content.mood }}
        />
        {/* bottom padding clears the phone tab bar */}
        <DelayNotice
          status={getStatus()}
          text={{
            title: t(copy, "delay_title"),
            note: t(copy, "delay_note"),
            items: {
              quotes: t(copy, "delay_quotes"),
              foreign: t(copy, "delay_foreign"),
              margin: t(copy, "delay_margin"),
              news: t(copy, "delay_news"),
            },
          }}
        />
        <main className="mx-auto max-w-3xl px-4 pb-32 pt-6 sm:px-6 sm:pb-24 sm:pt-10">
          {children}
        </main>
      </body>
    </html>
  );
}
