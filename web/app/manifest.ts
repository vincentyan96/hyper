import type { MetadataRoute } from "next";

import { getCopy, t } from "@/lib/data";

// Required for output: "export"
export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  const copy = getCopy();
  return {
    name: t(copy, "site_name"),
    short_name: t(copy, "site_name"),
    description: t(copy, "tagline"),
    lang: "zh-Hant-TW",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f6f4ef",
    theme_color: "#0c2240",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
