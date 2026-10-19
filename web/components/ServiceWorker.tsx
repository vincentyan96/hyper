"use client";

import { useEffect } from "react";

// Register the offline service worker (public/sw.js) in production builds only,
// so local development always shows fresh files.
export default function ServiceWorker() {
  useEffect(() => {
    if (
      process.env.NODE_ENV !== "production" ||
      !("serviceWorker" in navigator)
    )
      return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // offline support is optional; the site works without it
    });
  }, []);
  return null;
}
