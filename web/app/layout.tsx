import type { Metadata, Viewport } from "next";

import AuthGate from "@/components/AuthGate";
import AuthProvider from "@/components/AuthProvider";
import CloudSync from "@/components/CloudSync";
import InstallPrompt from "@/components/InstallPrompt";
import ServiceWorker from "@/components/ServiceWorker";
import SearchPanel from "@/components/SearchPanel";
import Silk from "@/components/Silk";
import SiteHeader from "@/components/SiteHeader";
import Splash from "@/components/Splash";
import Toaster from "@/components/Toaster";
import { authErrors } from "@/lib/auth/copy";
import { getContent } from "@/lib/content";
import { getCopy, t } from "@/lib/data";
import { FIRST_VISIT_SCRIPT } from "@/lib/firstVisit";
import { MoveArrival } from "@/lib/sharedMove";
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
  // iPhone "Add to Home Screen": full screen, the site name (HYalpha) as the icon label
  appleWebApp: {
    capable: true,
    title: t(copy, "site_name"),
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // the background runs under the notch and home indicator; .page-edge and the bars keep clear of them
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4eeec" },
    { media: "(prefers-color-scheme: dark)", color: "#0f0f0f" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-Hant-TW" suppressHydrationWarning>
      <head>
        {/* a first visit to the home page starts with the introduction */}
        <script dangerouslySetInnerHTML={{ __html: FIRST_VISIT_SCRIPT }} />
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
        <Silk />
        <AuthProvider>
        <ServiceWorker />
        <CloudSync />
        <Splash
          alt={t(copy, "splash_alt")}
          tagline={t(copy, "splash_tagline")}
        />
        {/* sign-in / sign-up on a first visit, revealed when the splash fades */}
        <AuthGate
          text={{
            title: t(copy, "auth_title"),
            lead: t(copy, "auth_lead"),
            google: t(copy, "auth_google"),
            line: t(copy, "auth_line"),
            or: t(copy, "auth_or"),
            email_label: t(copy, "auth_email_label"),
            email_placeholder: t(copy, "auth_email_placeholder"),
            email_send: t(copy, "auth_email_send"),
            email_sent: t(copy, "auth_email_sent"),
            privacy: t(copy, "auth_privacy"),
            skip: t(copy, "auth_skip"),
            skip_hint: t(copy, "auth_skip_hint"),
            errors: authErrors(copy),
          }}
        />
        <SiteHeader
          siteName={t(copy, "site_name")}
          labels={{
            home: t(copy, "nav_short_home"),
            market: t(copy, "nav_short_market"),
            stocks: t(copy, "nav_short_stocks"),
            etfs: t(copy, "nav_short_etfs"),
            custom: t(copy, "nav_short_custom"),
            about: t(copy, "nav_about"),
            watch: t(copy, "watch_title"),
          }}
          guide={{ ...content.color_guide, mood: content.mood }}
          account={{
            close: t(copy, "sheet_close"),
            account: t(copy, "auth_account"),
            panel: t(copy, "account_panel"),
            signed_in_as: t(copy, "auth_signed_in_as"),
            signed_out: t(copy, "auth_signed_out"),
            sign_in: t(copy, "auth_sign_in"),
            sign_out: t(copy, "auth_sign_out"),
            sync_working: t(copy, "auth_sync_working"),
            sync_ok: t(copy, "auth_sync_ok"),
            sync_failed: t(copy, "auth_sync_failed"),
            sign_out_note: t(copy, "auth_sign_out_note"),
            sign_out_failed: t(copy, "auth_sign_out_failed"),
            privacy: t(copy, "auth_privacy"),
          }}
          searchLabel={t(copy, "search_open")}
          themeLabels={{
            title: t(copy, "theme_title"),
            dark_mode: t(copy, "theme_dark_mode"),
            following: t(copy, "theme_following"),
            follow: t(copy, "theme_follow"),
          }}
        />
        {/* bottom padding clears the phone tab bar */}
        <main className="mx-auto page-edge max-w-3xl pb-32 pt-7 sm:pb-20 sm:pt-12">
          {children}
        </main>
        <MoveArrival />
        <Toaster />
        <SearchPanel
          text={{
            open: t(copy, "search_open"),
            placeholder: t(copy, "home_search_placeholder"),
            watch: t(copy, "watch_title"),
            pages: t(copy, "search_pages"),
            stocks: t(copy, "nav_short_stocks"),
            groups: t(copy, "search_groups"),
            count: t(copy, "search_count"),
            none: t(copy, "search_none"),
            failed: t(copy, "search_failed"),
            close: t(copy, "search_cancel"),
          }}
          pages={[
            { href: "/", title: t(copy, "nav_short_home") },
            { href: "/market/", title: t(copy, "market_title") },
            { href: "/market/index/", title: t(copy, "move_title") },
            { href: "/stocks/", title: t(copy, "stocks_title") },
            { href: "/watchlist/", title: t(copy, "watch_title") },
            { href: "/custom/", title: t(copy, "custom_title") },
            { href: "/glossary/", title: content.glossary_page.nav },
          ]}
        />
        <InstallPrompt
          text={{
            title: t(copy, "install_title"),
            lead: t(copy, "install_lead"),
            install: t(copy, "install_button"),
            ios_1: t(copy, "install_ios_1"),
            ios_2: t(copy, "install_ios_2"),
            in_app: t(copy, "install_in_app"),
            open: t(copy, "install_open"),
            close: t(copy, "install_close"),
          }}
        />
        </AuthProvider>
      </body>
    </html>
  );
}
