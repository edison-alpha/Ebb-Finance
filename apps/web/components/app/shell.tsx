"use client";

import { BankIcon } from "@moebicon/pro/icons/bank";
import { FileTextIcon } from "@moebicon/pro/icons/file-text";
import { CoinSwapIcon } from "@moebicon/pro/icons/coin-swap";
import { HandCoinIcon } from "@moebicon/pro/icons/hand-coin";
import { HomeIcon } from "@moebicon/pro/icons/home";
import { ShieldCheckIcon } from "@moebicon/pro/icons/shield-check";
import { motion, MotionConfig } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { AccountButton } from "@/components/app/account-menu";
import { Pill } from "@/components/app/moves";
import { useQuietScrollbar } from "@/components/app/quiet-scrollbar";
import { Toasts } from "@/components/app/toasts";
import { Notice } from "@/components/app/ui";
import { LiveMark } from "@/components/icons/live-mark";
import { GlassTabBar } from "@/components/moebui/glass-tab-bar";
import { useEbb } from "@/lib/app/store";
import { useIssuerClock } from "@/lib/issuer-clock";
import { links, stage } from "@/lib/site";

const nav = [
  { href: "/home", label: "Home", icon: HomeIcon },
  { href: "/funds", label: "Funds", icon: BankIcon },
  { href: "/exit", label: "Trade", icon: CoinSwapIcon },
  { href: "/lenders", label: "For lenders", short: "Lenders", icon: HandCoinIcon },
  { href: "/proof", label: "Proof", icon: ShieldCheckIcon },
];

/** Trade has an address for each side, Proof has one for the live orders, and every fund has its own. */
const isOn = (href: string, path: string) => path.startsWith(href) || (href === "/exit" && path.startsWith("/earn")) || (href === "/proof" && path.startsWith("/live")) || (href === "/funds" && path.startsWith("/fund/"));

function IssuerStatus() {
  const clock = useIssuerClock();
  return (
    <p className="tabular flex items-center gap-2 whitespace-nowrap text-[13px] text-muted">
      <span className={`size-2 rounded-full ${clock?.open ? "bg-mint" : "bg-amber"}`} />
      {clock ? `Test fund ${clock.open ? "open" : "closed"} until ${clock.at}` : "Fund hours"}
    </p>
  );
}

/** Which network this is, so nobody takes the money for real. */
function Network() {
  return (
    <p title={stage.long} className="flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full bg-card px-3.5 text-[14px] font-medium">
      <img src="/icons/xlm.svg" alt="" width={20} height={20} className="size-5" />
      <span className="sr-only">{stage.short}</span>
      <span aria-hidden>Testnet</span>
    </p>
  );
}

/** Stays in the bottom corners of a wide screen: the docs on the left, the fund's hours on the right. */
function Corner() {
  return (
    <footer className="pointer-events-none fixed inset-x-3 bottom-3 z-20 flex items-center justify-between *:pointer-events-auto max-lg:hidden">
      <a href={links.docs} target="_blank" rel="noreferrer" title="Docs" className="grid size-9 place-items-center rounded-full bg-card text-muted transition-colors hover:bg-paper hover:text-text">
        <FileTextIcon size={18} variant="solid" />
        <span className="sr-only">Docs (opens in a new tab)</span>
      </a>
      <div className="flex h-9 items-center rounded-full bg-card px-3">
        <IssuerStatus />
      </div>
    </footer>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { problem } = useEbb();
  useQuietScrollbar();

  return (
    <MotionConfig reducedMotion="user">
    <div data-app className="flex min-h-[calc(100*var(--dvh))] flex-col bg-ink text-text">
      {/* The root of its own layout, so the sliding pill ignores how far the page was scrolled. */}
      <motion.header layoutRoot className="sticky top-0 z-30 bg-ink">
        <div className="mx-auto flex min-h-[68px] w-full max-w-[1360px] items-center gap-3 px-4 sm:px-8 lg:gap-6">
          <Link href="/" aria-label="Ebb Finance, home" className="flex min-h-11 min-w-11 shrink-0 items-center gap-2.5">
            <LiveMark size={30} className="text-[#3d22e6]" />
            <span className="text-[19px] tracking-[-0.05em] sm:max-xl:hidden">Ebb Finance</span>
          </Link>
          <nav aria-label="App" className="flex gap-1 max-lg:hidden">
            {nav.map((n) => {
              const on = isOn(n.href, path);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={on ? "page" : undefined}
                  className={`relative isolate flex min-h-11 items-center rounded-full px-4 text-[16px] font-medium transition-colors ${on ? "text-text" : "text-muted hover:text-text"}`}
                >
                  {on && <Pill id="nav" radius={22} className="bg-paper" />}
                  {n.label}
                </Link>
              );
            })}
          </nav>
          <div className="flex min-w-0 flex-1 items-center justify-end max-sm:hidden">
            <Network />
          </div>
          <div className="ml-auto"><AccountButton /></div>
        </div>
      </motion.header>
      <Toasts />

      <main id="main" className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-5 px-4 pb-32 pt-5 sm:px-8 lg:pb-16 lg:pt-8">
        {problem && <Notice tone="bad">{problem}</Notice>}
        {children}
        {/* Phones have the bar of pages at the bottom, so these sit at the end of the page instead of in the corner. */}
        <div className="mt-auto flex justify-center pt-4 lg:hidden"><IssuerStatus /></div>
        <p className="mx-auto max-w-[60ch] text-center text-[13px] text-muted lg:hidden">{stage.short}. {stage.long}{" "}
          <a href={links.docs} target="_blank" rel="noreferrer" className="relative text-link underline underline-offset-3 after:absolute after:-inset-x-2 after:-inset-y-3">Read the docs</a>
        </p>
      </main>
      <Corner />

      <GlassTabBar
        aria-label="App"
        items={nav.map(({ short, ...n }) => ({ value: n.href, ...n, label: short ?? n.label }))}
        value={nav.find((n) => isOn(n.href, path))?.href ?? ""}
        className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 mx-auto max-w-[420px] lg:hidden"
      />
    </div>
    </MotionConfig>
  );
}
