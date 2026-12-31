"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { href: "/proof", label: "Test the rules" },
  { href: "/live", label: "Live orders" },
];

/** Proof has two pages. Each keeps its own address, so links to either still work. */
export function ProofTabs() {
  const path = usePathname();
  return (
    <nav aria-label="Proof" className="grid grid-cols-2 gap-1 rounded-[14px] bg-paper p-1 sm:w-[340px]">
      {tabs.map((t) => {
        const on = path.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={on ? "page" : undefined}
            className={`flex min-h-11 items-center justify-center rounded-[11px] px-2 text-[14px] font-medium transition-colors ${on ? "bg-raised" : "text-muted hover:text-text"}`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
