"use client";

import { CoinSwapIcon } from "@moebicon/pro/icons/coin-swap";
import { CoinsPlusIcon } from "@moebicon/pro/icons/coins-plus";
import { HomeIcon } from "@moebicon/pro/icons/home";
import { ReceiptIcon } from "@moebicon/pro/icons/receipt";
import { ShieldCheckIcon } from "@moebicon/pro/icons/shield-check";
import { WalletIcon } from "@moebicon/pro/icons/wallet";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useState } from "react";
import { useQuietScrollbar } from "@/components/app/quiet-scrollbar";
import { ConnectDialog } from "@/components/app/connect-dialog";
import { Action, Notice } from "@/components/app/ui";
import { LiveMark } from "@/components/icons/live-mark";
import { GlassTabBar } from "@/components/moebui/glass-tab-bar";
import { useEbb } from "@/lib/app/store";
import { shortAddress } from "@/lib/app/wallets";
import { useIssuerClock } from "@/lib/issuer-clock";
import { stage } from "@/lib/site";

const nav = [
  { href: "/home", label: "Home", icon: HomeIcon },
  { href: "/exit", label: "Sell", icon: CoinSwapIcon },
  { href: "/earn", label: "Buy", icon: CoinsPlusIcon },
  { href: "/claims", label: "Activity", icon: ReceiptIcon },
  { href: "/proof", label: "Proof", icon: ShieldCheckIcon },
];

function IssuerStatus() {
  const clock = useIssuerClock();
  return (
    <p className="tabular flex items-center gap-2 whitespace-nowrap text-[13px] text-muted">
      <span className={`size-2 rounded-full ${clock?.open ? "bg-mint" : "bg-[#e08a1e]"}`} />
      {clock ? <span><span className="max-sm:hidden">Fund </span><span className="max-sm:inline-block max-sm:first-letter:uppercase">{clock.open ? "open" : "closed"}</span> until {clock.at}</span> : "Fund hours"}
    </p>
  );
}

/** Which network this is, so nobody takes the money for real. A second line on phones, a chip on wider screens. */
function Network() {
  return (
    <p title={stage.long} className="flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium text-text max-sm:-order-1 sm:min-h-11 sm:rounded-[13px] sm:border sm:border-line sm:bg-white sm:px-3.5 sm:text-[14px]">
      <img src="/icons/xlm.svg" alt="" width={20} height={20} className="size-4 sm:size-5" />
      <span className="sr-only">{stage.short}</span>
      <span aria-hidden>Testnet</span>
    </p>
  );
}

function Wallet() {
  const ebb = useEbb();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Action tone={ebb.connected ? "paper" : "brand"} onClick={() => setOpen(true)} disabled={!ebb.ready || ebb.opening} className="!min-h-11 !rounded-[13px] !px-3.5 !text-[14px]">
        <WalletIcon size={18} variant="solid" animate="press" className={ebb.wallet ? "max-sm:hidden" : undefined} />
        <span className="whitespace-nowrap">{ebb.opening ? "Setting up…" : !ebb.connected ? "Connect" : ebb.wallet ? shortAddress(ebb.wallet.address) : <>Demo<span className="max-sm:hidden"> account</span></>}</span>
      </Action>
      <ConnectDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { problem } = useEbb();
  useQuietScrollbar();
  const item = (n: (typeof nav)[number]) => {
    const on = path.startsWith(n.href);
    return (
      <Link
        key={n.href}
        href={n.href}
        aria-current={on ? "page" : undefined}
        className={`flex items-center gap-3 rounded-[14px] px-3.5 py-3 text-[15px] transition-colors ${on ? "bg-white font-medium text-brand" : "text-white/80 hover:bg-white/10 hover:text-white"}`}
      >
        <n.icon size={22} variant="solid" animate="press" />
        {n.label}
      </Link>
    );
  };

  return (
    <div data-app className="on-paper min-h-[calc(100*var(--dvh))] bg-paper text-text lg:grid lg:grid-cols-[232px_minmax(0,1fr)]">
      <aside className="grain relative isolate hidden bg-ultra p-4 text-white lg:sticky lg:top-0 lg:flex lg:h-[calc(100*var(--dvh))] lg:flex-col lg:gap-8">
        <Link href="/" className="relative flex items-center gap-3 px-2 pt-2">
          <LiveMark size={32} />
          <span className="text-[20px] tracking-[-0.05em]">Ebb Finance</span>
        </Link>
        <nav aria-label="App" className="relative flex flex-col gap-1">{nav.map((n) => item(n))}</nav>
        <p className="relative mt-auto rounded-[16px] border border-white/15 p-3.5 text-[12px] leading-[1.55] text-white/70">
          {stage.short}. {stage.long}
        </p>
      </aside>

      <div className="relative flex min-w-0 flex-col">
        <div className="sticky top-0 z-30 bg-ultra pt-1.5">
          <div className="flex items-center justify-between gap-3 rounded-t-[36px] bg-paper px-4 py-3 text-brand sm:px-8 lg:rounded-tr-none">
            <Link href="/" aria-label="Ebb Finance, home" className="-m-[7px] grid size-11 place-items-center lg:hidden">
              <LiveMark size={30} />
            </Link>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <IssuerStatus />
              <Network />
            </div>
            <Wallet />
          </div>
        </div>
        <main id="main" className={`mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-5 px-4 pb-32 pt-2 sm:px-8 lg:pb-16 ${path === "/home" ? "" : "lg:pt-8"}`}>
          {problem && <Notice tone="bad">{problem}</Notice>}
          {children}
          {/* The sidebar carries this note on a wide window. */}
          <p className="mx-auto max-w-[46ch] pt-2 text-center text-[13px] text-muted lg:hidden">{stage.short}. {stage.long}</p>
        </main>
      </div>

      <GlassTabBar
        aria-label="App"
        items={nav.map((n) => ({ value: n.href, ...n }))}
        value={nav.find((n) => path.startsWith(n.href))?.href}
        className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 mx-auto max-w-[420px] lg:hidden"
      />
    </div>
  );
}
