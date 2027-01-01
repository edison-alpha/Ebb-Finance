"use client";

import type { IconComponent } from "@moebicon/pro";
import { BookOpenIcon } from "@moebicon/pro/icons/book-open";
import { LightbulbIcon } from "@moebicon/pro/icons/lightbulb";
import { RocketIcon } from "@moebicon/pro/icons/rocket";
import { WalletIcon } from "@moebicon/pro/icons/wallet";
import { BankIcon } from "@moebicon/pro/icons/bank";
import { CoinSwapIcon } from "@moebicon/pro/icons/coin-swap";
import { TagIcon } from "@moebicon/pro/icons/tag";
import { CartIcon } from "@moebicon/pro/icons/cart";
import { SendIcon } from "@moebicon/pro/icons/send";
import { HandCoinIcon } from "@moebicon/pro/icons/hand-coin";
import { HistoryIcon } from "@moebicon/pro/icons/history";
import { GitMergeIcon } from "@moebicon/pro/icons/git-merge";
import { PercentIcon } from "@moebicon/pro/icons/percent";
import { ClipboardListIcon } from "@moebicon/pro/icons/clipboard-list";
import { ChartUpIcon } from "@moebicon/pro/icons/chart-up";
import { BanknoteIcon } from "@moebicon/pro/icons/banknote";
import { ShieldCheckIcon } from "@moebicon/pro/icons/shield-check";
import { CheckCircleIcon } from "@moebicon/pro/icons/check-circle";
import { AlertTriangleIcon } from "@moebicon/pro/icons/alert-triangle";
import { SitemapIcon } from "@moebicon/pro/icons/sitemap";
import { SignatureIcon } from "@moebicon/pro/icons/signature";
import { TerminalIcon } from "@moebicon/pro/icons/terminal";
import { PackageIcon } from "@moebicon/pro/icons/package";
import { ServerIcon } from "@moebicon/pro/icons/server";
import { WindowIcon } from "@moebicon/pro/icons/window";
import { BooksIcon } from "@moebicon/pro/icons/books";
import { HelpCircleIcon } from "@moebicon/pro/icons/help-circle";
import { GaugeIcon } from "@moebicon/pro/icons/gauge";
import { MapIcon } from "@moebicon/pro/icons/map";
import { PaletteIcon } from "@moebicon/pro/icons/palette";
import { HeadsetIcon } from "@moebicon/pro/icons/headset";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { ArrowUpRightIcon } from "@moebicon/pro/icons/arrow-up-right";
import { MenuIcon } from "@moebicon/pro/icons/menu";
import { MoonIcon } from "@moebicon/pro/icons/moon";
import { SunIcon } from "@moebicon/pro/icons/sun";
import { CloseIcon } from "@moebicon/pro/icons/close";
import type { Navigation, SearchEntry } from "@/lib/docs";
import { Search } from "./search";

const guideIcons: Record<string, IconComponent> = {
  introduction: BookOpenIcon,
  "why-ebb": LightbulbIcon,
  quickstart: RocketIcon,
  wallet: WalletIcon,
  funds: BankIcon,
  sell: CoinSwapIcon,
  "full-price": TagIcon,
  buy: CartIcon,
  payouts: SendIcon,
  lenders: HandCoinIcon,
  activity: HistoryIcon,
  matching: GitMergeIcon,
  discounts: PercentIcon,
  orders: ClipboardListIcon,
  prices: ChartUpIcon,
  "cash-in": BanknoteIcon,
  security: ShieldCheckIcon,
  verification: CheckCircleIcon,
  errors: AlertTriangleIcon,
  architecture: SitemapIcon,
  contracts: SignatureIcon,
  setup: TerminalIcon,
  sdk: PackageIcon,
  api: ServerIcon,
  screens: WindowIcon,
  glossary: BooksIcon,
  faq: HelpCircleIcon,
  limitations: GaugeIcon,
  roadmap: MapIcon,
  brand: PaletteIcon,
  help: HeadsetIcon,
};

function Glyph({ slug }: { slug: string }) {
  const Icon = guideIcons[slug] ?? BookOpenIcon;
  return <Icon className="sidebar-icon" size={18} variant="solid" animate />;
}

export function Sidebar({ navigation, close }: { navigation: Navigation; close?: () => void }) {
  const current = usePathname().replace(/\/$/, "");
  return (
    <nav aria-label="Documentation">
      {navigation.map(({ group, links }) => (
        <div className="group" key={group}>
          <h2>{group}</h2>
          {links.map(({ slug, href, label }) => (
            <Link
              key={slug}
              href={href}
              aria-current={current === href.slice(0, -1) ? "page" : undefined}
              onClick={close}
            >
              <Glyph slug={slug} />
              <span className="sidebar-label">{label}</span>
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}

function toggleTheme() {
  const root = document.documentElement;
  const theme = root.dataset.theme === "dark" ? "light" : "dark";
  root.dataset.theme = theme;
  try {
    localStorage.setItem("theme", theme);
  } catch {
    /* Storage may be disabled. */
  }
}

type HeaderProps = { navigation: Navigation; entries: SearchEntry[]; appUrl: string };

export function Header({ navigation, entries, appUrl }: HeaderProps) {
  const drawer = useRef<HTMLDialogElement>(null);
  const dismiss = () => drawer.current?.close();
  const launch = (
    <a className="launch" href={appUrl} target="_blank" rel="noreferrer">
      Open app
      <ArrowUpRightIcon size={16} />
    </a>
  );
  return (
    <header>
      <div className="top">
        <div className="brand-area">
          <button className="icon menu" aria-label="Open menu" onClick={() => drawer.current?.showModal()}>
            <MenuIcon />
          </button>
          <Link className="brand" href="/" aria-label="Ebb Docs home">
            <span />
            Docs
          </Link>
        </div>
        <Search entries={entries} />
        <div className="actions">
          <button className="icon theme" aria-label="Toggle color theme" onClick={toggleTheme}>
            <MoonIcon className="moon" />
            <SunIcon className="sun" />
          </button>
          {launch}
        </div>
        <dialog
          className="drawer"
          aria-label="Menu"
          ref={drawer}
          onClick={(e) => {
            if (e.target === e.currentTarget) dismiss();
          }}
        >
          <div>
            <div className="drawer-top">
              {launch}
              <button className="icon" aria-label="Close menu" onClick={dismiss}>
                <CloseIcon />
              </button>
            </div>
            <Sidebar navigation={navigation} close={dismiss} />
          </div>
        </dialog>
      </div>
    </header>
  );
}
