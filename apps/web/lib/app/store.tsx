"use client";

import { delivery, type Deployment, type Destination, Ebb, EbbError, type EbbEvent, type Fund, type Holdings, keySigner, type Line, type LiveQuote, type NetworkId, newSecret, type OrderDays, type Placed, type Price, sellAndSend, sendAway, type Sent, type Signer } from "@ebb/sdk";
import deployment from "@ebb/sdk/deployment.json";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { type Bid, FEE_BPS, type Order, type Trade, worthThen } from "./model";
import { clearToast, toast } from "./toast";
import { checkConnection, useOnline } from "./use-online";
import { letGo, type Wallet, walletSigner } from "./wallets";

/** The contracts on the test network. */
export const client = new Ebb(deployment as Deployment);

const { passphrase } = client.at.network;
const API = process.env.NEXT_PUBLIC_EBB_API ?? "https://api.ebb.eaco1.xyz";
const SESSION = "ebb-session-v1";
/** What the last visit saw, shown until the network answers. A new deployment starts empty. */
const SEEN = `ebb-seen-v4-${client.at.contracts.book.slice(0, 12)}`;
const EVERY = 10_000;
/** The picked fund is read every time, all the others once in this many times. */
const ALL_EVERY = 6;
const TRACK_EVERY = 4_000;

/** USDC on its way from Stellar to another network, or there already. */
export type Payout = { tx: string; /** Payments from before there was a choice all went to Base. */ network?: NetworkId; from?: string; /** The sale it came from, if it was sent from one. */ trade?: string; to: string; amount: number; at: number; /** The transaction over there. */ arrived?: string; /** What came out there after Circle's fee. Null when Circle does not say. */ got?: number | null; failed?: boolean };

type Session = {
  on: boolean;
  /** The demo account's key. It is made in this browser and only ever holds test money. */
  secret?: string;
  wallet?: Wallet;
  /** The fund the pages are about. */
  fund?: string;
  payouts?: Payout[];
};
type Seen = Holdings & { address: string | null; /** The line of every fund. */ lines: Record<string, Line> | null; /** The full price of a share in every fund, as the contract has it. */ prices: Record<string, Price>; trades: Trade[] };

const nobody: Session = { on: false };
const nothing: Seen = { address: null, shares: {}, usdc: 0, lines: null, prices: {}, trades: [] };
const { funds } = client.at;

const everyFund = funds.map((f) => f.code);
const linesOf = async (codes: string[]) => Object.fromEntries(await Promise.all(codes.map(async (code) => [code, await client.in(code).line()] as const)));

/** A price that is out of date cannot be read. The one from before then stays on the page. */
const pricesOf = async (codes: string[]) => {
  const read = await Promise.all(codes.map((code) => client.in(code).price().then((price) => [code, price] as const, (e) => {
    if (e instanceof EbbError && e.code === 200) return null;
    throw e;
  })));
  return Object.fromEntries(read.filter((r) => r !== null));
};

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

const orderKey = (o: Order) => `${o.fund}-${o.side}-${o.id}`;

/** What went wrong, in words for the visitor. */
export function sayError(e: unknown) {
  if (e instanceof EbbError) return e.message;
  console.error(e);
  // A lost connection leaves it open whether the last step still arrived.
  return "The connection failed. Check your activity before you try again.";
}

async function api<T>(path: string, body?: object): Promise<T> {
  const post = body && { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } };
  const { ok, value } = await fetch(API + path, { signal: AbortSignal.timeout(body ? 60_000 : 8_000), ...post })
    .then(async (res) => ({ ok: res.ok, value: await res.json() }))
    .catch(() => {
      throw new EbbError("Our test server does not answer right now. Your order stays open, so try again in a minute.", "api");
    });
  if (!ok) throw new EbbError(value.error, "api", value.code);
  return value;
}

/** How our own server is doing. Trading does not depend on it. */
export const serverHealth = () => api<{ ok: boolean; book: string }>("/health");

/** During an update our server can still follow the contract from before. It then knows none of the orders here. */
let checked: { at: number; same: Promise<boolean> } | undefined;
function sameContract() {
  if (!checked || Date.now() - checked.at > 60_000) checked = { at: Date.now(), same: serverHealth().then((h) => h.book === client.at.contracts.book) };
  return checked.same;
}

// Without our API the history still comes straight from the network, which keeps about a week of it.
let kept: { events: EbbEvent[]; cursor?: string } = { events: [] };
async function history(who: string): Promise<Trade[]> {
  try {
    if (!(await sameContract())) throw new Error("another contract");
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
  /** The lines of buyers and the price of the picked fund are known. Another fund's price can still be missing, see `priceOf`. */
  loaded: boolean;
  connected: boolean;
  /** This account's own figures are known, so a zero is a real zero. */
  counted: boolean;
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
  /** The full price of one share in that fund, in USDC. The contract's own figure, so check `loaded` first. */
  nav: number;
  navOf: (code: string) => number;
  /** When that price was set and until when it counts. */
  priceOf: (code: string) => Price | undefined;
  /** Shares in all funds together, and what they are worth. */
  allShares: number;
  worth: number;
  usdc: number;
  /** Other people's bids in that fund. The visitor's own are in `orders`. */
  bids: Bid[];
  bidsOf: (code: string) => Bid[];
  /** Shares of the picked fund that others offer at full price right now. */
  offered: number;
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
  /** The same sale, with the money paid out on another network in the same transaction. */
  sellAndSend: (quote: LiveQuote, minUsdc: number, going: Destination) => Promise<Trade>;
  /** Meets waiting buyers at full price now and leaves the rest standing. With `toFund`, the fund pays for what is left after those days. */
  queueSell: (shares: number, days: number, toFund: boolean) => Promise<{ trade: Trade | null; waiting: number }>;
  placeBid: (usdc: number, base: number, rate: number, days: OrderDays) => Promise<Placed>;
  cancel: (order: Order) => Promise<void>;
  /** Has the fund pay for an order that has ended. Our server does this too, within about a minute. */
  cashIn: (order: Order) => Promise<void>;
  /** One of our test accounts takes the other side of a standing order. */
  meet: (order: Order) => Promise<Trade | null>;
  redeem: (fund: string, shares: number) => Promise<void>;
  /** What this account sent to other networks from this browser, oldest first. */
  payouts: Payout[];
  sendAway: (trade: string | undefined, amount: number, going: Destination) => Promise<string>;
};

const Ctx = createContext<Store | null>(null);

export function useEbb() {
  const store = useContext(Ctx);
  if (!store) throw new Error("useEbb must be used inside <EbbProvider>");
  return store;
}

/** What a button says while the network settles something. */
export const waitingFor = (wallet?: Wallet) => (wallet ? `Approve it in ${wallet.name}…` : "Settling on Stellar…");

/** Runs one action at a time for a component, and keeps what it has to show meanwhile.
 *  With `toasts`, a failure is said in the corner of the window. In a dialog that would be behind it. */
export function useAct({ toasts = false } = {}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (job: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    clearToast();
    try {
      await job();
    } catch (e) {
      if (toasts) toast("bad", sayError(e));
      else setError(sayError(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run, clear: () => setError(null) };
}

/** What the test funds give every new account. */
const START = "It holds 250,000 shares of each fund and 50,000 USDC, all test money.";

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
  const reading = useRef<Promise<void>>(undefined);
  /** Orders this visitor has ended. A server of the network that is a moment behind may still list them. */
  const [over, setOver] = useState<ReadonlySet<string>>(new Set());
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
  // Connecting or disconnecting counts for every open tab.
  useEffect(() => {
    const other = (e: StorageEvent) => e.key === SESSION && setSession(load(SESSION, nobody));
    addEventListener("storage", other);
    return () => removeEventListener("storage", other);
  }, []);

  const read = useCallback(async (who: string | null, onlyPicked: boolean) => {
    const mine = ++turn.current;
    const old = latest.current;
    const part = onlyPicked && old.lines !== null && old.address === who;
    const codes = part ? [at.fund.code] : everyFund;
    try {
      const [lines, prices, has, trades] = await Promise.all([linesOf(codes), pricesOf(codes), who ? client.holdings(who, codes) : { shares: {}, usdc: 0 }, who ? history(who) : []]);
      // A newer reading has started, and it knows more than this one.
      if (mine !== turn.current) return;
      const next: Seen = { address: who, usdc: has.usdc, shares: part ? { ...old.shares, ...has.shares } : has.shares, lines: part ? { ...old.lines, ...lines } : lines, prices: { ...old.prices, ...prices }, trades };
      latest.current = next;
      setSeen(next);
      setKnown(who);
      save(SEEN, next);
      setOffline(!prices[at.fund.code] ? "The fund’s price is out of date, so sales are paused until a new one arrives." : null);
    } catch {
      // It may be this device and not the network of Stellar.
      void checkConnection();
      if (mine === turn.current) setOffline("The Stellar test network does not answer right now. We keep trying. Until then, the figures may be old.");
    }
  }, [at]);
  /** Ends once the newest reading has ended, also when that one started later than this one. */
  const refresh = useCallback(async (who: string | null, onlyPicked = false) => {
    let mine = (reading.current = read(who, onlyPicked));
    for (await mine; mine !== reading.current; await mine) mine = reading.current;
  }, [read]);

  const here = session !== null;
  const online = useOnline();
  useEffect(() => {
    if (!here || !online) return;
    void refresh(address, true);
    let n = 0;
    const id = setInterval(() => document.visibilityState === "visible" && void refresh(address, ++n % ALL_EVERY > 0), EVERY);
    return () => clearInterval(id);
  }, [here, online, address, refresh]);

  // Payments to other networks are followed on every page, until Circle has delivered them.
  const travelling = (session?.payouts ?? []).filter((p) => !p.failed && (!p.arrived || p.got === undefined)).map((p) => p.tx).join();
  useEffect(() => {
    if (!travelling) return;
    const look = async (tx: string) => {
      const { arrived, got, failed } = await delivery(tx);
      if (arrived || failed) setSession((s) => s && { ...s, payouts: s.payouts?.map((p) => (p.tx === tx ? { ...p, arrived: arrived ?? undefined, got: arrived ? got : undefined, failed } : p)) });
    };
    // A question that fails is simply asked again.
    const id = setInterval(() => travelling.split(",").forEach((tx) => void look(tx).catch(() => {})), TRACK_EVERY);
    return () => clearInterval(id);
  }, [travelling]);

  const need = () => {
    if (!signer) throw new EbbError("Connect an account first.", "no account");
    return signer;
  };
  const remember = (payout: Payout) => setSession((s) => s && { ...s, payouts: [...(s.payouts ?? []), payout] });
  const patch = (change: Partial<Session>) => setSession((s) => ({ ...(s ?? nobody), ...change }));
  /** The job may answer with what to say once it is done. */
  const setUp = async (what: string, job: () => Promise<string | void>) => {
    // Someone who disconnects meanwhile no longer needs to hear how this ended.
    const mine = ++setup.current;
    setStep(what);
    setProblem(null);
    try {
      const done = await job();
      if (done && mine === setup.current) toast("good", done);
    } catch (e) {
      if (mine === setup.current) setProblem(sayError(e));
    } finally {
      if (mine === setup.current) setStep(null);
    }
  };

  const { shares: held, usdc, trades } = seen.address === address ? seen : nothing;
  const sharesOf = (code: string) => held[code] ?? 0;
  const allShares = funds.reduce((sum, f) => sum + sharesOf(f.code), 0);
  const navOf = (code: string) => seen.prices[code]?.nav ?? 1;
  const worth = funds.reduce((sum, f) => sum + sharesOf(f.code) * (seen.prices[f.code]?.nav ?? 0), 0);
  const lineOf = (code: string): Line => seen.lines?.[code] ?? { bids: [], asks: [] };
  const bidsOf = (code: string) => lineOf(code).bids.filter((b) => b.owner !== address && b.usdc >= 0.01);
  const orders: Order[] = funds.flatMap(({ code }) => [
    ...lineOf(code).bids
      .filter((b) => b.owner === address)
      .map((b) => ({ id: b.id, fund: code, side: "buy" as const, amount: b.left, covered: b.usdc, base: b.base, rate: b.rate, expiresAt: b.expiresAt, toFund: false })),
    ...lineOf(code).asks.filter((a) => a.owner === address).map((a) => ({ id: a.id, fund: code, side: "sell" as const, amount: a.left, covered: a.shares, base: 0, rate: 0, expiresAt: a.expiresAt, toFund: a.toFund })),
  ]).filter((o) => !over.has(orderKey(o)));

  const soldAs = (sent: Sent<unknown>, sale: Pick<Trade, "shares" | "usdc" | "bps" | "fee" | "fills">): Trade => ({
    id: sent.hash,
    side: "sell",
    fund: fund.code,
    createdAt: sent.at,
    tx: sent.hash,
    ...sale,
  });

  /** Call it before something is sent, and the answer afterwards: that waits until the balance it changes has changed.
   *  A server of the network can be a moment behind the one that settled the transaction. */
  const settling = (what: "usdc" | "shares" = "usdc") => {
    const figure = () => (what === "usdc" ? latest.current.usdc : latest.current.shares[fund.code]);
    const before = figure();
    return async () => {
      for (let tries = 1; ; tries++) {
        await refresh(address, true);
        if (figure() !== before || tries === 6) break;
        await new Promise((r) => setTimeout(r, 1_000));
      }
      // The order may have been in another fund.
      await refresh(address);
    };
  };

  /** Does something that ends an order, and takes it off the list. If it had ended already, the list is read again. */
  const ending = async (order: Order, job: () => Promise<unknown>) => {
    try {
      await job();
    } catch (e) {
      if (e instanceof EbbError && e.code === 102) await refresh(address);
      throw e;
    }
    setOver((was) => new Set(was).add(orderKey(order)));
  };

  const store: Store = {
    ready: here,
    loaded: seen.lines !== null && !!seen.prices[fund.code],
    connected: !!address,
    counted: !!address && seen.address === address,
    wallet: session?.on ? session.wallet : undefined,
    address,
    empty: !!address && known === address && !opening && (held[fund.code] == null || allShares + usdc === 0),
    fund,
    funds,
    pick: (code) => patch({ fund: code }),
    shares: sharesOf(fund.code),
    sharesOf,
    nav: navOf(fund.code),
    navOf,
    priceOf: (code) => seen.prices[code],
    allShares,
    worth,
    usdc,
    bids: bidsOf(fund.code),
    bidsOf,
    offered: lineOf(fund.code).asks.reduce((sum, a) => sum + (a.owner === address ? 0 : a.shares), 0),
    orders,
    trades,
    opening,
    step,
    // Without internet, the message that floats over the page says enough.
    problem: problem ?? (online ? offline : null),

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
        return Object.values(has.shares).every((n) => n === null) ? `Your test account is ready. ${START}` : "Your test account is connected again, with what it held before.";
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
      if (session?.wallet) letGo(session.wallet);
      patch({ on: false, wallet: undefined });
    },
    fill: () =>
      setUp(waitingFor(session?.wallet), async () => {
        await client.openAccount(need());
        await refresh(address);
        // The account menu says itself when it has refilled one.
        if (allShares + usdc === 0) return `Your wallet is ready. ${START}`;
      }),

    quote: (shares) => at.quote(shares, address ?? undefined),
    exit: async (quote, minUsdc) => {
      const settled = settling();
      const sent = await at.exit(need(), quote, minUsdc);
      await settled();
      const { shares, out, bps, fee, fills } = sent.value;
      return soldAs(sent, { shares, usdc: out, bps, fee, fills });
    },
    sellAndSend: async (quote, minUsdc, going) => {
      const settled = settling("shares");
      const { value, ...sent } = await sellAndSend(at, need(), quote, minUsdc, going);
      const { shares, out, bps, fee, fills } = value.sale;
      const trade = soldAs({ ...sent, value: value.sale }, { shares, usdc: out, bps, fee, fills });
      remember({ tx: sent.hash, network: going.network, from: need().address, trade: trade.id, to: going.to.trim(), amount: value.sent, at: sent.at });
      await settled();
      return trade;
    },
    queueSell: async (shares, days, toFund) => {
      const settled = settling();
      const sent = await at.placeAsk(need(), shares, days, toFund);
      const { shares: sold, usdc: paid, waiting } = sent.value;
      await (sold > 0 ? settled() : refresh(address));
      // They pay the full price, and Ebb's fee is all that comes off.
      const gross = worthThen({ usdc: paid, bps: FEE_BPS });
      const fills = [{ who: "Full-price buyers", usdc: gross, bps: 0 }];
      return { trade: sold > 0 ? soldAs(sent, { shares: sold, usdc: paid, bps: FEE_BPS, fee: gross - paid, fills }) : null, waiting };
    },
    placeBid: async (amount, base, rate, days) => {
      const { value } = await at.placeBid(need(), amount, base, rate, days);
      await refresh(address);
      return value;
    },
    cancel: async (order) => {
      const there = client.in(order.fund);
      await ending(order, () => (order.side === "buy" ? there.cancelBid : there.cancelAsk)(need(), order.id));
      await refresh(address);
    },
    cashIn: async (order) => {
      const settled = settling();
      await ending(order, () => client.in(order.fund).cashIn(need(), order.id));
      await settled();
    },
    meet: async (order) => {
      if (!(await sameContract())) throw new EbbError("Our test server is being updated, so it can’t fill this order yet. Your order stays open.", "api");
      const settled = settling();
      const { tx } = await api<{ tx: string }>("/demo/meet", { side: order.side, id: order.id, fund: order.fund }).catch(async (e) => {
        await refresh(address);
        throw e;
      });
      const now = await history(need().address);
      await settled();
      return now.find((t) => t.tx === tx) ?? null;
    },
    redeem: async (code, shares) => {
      const settled = settling();
      await client.in(code).redeem(need(), shares);
      await settled();
    },
    payouts: (session?.payouts ?? []).filter((p) => address && (!p.from || p.from === address)),
    sendAway: async (trade, amount, going) => {
      const settled = settling();
      const sent = await sendAway(client, need(), amount, going);
      remember({ tx: sent.hash, network: going.network, from: need().address, trade, to: going.to.trim(), amount: sent.value, at: sent.at });
      await settled();
      return sent.hash;
    },
  };

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}
