import { ChevronLeft } from "lucide-react";
import Link from "next/link";

// Back to the list a detail page belongs to; an installed PWA has no browser back button.
export default function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="-ml-2 flex size-11 shrink-0 items-center justify-center rounded-full text-ink-soft hover:text-ink"
    >
      <ChevronLeft size={22} aria-hidden="true" />
    </Link>
  );
}
