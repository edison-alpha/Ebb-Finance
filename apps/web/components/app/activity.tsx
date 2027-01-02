"use client";

import { BankIcon } from "@moebicon/pro/icons/bank";
import { CoinSwapIcon } from "@moebicon/pro/icons/coin-swap";
import { SendIcon } from "@moebicon/pro/icons/send";
import { motion } from "motion/react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ease } from "@/components/app/moves";
import { networkOf, shortTo } from "@/components/app/payout";
import { chainName } from "@/components/app/token";
import { ChainIcon, FundToken } from "@/components/icons/brand";
import { day, money, pctText, type Trade, tradeCost } from "@/lib/app/model";
import { type Payout, useEbb } from "@/lib/app/store";

export type Side = { icon: (size: number) => ReactNode; text: string; note?: string };
export type Item = { id: string; at: number; type: "sell" | "buy" | "sent"; icon: ReactNode; title: string; note: string; tone?: string; gave: Side; got: Side; tx: string; /** The network a payment went to. */ to?: string; payout?: boolean; /** What a search can also find it by. */ also: string };

const usdc = (n: number): Side => ({ icon: (size) => <ChainIcon name="usdc" size={size} />, text: `${money(n)} USDC` });

function ofTrade(t: Trade): Item {
  const shares: Side = { icon: (size) => <FundToken code={t.fund} size={size} />, text: `${money(t.shares)} ${t.fund}` };
  const sold = t.side === "sell";
  return {
    id: t.id, at: t.createdAt, type: t.side, tx: t.tx, also: "",
    icon: t.byFund ? <BankIcon size={18} variant="solid" /> : <CoinSwapIcon size={18} variant="solid" />,
    title: t.byFund ? "Paid by the fund" : sold ? "Sold to buyers" : "Bought",
    note: t.redeemed ? "Redeemed" : t.byFund ? "Full price, no fee" : sold ? `Cost ${money(tradeCost(t))} USDC (${pctText(t.bps)})` : t.bps ? `${pctText(t.bps)} off` : "At full price",
    tone: t.redeemed ? "text-good" : undefined,
    gave: sold ? shares : usdc(t.usdc),
    got: sold ? usdc(t.usdc) : shares,
  };
}

function ofPayout(p: Payout): Item {
  const network = networkOf(p);
  const there = chainName(network);
  const got = p.arrived && p.got ? `${money(p.got)} USDC` : null;
  return {
    id: p.tx, at: p.at, type: "sent", tx: p.tx, payout: true, to: there, also: `${p.to} ${there}`,
    icon: <SendIcon size={18} variant="solid" />,
    title: "Sent",
    note: p.arrived ? (got ? `Arrived, ${got} after Circle’s fee` : "Arrived, minus Circle’s fee") : p.failed ? "Not delivered" : "On its way",
    tone: p.arrived ? "text-good" : p.failed ? "text-warn" : undefined,
    gave: usdc(p.amount),
    got: { icon: (size) => <ChainIcon name={network} size={size} />, text: got ?? there, note: got ? `${there}, ${shortTo(p.to)}` : shortTo(p.to) },
  };
}

/** Everything this account sold, bought and sent, newest first. */
export function useActivity(): Item[] {
  const { trades, payouts } = useEbb();
  return [...trades.map(ofTrade), ...payouts.map(ofPayout)].sort((a, b) => b.at - a.at);
}

export const saysItem = (i: Item) => `${i.title}: ${i.gave.text} ${i.payout ? `to ${i.to}` : `for ${i.got.text}`}. ${i.note}`;

/** The last few in short rows. A payment opens its trip, a trade its receipt. */
export function ActivityRows({ items, onTrip, onClose }: { items: Item[]; onTrip: (tx: string) => void; onClose?: () => void }) {
  const row = "flex min-h-12 w-full items-center gap-3 rounded-[16px] px-2 py-1 text-left transition-colors hover:bg-paper";
  return items.map((i, n) => {
    const inside = (
      <>
        <span aria-hidden className="relative mr-0.5 shrink-0">
          {i.gave.icon(30)}
          <span className="absolute -bottom-0.5 -right-1 rounded-full ring-2 ring-card">{i.got.icon(14)}</span>
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-[14px] font-medium">{i.payout ? `Sent to ${i.to}` : i.title}</span>
          <span className="block text-[12px] text-muted">{day(i.at)}</span>
        </span>
        <span className="tabular shrink-0 text-[14px]">{i.payout ? i.gave.text : i.got.text}</span>
      </>
    );
    return (
      <motion.div key={`${i.type}-${i.id}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease, delay: 0.08 + n * 0.04 }}>
        {i.payout ? (
          <button type="button" aria-label={saysItem(i)} onClick={() => onTrip(i.tx)} className={row}>{inside}</button>
        ) : (
          <Link href={`/claims/${i.id}`} aria-label={saysItem(i)} onClick={onClose} className={row}>{inside}</Link>
        )}
      </motion.div>
    );
  });
}
