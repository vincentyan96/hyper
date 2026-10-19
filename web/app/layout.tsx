import type { Metadata, Viewport } from "next";

import ServiceWorker from "@/components/ServiceWorker";
import SiteHeader from "@/components/SiteHeader";
import Splash from "@/components/Splash";
import { getCopy, t } from "@/lib/data";
import { SPLASH_SEEN_KEY } from "@/lib/splash";

import "./globals.css";

const copy = getCopy();

export const metadata: Metadata = {
  title: { default: t(copy, "site_name"), template: `%s｜${t(copy, "site_name")}` },
  description: t(copy, "tagline"),
  applicationName: t(copy, "site_name"),
  icons: {
    icon: [{ url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  // iPhone "Add to Home Screen": full screen, HYPER as the icon label
  appleWebApp: { capable: true, title: t(copy, "site_name"), statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f3f5f9",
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
        <ServiceWorker />
        <Splash alt={t(copy, "splash_alt")} brand={t(copy, "splash_brand")} tagline={t(copy, "splash_tagline")} />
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
        />
        {/* bottom padding clears the phone tab bar */}
        <main className="mx-auto max-w-3xl px-4 pb-32 pt-6 sm:px-6 sm:pb-24 sm:pt-10">{children}</main>
      </body>
    </html>
  );
}
