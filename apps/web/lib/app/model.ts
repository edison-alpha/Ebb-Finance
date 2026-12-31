// The contract's pricing rules, repeated here so a price can follow every keystroke.
// Before anything is signed, the contract is asked for its own figure.
import { type IssuerClock, issuerClock } from "@/lib/issuer-clock";

export const FEE_BPS = 1;
export const QUOTE_SECONDS = 60;
export const MAX_FILLS = 4;
/** The smallest order the contract takes, in shares or USDC. */
export const MIN_ORDER = 10;
/** How the account button looks at the end of the sell and buy forms. */
export const openButton = "btn btn-brand inline-flex min-h-[54px] items-center justify-center rounded-control bg-brand px-5 text-[16px] font-medium text-white hover:bg-brand-hover disabled:opacity-45";

/** A standing offer to buy. Its discount is a fixed part plus a yearly rate over the wait. */
export type Bid = {
  id: string;
  who: string;
  usdc: number;
  /** Basis points taken whatever the wait. */
  base: number;
  /** Basis points per year of waiting: 300 is 3% a year. */
  rate: number;
};

export type Fill = { who: string; usdc: number; bps: number };

export type Quote = {
  shares: number;
  /** What the shares are worth at NAV. */
  gross: number;
  fills: Fill[];
  /** Value that meets waiting buyers at NAV. */
  crossed: number;
  fee: number;
  /** Everything the seller gives up, fee included, over the part that is filled. */
  bps: number;
  out: number;
  waitDays: number;
  /** Value that nobody is bidding for right now. */
  short: number;
};

/** Days until the issuer pays: a day after it can take the request. Null is a page still loading. */
export const clockWait = (clock: IssuerClock | null) => ((!clock || clock.open ? 0 : clock.left) + 86_400) / 86_400;
export const waitDays = (now: number) => clockWait(issuerClock(now));

/** When an order without a buyer goes to the fund: as it opens, or half an hour before it closes today. */
export function fundTakes(now: number): number {
  const { open, left } = issuerClock(now);
  const change = now + left * 1000;
  if (!open) return change;
  return left > 3_600 ? change - 1_800_000 : fundTakes(change + 1000);
}

/** The discount of a bid, in basis points. It shrinks by itself as the wait gets shorter. */
export const bidBps = (bid: Pick<Bid, "base" | "rate">, wait: number) => bid.base + (bid.rate * wait) / 365;

export const atNav = (bid: Pick<Bid, "base" | "rate">) => bid.base === 0 && bid.rate === 0;

/** Cheapest first. Equal bids keep the order they came in. */
export const ranked = (bids: Bid[], wait: number) => [...bids].sort((a, b) => bidBps(a, wait) - bidBps(b, wait));

/** `nav` is the full price of one share. Everything in a quote but `shares` is in USDC. */
export function quoteAt(shares: number, bids: Bid[], wait: number, nav: number): Quote {
  const gross = shares * nav;
  let left = gross;
  const fills: Fill[] = [];
  for (const bid of ranked(bids, wait)) {
    if (fills.length === MAX_FILLS) break;
    const bps = bidBps(bid, wait);
    // The bid's USDC buys a little more than its own size in shares.
    const take = Math.min(left, bid.usdc / (1 - bps / 10_000));
    if (take < 0.01) continue;
    fills.push({ who: bid.who, usdc: take, bps });
    left -= take;
  }
  const filled = gross - left;
  const discount = fills.reduce((sum, f) => sum + (f.usdc * f.bps) / 10_000, 0);
  const fee = (filled * FEE_BPS) / 10_000;
  return {
    shares,
    gross,
    fills,
    crossed: fills.reduce((sum, f) => sum + (f.bps === 0 ? f.usdc : 0), 0),
    fee,
    bps: filled ? ((discount + fee) / filled) * 10_000 : 0,
    out: filled - discount - fee,
    waitDays: wait,
    short: left < 0.01 ? 0 : left,
  };
}

export const quote = (shares: number, bids: Bid[], now: number, nav: number) => quoteAt(shares, bids, waitDays(now), nav);

/** Shares to sell for a wanted payout. The discount is small, so a few rounds settle it. */
export function sharesFor(usdc: number, bids: Bid[], wait: number, nav: number) {
  let shares = usdc / nav;
  for (let i = 0; i < 12; i++) shares += (usdc - quoteAt(shares, bids, wait, nav).out) / nav;
  return shares;
}

/** What a sale costs: all that is given up of the part that finds a buyer, and the most Circle may keep for a delivery. */
export const saleCost = (q: Pick<Quote, "gross" | "short" | "out">, delivery = 0) => q.gross - q.short - q.out + delivery;

/** What a full-price order costs: Ebb's fee on what a buyer takes. For what the fund pays there is none.
 *  `metNow` is the part that sells at once. With a fund behind the order, only that part is sure to go to a buyer. */
export const orderCost = (shares: number, metNow: number, toFund: boolean, nav: number) => ((toFund ? Math.min(shares, metNow) : shares) * nav * FEE_BPS) / 10_000;

/** What the shares of a finished trade were worth at that moment. Prices move, so today's says nothing about it. */
export const worthThen = (t: { usdc: number; bps: number }) => t.usdc / (1 - t.bps / 10_000);

/** What a finished sale cost. */
export const tradeCost = (t: { side: "sell" | "buy"; usdc: number; bps: number }) => (t.side === "sell" ? Math.max(0, worthThen(t) - t.usdc) : 0);

/** Something the visitor left standing. The money or shares stay in their wallet. */
export type Order = {
  id: string;
  /** The code of the fund. */
  fund: string;
  side: "sell" | "buy";
  /** What is left of it: shares for a sale, USDC for a purchase. */
  amount: number;
  /** How much of that the wallet can still pay. The assets never left it, so they may be gone. */
  covered: number;
  base: number;
  rate: number;
  expiresAt: number;
  /** The fund pays for what is left at that moment. */
  toFund: boolean;
};

export type { Trade } from "@ebb/sdk";

/** A receipt is named after its transaction. One transaction can hold more than one trade. */
export const receiptName = (id: string) => `#${id.slice(0, 6)}${id.slice(64)}`;

/** The price of one share. Some are worth a few cents, and others move by a hundredth of one a day. */
export const priceText = (n: number) => `$${money(n, 4)}`;
export const money = (n: number, digits = 2) => n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
/** Basis points as a percentage: 7.7 becomes "0.077%". */
export const pctText = (bps: number) => `${(bps / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 3 })}%`;
export const daysText = (days: number) => `${days.toFixed(1)} ${days.toFixed(1) === "1.0" ? "day" : "days"}`;
export const when = (ms: number) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(ms) + " WIB";
/** Day and time, for example "Mon 09:00". */
export const moment = (ms: number) => new Intl.DateTimeFormat("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(ms).replace(",", "");
/** What is left of a wait under an hour, for example "1:43". */
export const countdown = (ms: number) => {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};
/** The time of day, for example "09:00". */
export const clockTime = (ms: number) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(ms);
export const day = (ms: number) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Jakarta" }).format(ms);

/** What the buyers of a quote take off, without the Ebb fee. */
export const discountBps = (q: Quote) => (q.gross - q.short > 0 ? ((q.gross - q.short - q.out - q.fee) / (q.gross - q.short)) * 10_000 : 0);
