import type { Metadata, Viewport } from "next";

import DelayNotice from "@/components/DelayNotice";
import ServiceWorker from "@/components/ServiceWorker";
import SiteHeader from "@/components/SiteHeader";
import Splash from "@/components/Splash";
import { getContent } from "@/lib/content";
import { getCopy, getStatus, t } from "@/lib/data";
import { SPLASH_SEEN_KEY } from "@/lib/splash";
import { THEME_SCRIPT } from "@/lib/colorScheme";

import "./globals.css";

const copy = getCopy();
const content = getContent();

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
    { media: "(prefers-color-scheme: light)", color: "#f8f9fb" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0d13" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-Hant-TW" suppressHydrationWarning>
      <head>
        {/* light or dark before first paint (lib/theme.ts) */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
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
            watch: t(copy, "nav_short_watch"),
            about: t(copy, "nav_about"),
          }}
          guide={{ ...content.color_guide, mood: content.mood }}
          themeLabels={{
            toggle: t(copy, "theme_toggle"),
            system: t(copy, "theme_system"),
            light: t(copy, "theme_light"),
            dark: t(copy, "theme_dark"),
          }}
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
        <main className="mx-auto max-w-3xl px-4 pb-28 pt-4 sm:px-6 sm:pb-24 sm:pt-8">
          {children}
        </main>
      </body>
    </html>
  );
}
