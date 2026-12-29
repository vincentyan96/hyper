"use client";

import { useEffect, useState } from "react";

// The page's title moves into the top bar once its own heading has scrolled out of sight, so a long
// page (a stock, the market) always says what it is about.
export default function HeaderTitle({ path }: { path: string }) {
  const [title, setTitle] = useState("");
  const [shown, setShown] = useState(false);
  useEffect(() => {
    setShown(false);
    const h1 = document.querySelector<HTMLElement>("main h1:not(.sr-only)");
    if (!h1) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        const above = !entry.isIntersecting && entry.boundingClientRect.top < 56;
        if (above) setTitle(h1.dataset.title ?? h1.textContent ?? "");
        setShown(above);
      },
      { rootMargin: "-56px 0px 0px 0px" },
    );
    io.observe(h1);
    return () => io.disconnect();
  }, [path]);
  return (
    <span
      aria-hidden="true"
      className={`header-title pointer-events-none absolute left-1/2 max-w-[42%] truncate text-[15px] font-semibold text-ink sm:hidden ${shown ? "header-title-on" : ""}`}
    >
      {title}
    </span>
  );
}
