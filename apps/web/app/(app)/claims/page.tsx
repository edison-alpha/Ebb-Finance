"use client";

import { ChevronRightIcon } from "@moebicon/pro/icons/chevron-right";
import Link from "next/link";
import { useState } from "react";
import { Orders } from "@/components/app/book";
import { networkOf, PayoutDialog } from "@/components/app/payout";
import { chainName } from "@/components/app/token";
import { Action, Badge, Figures, Page, Pair, Panel, Segmented, TradePill } from "@/components/app/ui";
import { ChainIcon } from "@/components/icons/brand";
import { day, money, pctText, type Trade, waitDays } from "@/lib/app/model";
import { type Payout, useEbb } from "@/lib/app/store";
import { useNow } from "@/lib/app/use-now";

const empty = {
  all: { text: "Nothing has moved yet. Your first sale or purchase shows up here.", href: "/exit", action: "Sell fund shares" },
  sell: { text: "You have not sold any shares yet.", href: "/exit", action: "Sell fund shares" },
  buy: { text: "You have not bought any shares yet.", href: "/earn", action: "Buy fund shares" },
  sent: { text: "You have not sent any USDC to another network from this browser.", href: "/home", action: "Send it from Home" },
};

/** How many trades show at first, and how many more each time. */
const STEP = 8;

const sum = (trades: Trade[], key: "usdc" | "shares") => trades.reduce((n, t) => n + t[key], 0);

const row = "group flex w-full items-center gap-3 rounded-[16px] px-3 py-3.5 text-left transition-colors hover:bg-paper";
const arrow = <ChevronRightIcon size={18} className="shrink-0 text-muted transition-transform group-hover:translate-x-1" />;

const TradeRow = ({ trade: t }: { trade: Trade }) => (
  <Link href={`/claims/${t.id}`} className={row}>
    <Pair trade={t} />
    <span className="tabular min-w-0 flex-1 text-[16px]">
      <span className="font-medium">{t.side === "sell" ? `+${money(t.usdc)} USDC` : `+${money(t.shares)} ${t.fund}`}</span>
      <span className="block text-[14px] text-muted">
        {day(t.createdAt)}, {t.side === "sell" ? `${t.fund}, ${t.byFund ? "at full price" : `cost ${pctText(t.bps)}`}` : t.bps ? `${pctText(t.bps)} off` : "at full price"}
      </span>
    </span>
    <TradePill trade={t} />
    {arrow}
  </Link>
);

const SentRow = ({ payout: p, onOpen }: { payout: Payout; onOpen: () => void }) => (
  <button type="button" onClick={onOpen} className={row}>
    <span className="grid w-[52px] shrink-0 place-items-center"><ChainIcon name={networkOf(p)} size={32} /></span>
    <span className="tabular min-w-0 flex-1 text-[16px]">
      <span className="font-medium">-{money(p.amount)} USDC</span>
      <span className="block text-[14px] text-muted">{day(p.at)}, to {chainName(networkOf(p))}</span>
    </span>
    {p.arrived ? <Badge tone="good">Arrived</Badge> : p.failed ? <Badge tone="warn">Not delivered</Badge> : <Badge tone="busy">On its way</Badge>}
    {arrow}
  </button>
);

export default function ActivityPage() {
  const ebb = useEbb();
  const now = useNow();
  const [filter, setFilter] = useState<keyof typeof empty>("all");
  const [shown, setShown] = useState(STEP);
  /** The payment whose trip is open. */
  const [trip, setTrip] = useState<string | null>(null);
  const items = [
    ...ebb.trades.filter((t) => filter === "all" || t.side === filter).map((trade) => ({ at: trade.createdAt, trade, payout: null })),
    ...(filter === "all" || filter === "sent" ? ebb.payouts : []).map((payout) => ({ at: payout.at, trade: null, payout })),
  ].sort((a, b) => b.at - a.at);
  const sold = ebb.trades.filter((t) => t.side === "sell");

  return (
    <Page title="Your activity" body="What you sold, bought and sent, and what is still waiting.">
      {ebb.ready && ebb.trades.length > 0 && (
        <div className="grain relative isolate rounded-card bg-ultra p-5 text-white sm:px-7 sm:py-6">
          <div className="relative">
            <Figures
              items={[
                ["From your sales", `${money(sum(sold, "usdc"), 0)} USDC`],
                ["You bought", `${money(sum(ebb.trades.filter((t) => t.side === "buy"), "shares"), 0)} shares`],
                ...(sold.length ? [["Average cost of selling", pctText(sold.reduce((n, t) => n + t.bps * t.shares, 0) / sum(sold, "shares"))] as [string, string]] : []),
              ]}
            />
          </div>
        </div>
      )}

      <Orders wait={now === null ? 1 : waitDays(now)} />

      <Panel className="flex flex-col gap-3 !p-3 sm:!p-4">
        <Segmented label="Filter activity" value={filter} onChange={(f) => { setFilter(f); setShown(STEP); }} options={[{ value: "all", label: "All" }, { value: "sell", label: "Sold" }, { value: "buy", label: "Bought" }, { value: "sent", label: "Sent" }]} />
        {!ebb.ready || (ebb.connected && !ebb.loaded) ? (
          <p className="p-6 text-muted">Loading your activity…</p>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 p-10 text-center">
            <p className="text-muted">{empty[filter].text}</p>
            <Link href={empty[filter].href} className="inline-flex min-h-11 items-center text-brand underline">{empty[filter].action}</Link>
          </div>
        ) : (
          <ul>
            {items.slice(0, shown).map(({ trade, payout }) =>
              trade ? <li key={trade.id}><TradeRow trade={trade} /></li> : <li key={`sent-${payout.tx}`}><SentRow payout={payout} onOpen={() => setTrip(payout.tx)} /></li>,
            )}
          </ul>
        )}
        {items.length > shown && (
          <div className="flex flex-col items-center gap-2 pb-2">
            <Action tone="paper" onClick={() => setShown(shown + STEP)}>Show more</Action>
            <p className="tabular text-[13px] text-muted">{shown} of {items.length}</p>
          </div>
        )}
      </Panel>
      <PayoutDialog tx={trip ?? undefined} open={!!trip} onClose={() => setTrip(null)} />
    </Page>
  );
}
