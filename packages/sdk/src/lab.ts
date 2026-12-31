import { EbbError } from "./errors.ts";
import type { Sent, Signer } from "./chain.ts";
import type { Ebb, RawQuote } from "./ebb.ts";
import { fromUnits, toUnits } from "./units.ts";

/** Sales with one thing wrong each. The contract has to refuse every one of them. */
export const attempts = {
  oldPrice: 200,
  notApproved: 103,
  expiredQuote: 300,
  belowMinimum: 301,
  tooMuch: 303,
  keepsMoney: 500,
} as const;
export type Attempt = keyof typeof attempts;

export async function attemptArgs(ebb: Ebb, kind: Attempt) {
  const { lab, tokens } = ebb.at;
  const { fills, at } = await ebb.read<{ fills: unknown[]; at: bigint }>("book", "quote", { fund: tokens.main, shares: toUnits(10), seller: undefined });
  if (!fills.length && kind === "belowMinimum") throw new EbbError("Nobody is buying right now, so this cannot be tried.", "empty line");
  const seller = kind === "notApproved" ? lab.stranger : lab.seller;
  const good = { seller, to: seller, fund: tokens.main, shares: toUnits(100), min_usdc_out: 0n, expires_at: at + 60n };
  switch (kind) {
    case "oldPrice":
      return { ...good, fund: lab.staleFund };
    case "keepsMoney":
      return { ...good, fund: lab.leakyFund };
    case "expiredQuote":
      return { ...good, expires_at: at - 15n };
    case "belowMinimum":
      return { ...good, min_usdc_out: toUnits(101) };
    case "tooMuch":
      return { ...good, shares: toUnits(5_000_000) };
    default:
      return good;
  }
}

/** Asks the live contract to run a bad sale, without sending it. Returns the refusal. */
export async function attempt(ebb: Ebb, kind: Attempt): Promise<EbbError> {
  const args = await attemptArgs(ebb, kind);
  try {
    await ebb.read("book", "exit", args, args.seller);
  } catch (e) {
    if (e instanceof EbbError) return e;
    throw e;
  }
  throw new Error(`the contract allowed: ${kind}`);
}

/** A sale past a buyer the fund has frozen. `shares` were sold, all of them to others. */
export type PassedOver = { frozenBid: string; shares: number; usdc: number; buyers: number };

function frozenLab({ at }: Ebb) {
  if (!at.lab.frozen) throw new EbbError("The fund with a frozen buyer is not set up here.", "no frozen fund");
  return at.lab.frozen;
}

/** The frozen buyer's order. It stands first, and still says how much they wanted. */
async function frozenBid(ebb: Ebb) {
  const { bids } = await ebb.read<{ bids: { bid: { id: bigint; owner: string; left: bigint; base_bps: number; rate_bps: number }; usable: bigint }[] }>("book", "book", { fund: frozenLab(ebb).fund });
  const first = bids[0];
  if (!first || first.bid.owner !== ebb.at.lab.stranger || first.bid.base_bps + first.bid.rate_bps > 0 || first.bid.left === 0n || first.usable > 0n) {
    throw new EbbError("The frozen buyer is not first in line right now, so this cannot be tried.", "no frozen buyer");
  }
  return first.bid.id;
}

function passedOver(ebb: Ebb, id: bigint, sale: RawQuote): PassedOver {
  if (sale.short > 0n || !sale.fills.length || sale.fills.some((f) => f.buyer === ebb.at.lab.stranger)) throw new Error("the contract sold to a frozen buyer");
  return { frozenBid: String(id), shares: fromUnits(sale.shares), usdc: fromUnits(sale.out), buyers: sale.fills.length };
}

const pastFrozen = async (ebb: Ebb, seller: string) => {
  const { fund } = frozenLab(ebb);
  const { at } = await ebb.read<RawQuote>("book", "quote", { fund, shares: toUnits(10), seller: undefined });
  return { seller, to: seller, fund, shares: toUnits(100), min_usdc_out: 0n, expires_at: at + 60n };
};

/** Asks the live contract to sell 100 shares while the first buyer in line is frozen, without sending it. */
export async function tryPastFrozen(ebb: Ebb): Promise<PassedOver> {
  const [id, args] = await Promise.all([frozenBid(ebb), pastFrozen(ebb, ebb.at.lab.seller)]);
  return passedOver(ebb, id, await ebb.read("book", "exit", args, args.seller));
}

/** The same for real, from any account. It first gets test shares of that fund. */
export async function sellPastFrozen(ebb: Ebb, signer: Signer): Promise<Sent<PassedOver>> {
  await ebb.actOn("funds", frozenLab(ebb).issuer, "open_account", { user: signer.address }, signer);
  const [id, args] = await Promise.all([frozenBid(ebb), pastFrozen(ebb, signer.address)]);
  const sent = await ebb.act<RawQuote>("book", "exit", args, signer);
  return { ...sent, value: passedOver(ebb, id, sent.value) };
}
