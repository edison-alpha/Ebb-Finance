"use client";

import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { demoBids, NAV } from "@/lib/site";
import { type Bid, bidBps, FEE_BPS, type Fill, type Order, type Quote, quoteAt, simHash, type Trade, waitDays } from "./model";
import type { Wallet } from "./wallets";

const DAY = 86_400_000;
const KEY = "ebb-demo-v4";
const ORDER_DAYS = 7;
/** Trades below this came with the demo. The visitor's own start here. */
export const FIRST_ID = 44;

type State = {
  connected: boolean;
  /** The visitor's real wallet, if they connected one. Balances are test money either way. */
  wallet?: Wallet;
  lxf: number;
  usdc: number;
  /** Other people's bids. The visitor's own are in `orders`. */
  bids: Bid[];
  orders: Order[];
  trades: Trade[];
  nextId: number;
};

function seed(now: number): State {
  const past = (id: number, side: Trade["side"], shares: number, days: number, fills: Fill[]): Trade => {
    const discount = fills.reduce((sum, f) => sum + (f.usdc * f.bps) / 10_000, 0);
    const fee = side === "sell" ? (shares * FEE_BPS) / 10_000 : 0;
    return { id, side, shares, usdc: shares - discount - fee, bps: ((discount + fee) / shares) * 10_000, fee, fills, createdAt: now - days * DAY, tx: simHash() };
  };
  return {
    connected: false,
    lxf: 250_000,
    usdc: 50_000,
    bids: demoBids.map((b) => ({ ...b })),
    orders: [],
    trades: [
      past(43, "sell", 8_000, 1, [{ who: "Waiting investors", usdc: 8_000, bps: 0 }]),
      past(42, "buy", 4_200, 4, [{ who: "A seller leaving early", usdc: 4_200, bps: 3.7 }]),
      past(41, "sell", 12_500, 6, [
        { who: "Waiting investors", usdc: 5_000, bps: 0 },
        { who: "Trading firm A", usdc: 7_500, bps: 2.1 },
      ]),
    ],
    nextId: FIRST_ID,
  };
}

type Store = State & {
  ready: boolean;
  connect: () => void;
  connectWallet: (wallet: Wallet) => void;
  disconnect: () => void;
  reset: () => void;
  /** Sells into the bids of a quote, all of it or nothing. */
  exit: (quote: Quote) => Trade;
  /** Meets waiting buyers at NAV now and leaves the rest standing. */
  queueSell: (shares: number) => { trade: Trade | null; waiting: number };
  placeBid: (usdc: number, base: number, rate: number, ticket?: boolean) => void;
  cancel: (id: number) => void;
  /** Demo only: someone arrives on the other side of a standing order. */
  meet: (id: number) => Trade | null;
  redeem: (tradeId: number) => void;
};

const Ctx = createContext<Store | null>(null);

export function useDemo() {
  const store = useContext(Ctx);
  if (!store) throw new Error("useDemo must be used inside <DemoProvider>");
  return store;
}

/** What a standing order can still do: the assets never left the wallet, so they may be gone. */
export const covered = (order: Order, wallet: { lxf: number; usdc: number }) => Math.min(order.amount, order.side === "sell" ? wallet.lxf : wallet.usdc);

/** Demo balances and history, kept in this browser only. */
export function DemoProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State | null>(null);

  useEffect(() => {
    let saved: State | null = null;
    try {
      saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    } catch {
      saved = null;
    }
    const now = Date.now();
    setState(saved ? { ...saved, orders: saved.orders.filter((o) => o.expiresAt > now) } : seed(now));
  }, []);

  useEffect(() => {
    if (!state) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      // Private windows may refuse to store; the demo still works for this visit.
    }
  }, [state]);

  const patch = (change: (s: State) => Partial<State>) => setState((s) => s && { ...s, ...change(s) });

  const standing = (side: Order["side"], amount: number, base: number, rate: number, ticket?: boolean): Omit<Order, "id"> => {
    const now = Date.now();
    return { side, amount, base, rate, createdAt: now, expiresAt: now + ORDER_DAYS * DAY, ...(ticket && { ticket }) };
  };

  const sold = (q: Quote): Trade => ({
    id: state!.nextId,
    side: "sell",
    shares: q.shares,
    usdc: q.out,
    bps: q.bps,
    fee: q.fee,
    fills: q.fills,
    createdAt: Date.now(),
    tx: simHash(),
  });

  /** The state after a sale: balances move and the bids that paid get smaller. */
  const settleSale = (s: State, trade: Trade): Partial<State> => ({
    nextId: s.nextId + 1,
    lxf: s.lxf - trade.shares,
    usdc: s.usdc + trade.usdc,
    trades: [trade, ...s.trades],
    bids: s.bids
      .map((b) => {
        const used = trade.fills.find((f) => f.who === b.who);
        return used ? { ...b, usdc: b.usdc - used.usdc * (1 - used.bps / 10_000) } : b;
      })
      .filter((b) => b.usdc >= 0.01),
  });

  const store: Store = {
    ...(state ?? seed(0)),
    ready: state !== null,
    connect: () => patch(() => ({ connected: true })),
    connectWallet: (wallet) => patch(() => ({ connected: true, wallet })),
    disconnect: () => patch(() => ({ connected: false, wallet: undefined })),
    reset: () => setState((s) => ({ ...seed(Date.now()), connected: true, wallet: s?.wallet })),
    exit: (q) => {
      const trade = sold(q);
      patch((s) => settleSale(s, trade));
      return trade;
    },
    queueSell: (shares) => {
      const nav = state!.bids.filter((b) => b.base === 0 && b.rate === 0);
      const now = Math.min(shares, nav.reduce((sum, b) => sum + b.usdc, 0));
      const trade = now >= 0.01 ? sold(quoteAt(now, nav, 0)) : null;
      const waiting = shares - now;
      patch((s) => {
        const after = { ...s, ...(trade && settleSale(s, trade)) };
        if (waiting < 0.01) return after;
        return { ...after, nextId: after.nextId + 1, orders: [{ ...standing("sell", waiting, 0, 0), id: after.nextId }, ...after.orders] };
      });
      return { trade, waiting: waiting < 0.01 ? 0 : waiting };
    },
    placeBid: (usdc, base, rate, ticket) =>
      patch((s) => ({ nextId: s.nextId + 1, orders: [{ ...standing("buy", usdc, base, rate, ticket), id: s.nextId }, ...s.orders] })),
    cancel: (id) => patch((s) => ({ orders: s.orders.filter((o) => o.id !== id) })),
    meet: (id) => {
      const order = state!.orders.find((o) => o.id === id);
      const amount = order ? covered(order, state!) : 0;
      if (!order || amount < 0.01) return null;
      const now = Date.now();
      const bps = order.side === "sell" ? 0 : bidBps(order, waitDays(now));
      const shares = order.side === "sell" ? amount : amount / NAV / (1 - bps / 10_000);
      const fee = order.side === "sell" ? (amount * FEE_BPS) / 10_000 : 0;
      const trade: Trade = {
        id: state!.nextId,
        side: order.side,
        shares,
        usdc: amount - fee,
        bps: order.side === "sell" ? FEE_BPS : bps,
        fee,
        fills: [{ who: order.side === "sell" ? "A new investor" : "A seller leaving early", usdc: shares * NAV, bps }],
        createdAt: now,
        tx: simHash(),
      };
      const sign = order.side === "sell" ? 1 : -1;
      patch((s) => ({
        nextId: s.nextId + 1,
        lxf: s.lxf - sign * trade.shares,
        usdc: s.usdc + sign * trade.usdc,
        orders: s.orders.filter((o) => o.id !== id),
        trades: [trade, ...s.trades],
      }));
      return trade;
    },
    redeem: (id) =>
      patch((s) => {
        const trade = s.trades.find((t) => t.id === id);
        if (!trade || trade.side !== "buy" || trade.redeemed || trade.shares > s.lxf) return {};
        return {
          lxf: s.lxf - trade.shares,
          usdc: s.usdc + trade.shares * NAV,
          trades: s.trades.map((t) => (t.id === id ? { ...t, redeemed: { at: Date.now(), tx: simHash() } } : t)),
        };
      }),
  };

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}
