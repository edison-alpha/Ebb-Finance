"use client";

import { delivery, type Deployment, Ebb, EbbError, type EbbEvent, type Fund, type Holdings, keySigner, type Line, type LiveQuote, newSecret, type OrderDays, type Placed, sendToBase, type Sent, type Signer } from "@ebb/sdk";
import deployment from "@ebb/sdk/deployment.json";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Bid, Order, Trade } from "./model";
import { type Wallet, walletSigner } from "./wallets";

/** The contracts on the test network. */
export const client = new Ebb(deployment as Deployment);

const { passphrase } = client.at.network;
const API = process.env.NEXT_PUBLIC_EBB_API ?? "https://api.ebb.eaco1.xyz";
const SESSION = "ebb-session-v1";
/** What the last visit saw, shown until the network answers. A new deployment starts empty. */
const SEEN = `ebb-seen-v2-${client.at.contracts.book.slice(0, 12)}`;
const EVERY = 10_000;
/** The picked fund is read every time, all the others once in this many times. */
const ALL_EVERY = 3;
const TRACK_EVERY = 4_000;

/** USDC on its way from Stellar to Base, or there already. */
export type Payout = { tx: string; from?: string; /** The sale it came from, if it was sent from one. */ trade?: string; to: string; amount: number; at: number; /** The transaction on Base. */ arrived?: string; failed?: boolean };

type Session = {
  on: boolean;
  /** The demo account's key. It is made in this browser and only ever holds test money. */
  secret?: string;
  wallet?: Wallet;
  /** The fund the pages are about. */
  fund?: string;
  payouts?: Payout[];
};
type Seen = Holdings & { address: string | null; /** The line of every fund. */ lines: Record<string, Line> | null; trades: Trade[] };

const nobody: Session = { on: false };
const nothing: Seen = { address: null, shares: {}, usdc: 0, lines: null, trades: [] };
const { funds } = client.at;

const everyFund = funds.map((f) => f.code);
const linesOf = async (codes: string[]) => Object.fromEntries(await Promise.all(codes.map(async (code) => [code, await client.in(code).line()] as const)));

const load = <T,>(key: string, or: T): T => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? or;
  } catch {
    return or;
  }
};
const save = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private windows may refuse to store. The account then lasts for this visit.
  }
};

const signerOf = (s: Session | null): Signer | null => {
  if (!s?.on) return null;
  if (s.wallet) return walletSigner(s.wallet, passphrase);
  return s.secret ? keySigner(s.secret, passphrase) : null;
};

/** What went wrong, in words for the visitor. */
export function sayError(e: unknown) {
  if (e instanceof EbbError) return e.message;
  console.error(e);
  // A lost connection leaves it open whether the last step still arrived.
  return "The connection failed. Check your activity before you try again.";
}

async function api<T>(path: string, body?: object): Promise<T> {
  const post = body && { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } };
  const res = await fetch(API + path, { signal: AbortSignal.timeout(body ? 60_000 : 8_000), ...post });
  const value = await res.json();
  if (!res.ok) throw new EbbError(value.error, "api", value.code);
  return value;
}

/** How our own server is doing. Trading does not depend on it. */
export const serverHealth = () => api<{ ok: boolean }>("/health");

// Without our API the history still comes straight from the network, which keeps about a week of it.
let kept: { events: EbbEvent[]; cursor?: string } = { events: [] };
async function history(who: string): Promise<Trade[]> {
  try {
    return await api<Trade[]>(`/trades?account=${who}`);
  } catch {
    const { events, cursor } = await client.events(kept.cursor);
    if (cursor !== kept.cursor) {
      const known = new Set(kept.events.map((e) => e.id));
      kept = { events: [...kept.events, ...events.filter((e) => !known.has(e.id))], cursor };
    }
    return client.trades(kept.events, who);
  }
}

type Store = {
  /** The saved session has been read, so the page knows who is here. */
  ready: boolean;
  /** The lines of buyers are known. */
  loaded: boolean;
  connected: boolean;
  wallet?: Wallet;
  address: string | null;
  /** Connected, but the account holds no test money yet, or was never set up for this fund. */
  empty: boolean;
  /** The fund the pages are about, and the way to change it. */
  fund: Fund;
  funds: Fund[];
  pick: (code: string) => void;
  /** Shares held in that fund. */
  shares: number;
  sharesOf: (code: string) => number;
  /** Shares in all funds together. */
  allShares: number;
  usdc: number;
  /** Other people's bids in that fund. The visitor's own are in `orders`. */
  bids: Bid[];
  bidsOf: (code: string) => Bid[];
  /** In every fund. */
  orders: Order[];
  trades: Trade[];
  /** Something is being set up for the account. */
  opening: boolean;
  /** What that setup is waiting for, in words for a button. */
  step: string | null;
  problem: string | null;
  connect: () => Promise<void>;
  connectWallet: (wallet: Wallet) => Promise<void>;
  disconnect: () => void;
  /** Test money up to the starting amounts, for the account that is connected. */
  fill: () => Promise<void>;
  /** The contract's own price for this sale, good for a minute. */
  quote: (shares: number) => Promise<LiveQuote>;
  /** Sells into the bids of a quote, all of it or nothing. */
  exit: (quote: LiveQuote, minUsdc: number) => Promise<Trade>;
  /** Meets waiting buyers at full price now and leaves the rest standing. */
  queueSell: (shares: number, days: OrderDays) => Promise<{ trade: Trade | null; waiting: number }>;
  placeBid: (usdc: number, base: number, rate: number, days: OrderDays) => Promise<Placed>;
  cancel: (order: Order) => Promise<void>;
  /** One of our test accounts takes the other side of a standing order. */
  meet: (order: Order) => Promise<Trade | null>;
  redeem: (fund: string, shares: number) => Promise<void>;
  /** What this account sent on to Base from this browser, oldest first. */
  payouts: Payout[];
  sendToBase: (trade: string | undefined, amount: number, to: string, fee: number) => Promise<string>;
};

const Ctx = createContext<Store | null>(null);

export function useEbb() {
  const store = useContext(Ctx);
  if (!store) throw new Error("useEbb must be used inside <EbbProvider>");
  return store;
}

/** What a button says while the network settles something. */
export const waitingFor = (wallet?: Wallet) => (wallet ? `Approve it in ${wallet.name}…` : "Settling on Stellar…");

/** Runs one action at a time for a component, and keeps what it has to show meanwhile. */
export function useAct() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (job: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await job();
    } catch (e) {
      setError(sayError(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run, clear: () => setError(null) };
}

/** The account, the line and the history, read from the contracts on the test network. */
export function EbbProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [seen, setSeen] = useState<Seen>(nothing);
  /** The account whose balances were really read, so zero means zero. */
  const [known, setKnown] = useState<string | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const opening = step !== null;
  const [problem, setProblem] = useState<string | null>(null);
  const [offline, setOffline] = useState<string | null>(null);
  const turn = useRef(0);
  const latest = useRef<Seen>(nothing);
  const setup = useRef(0);

  const fund = funds.find((f) => f.code === session?.fund) ?? funds[0];
  const at = useMemo(() => client.in(fund.code), [fund.code]);
  const signer = useMemo(() => signerOf(session), [session]);
  const address = signer?.address ?? null;

  useEffect(() => {
    setSeen(load(SEEN, nothing));
    setSession(load(SESSION, nobody));
  }, []);
  useEffect(() => {
    if (session) save(SESSION, session);
  }, [session]);

  const refresh = useCallback(async (who: string | null, onlyPicked = false) => {
    const mine = ++turn.current;
    const old = latest.current;
    const part = onlyPicked && old.lines !== null && old.address === who;
    const codes = part ? [at.fund.code] : everyFund;
    const stale = at.price().then(
      () => false,
      (e) => {
        if (e instanceof EbbError && e.code === 200) return true;
        throw e;
      },
    );
    try {
      const [lines, has, trades, outdated] = await Promise.all([linesOf(codes), who ? client.holdings(who, codes) : { shares: {}, usdc: 0 }, who ? history(who) : [], stale]);
      // A newer reading has started, and it knows more than this one.
      if (mine !== turn.current) return;
      const next: Seen = { address: who, usdc: has.usdc, shares: part ? { ...old.shares, ...has.shares } : has.shares, lines: part ? { ...old.lines, ...lines } : lines, trades };
      latest.current = next;
      setSeen(next);
      setKnown(who);
      save(SEEN, next);
      setOffline(outdated ? "The fund’s price is out of date, so sales are paused until a new one arrives." : null);
    } catch {
      if (mine === turn.current) setOffline("The Stellar test network does not answer right now. We keep trying. Until then, the figures may be old.");
    }
  }, [at]);

  const here = session !== null;
  useEffect(() => {
    if (!here) return;
    void refresh(address, true);
    let n = 0;
    const id = setInterval(() => document.visibilityState === "visible" && void refresh(address, ++n % ALL_EVERY > 0), EVERY);
    return () => clearInterval(id);
  }, [here, address, refresh]);

  // Payments to Base are followed on every page, until Circle has delivered them.
  const travelling = (session?.payouts ?? []).filter((p) => !p.arrived && !p.failed).map((p) => p.tx).join();
  useEffect(() => {
    if (!travelling) return;
    const look = async (tx: string) => {
      const { arrived, failed } = await delivery(tx);
      if (arrived || failed) setSession((s) => s && { ...s, payouts: s.payouts?.map((p) => (p.tx === tx ? { ...p, arrived: arrived ?? undefined, failed } : p)) });
    };
    // A question that fails is simply asked again.
    const id = setInterval(() => travelling.split(",").forEach((tx) => void look(tx).catch(() => {})), TRACK_EVERY);
    return () => clearInterval(id);
  }, [travelling]);

  const need = () => {
    if (!signer) throw new EbbError("Connect an account first.", "no account");
    return signer;
  };
  const patch = (change: Partial<Session>) => setSession((s) => ({ ...(s ?? nobody), ...change }));
  const setUp = async (what: string, job: () => Promise<unknown>) => {
    // Someone who disconnects meanwhile no longer needs to hear how this ended.
    const mine = ++setup.current;
    setStep(what);
    setProblem(null);
    try {
      await job();
    } catch (e) {
      if (mine === setup.current) setProblem(sayError(e));
    } finally {
      if (mine === setup.current) setStep(null);
    }
  };

  const { shares: held, usdc, trades } = seen.address === address ? seen : nothing;
  const sharesOf = (code: string) => held[code] ?? 0;
  const allShares = funds.reduce((sum, f) => sum + sharesOf(f.code), 0);
  const lineOf = (code: string): Line => seen.lines?.[code] ?? { bids: [], asks: [] };
  const bidsOf = (code: string) => lineOf(code).bids.filter((b) => b.owner !== address && b.usdc >= 0.01);
  const orders: Order[] = funds.flatMap(({ code }) => [
    ...lineOf(code).bids
      .filter((b) => b.owner === address)
      .map((b) => ({ id: b.id, fund: code, side: "buy" as const, amount: b.left, covered: b.usdc, base: b.base, rate: b.rate, expiresAt: b.expiresAt })),
    ...lineOf(code).asks.filter((a) => a.owner === address).map((a) => ({ id: a.id, fund: code, side: "sell" as const, amount: a.left, covered: a.shares, base: 0, rate: 0, expiresAt: a.expiresAt })),
  ]);

  const soldAs = (sent: Sent<unknown>, sale: Pick<Trade, "shares" | "usdc" | "bps" | "fee" | "fills">): Trade => ({
    id: sent.hash,
    side: "sell",
    fund: fund.code,
    createdAt: sent.at,
    tx: sent.hash,
    ...sale,
  });

  const store: Store = {
    ready: here,
    loaded: seen.lines !== null,
    connected: !!address,
    wallet: session?.on ? session.wallet : undefined,
    address,
    empty: !!address && known === address && !opening && (held[fund.code] == null || allShares + usdc === 0),
    fund,
    funds,
    pick: (code) => patch({ fund: code }),
    shares: sharesOf(fund.code),
    sharesOf,
    allShares,
    usdc,
    bids: bidsOf(fund.code),
    bidsOf,
    orders,
    trades,
    opening,
    step,
    problem: problem ?? offline,

    connect: () =>
      setUp("Setting up your account…", async () => {
        const secret = session?.secret ?? newSecret();
        patch({ secret });
        const demo = keySigner(secret, passphrase);
        const has = await client.holdings(demo.address);
        // An account from before the other funds were listed gets them now.
        if (Object.values(has.shares).includes(null)) await client.openAccount(demo);
        await refresh(demo.address);
        patch({ on: true, wallet: undefined });
      }),
    connectWallet: (wallet) =>
      setUp("Preparing your account…", async () => {
        patch({ on: true, wallet });
        await client.giveXlm(wallet.address);
      }),
    disconnect: () => {
      setup.current++;
      setStep(null);
      setProblem(null);
      patch({ on: false, wallet: undefined });
    },
    fill: () =>
      setUp(waitingFor(session?.wallet), async () => {
        await client.openAccount(need());
        await refresh(address);
      }),

    quote: (shares) => at.quote(shares, address ?? undefined),
    exit: async (quote, minUsdc) => {
      const sent = await at.exit(need(), quote, minUsdc);
      await refresh(address);
      const { shares, out, bps, fee, fills } = sent.value;
      return soldAs(sent, { shares, usdc: out, bps, fee, fills });
    },
    queueSell: async (shares, days) => {
      const sent = await at.placeAsk(need(), shares, days);
      await refresh(address);
      const { shares: sold, usdc: paid, waiting } = sent.value;
      const fee = sold - paid;
      const fills = [{ who: "Full-price buyers", usdc: sold, bps: 0 }];
      return { trade: sold > 0 ? soldAs(sent, { shares: sold, usdc: paid, bps: (fee / sold) * 10_000, fee, fills }) : null, waiting };
    },
    placeBid: async (amount, base, rate, days) => {
      const { value } = await at.placeBid(need(), amount, base, rate, days);
      await refresh(address);
      return value;
    },
    cancel: async (order) => {
      const there = client.in(order.fund);
      await (order.side === "buy" ? there.cancelBid : there.cancelAsk)(need(), order.id);
      await refresh(address);
    },
    meet: async (order) => {
      const { tx } = await api<{ tx: string }>("/demo/meet", { side: order.side, id: order.id, fund: order.fund });
      const now = await history(need().address);
      await refresh(address);
      return now.find((t) => t.tx === tx) ?? null;
    },
    redeem: async (code, shares) => {
      await client.in(code).redeem(need(), shares);
      await refresh(address);
    },
    payouts: (session?.payouts ?? []).filter((p) => address && (!p.from || p.from === address)),
    sendToBase: async (trade, amount, to, fee) => {
      const { address: from } = need();
      const sent = await sendToBase(client, need(), amount, to, fee);
      const payout = { tx: sent.hash, from, trade, to: to.trim(), amount: sent.value, at: sent.at };
      setSession((s) => s && { ...s, payouts: [...(s.payouts ?? []), payout] });
      await refresh(address);
      return sent.hash;
    },
  };

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}
