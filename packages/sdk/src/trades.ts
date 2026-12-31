import type { rpc } from "@stellar/stellar-sdk";
import { type ContractName, spec } from "./chain.ts";
import { MAIN_FUND } from "./funds.ts";
import { fromUnits, toBps } from "./units.ts";

/** One contract event, flat enough to store and to send as JSON. */
export type EbbEvent = { id: string; tx: string; at: number; name: string; data: Record<string, string | number | boolean> };

export type TradeFill = { who: string; /** Worth at the full price. */ usdc: number; bps: number };

export type Trade = {
  /** The transaction, plus a number when one transaction holds more than one trade. */
  id: string;
  side: "sell" | "buy";
  /** The code of the fund. */
  fund: string;
  shares: number;
  /** What the account was paid, or what it paid. */
  usdc: number;
  bps: number;
  fee: number;
  fills: TradeFill[];
  createdAt: number;
  tx: string;
  redeemed?: { at: number; tx: string };
  /** No buyer took these shares, so the fund itself paid for them. */
  byFund?: boolean;
};

export function readEvent(from: ContractName, e: rpc.Api.EventResponse): EbbEvent | null {
  const parsed = spec(from).parseEvent(e.topic, e.value);
  if (!parsed) return null;
  const data = Object.fromEntries(Object.entries(parsed.data).map(([k, v]) => [k, typeof v === "bigint" ? v.toString() : v]));
  // Rust's `PlacedEvent` and `NavSet` arrive under their own names; the rest of Ebb uses snake case.
  const name = parsed.name.replace(/Event$/, "").replace(/(?<=[a-z])[A-Z]/g, (c) => `_${c}`).toLowerCase();
  return { id: e.id, tx: e.txHash, at: Date.parse(e.ledgerClosedAt), name, data };
}

const amount = (e: EbbEvent, key: string) => fromUnits(BigInt(e.data[key] as string));

/** One account's trades, newest first. `events` have to be in the order they happened. */
export function toTrades(events: EbbEvent[], account: string, nameOf: (address: string) => string, codeOf: (token: unknown) => string = () => MAIN_FUND): Trade[] {
  const trades: Trade[] = [];
  const perTx = new Map<string, number>();
  const add = (e: EbbEvent, trade: Omit<Trade, "id" | "createdAt" | "tx">) => {
    const n = perTx.get(e.tx) ?? 0;
    perTx.set(e.tx, n + 1);
    trades.push({ ...trade, id: n ? `${e.tx}-${n}` : e.tx, createdAt: e.at, tx: e.tx });
  };
  const fillOf = (e: EbbEvent, who: string): TradeFill => {
    const bps = toBps(BigInt(e.data.discount as string));
    return { who: nameOf(who), usdc: amount(e, "usdc") / (1 - bps / 10_000), bps };
  };

  events.forEach((e, i) => {
    if (e.name === "sold" && e.data.seller === account) {
      const fills: TradeFill[] = [];
      // A sale is followed by one event per buyer, up to the next sale.
      for (let j = i + 1; events[j]?.tx === e.tx && events[j].name !== "sold"; j++) {
        if (events[j].name === "filled") fills.push(fillOf(events[j], events[j].data.buyer as string));
      }
      const [gross, usdc] = [amount(e, "gross"), amount(e, "usdc")];
      const last = trades.at(-1);
      if (last?.tx === e.tx && last.side === "sell") {
        // Standing in line can meet several buyers at once; to the seller that is one sale.
        const worth = (last.usdc / (1 - last.bps / 10_000)) + gross;
        last.shares += amount(e, "shares");
        last.usdc += usdc;
        last.fee += amount(e, "fee");
        last.fills.push(...fills);
        last.bps = (1 - last.usdc / worth) * 10_000;
        return;
      }
      add(e, { side: "sell", fund: codeOf(e.data.fund), shares: amount(e, "shares"), usdc, bps: (1 - usdc / gross) * 10_000, fee: amount(e, "fee"), fills });
    }
    if (e.name === "filled" && e.data.buyer === account) {
      const fill = fillOf(e, e.data.seller as string);
      add(e, { side: "buy", fund: codeOf(e.data.fund), shares: amount(e, "shares"), usdc: amount(e, "usdc"), bps: fill.bps, fee: 0, fills: [fill] });
    }
    if (e.name === "cashed_in" && e.data.owner === account) {
      const usdc = amount(e, "usdc");
      add(e, { side: "sell", fund: codeOf(e.data.fund), shares: amount(e, "shares"), usdc, bps: 0, fee: 0, fills: [{ who: "The fund itself", usdc, bps: 0 }], byFund: true });
    }
    if (e.name === "redeemed" && e.data.holder === account) {
      // The issuer does not know which purchase the shares came from, so the amount decides.
      const shares = amount(e, "shares");
      const open = trades.filter((t) => t.side === "buy" && !t.redeemed && t.fund === codeOf(e.data.fund));
      const same = (n: number) => Math.abs(n - shares) < 1e-6;
      const one = open.find((t) => same(t.shares));
      // Several at once: the oldest ones that add up to it. Newer ones may have come in meanwhile.
      let total = 0;
      const upTo = open.findIndex((t) => same((total += t.shares)));
      for (const t of one ? [one] : open.slice(0, upTo + 1)) t.redeemed = { at: e.at, tx: e.tx };
    }
  });
  return trades.reverse();
}
