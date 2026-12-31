import type { Sent, Signer } from "./chain.ts";
import type { Ebb } from "./ebb.ts";
import { EbbError } from "./errors.ts";
import { fromUnits, toUnits } from "./units.ts";

/** How a lender can use Ebb. The market here is a DEMO with a DEMO interest rate. */

/** What some shares would fetch right now, from buyers who ask for no more than a given discount. */
export type Depth = { shares: number; sellable: number; /** USDC from people at the full price. */ atNav: number; /** USDC from trading firms. */ discounted: number; /** What the seller gets, after Ebb's fee. */ out: number; nav: number; waitDays: number };
type RawDepth = { shares: bigint; sellable: bigint; at_nav: bigint; discounted: bigint; out: bigint; nav: bigint; wait: bigint };

/** A market's terms. `ltv` is a part of the full price, `rate` a part of the debt per minute. */
export type LendTerms = { ltv: number; maxDiscountBps: number; rate: number };
export type Loan = { id: string; owner: string; shares: number; debt: number; openedAt: number };
export type Liquidation = { loan: string; shares: number; owed: number; out: number; /** The part of the shares' worth that went at the full price, in USDC. */ atNav: number; repaid: number; toOwner: number; badDebt: number; sale: string };
type RawLiquidation = { loan: bigint; shares: bigint; owed: bigint; out: bigint; at_nav: bigint; repaid: bigint; to_owner: bigint; bad_debt: bigint; sale: bigint };

export async function depth(ebb: Ebb, shares: number, maxDiscountBps: number): Promise<Depth> {
  const d = await ebb.read<RawDepth>("book", "depth", { fund: ebb.fund.token, shares: toUnits(shares), max_discount_bps: maxDiscountBps });
  return { shares: fromUnits(d.shares), sellable: fromUnits(d.sellable), atNav: fromUnits(d.at_nav), discounted: fromUnits(d.discounted), out: fromUnits(d.out), nav: fromUnits(d.nav), waitDays: Number(d.wait) / 86_400 };
}

/** The lending market of this deployment. */
export function lendMarket({ at }: Ebb): string {
  if (!at.lend) throw new EbbError("There is no demo lending market here.", "no market");
  return at.lend;
}
const ask = <T>(ebb: Ebb, method: string, args: object = {}) => ebb.chain.read<T>("lend", lendMarket(ebb), method, args);

export async function lendTerms(ebb: Ebb): Promise<LendTerms> {
  const c = await ask<{ ltv_bps: number; max_discount_bps: number; rate_bps_per_min: number }>(ebb, "config");
  return { ltv: c.ltv_bps / 10_000, maxDiscountBps: c.max_discount_bps, rate: c.rate_bps_per_min / 10_000 };
}

export const borrowLimit = async (ebb: Ebb, shares: number) => fromUnits(await ask<bigint>(ebb, "limit", { fund: ebb.fund.token, shares: toUnits(shares) }));

/** Null once the loan has ended. */
export async function loanOf(ebb: Ebb, id: string): Promise<Loan | null> {
  try {
    const l = await ask<{ owner: string; shares: bigint; debt: bigint; opened_at: bigint }>(ebb, "loan", { loan_id: BigInt(id) });
    return { id, owner: l.owner, shares: fromUnits(l.shares), debt: fromUnits(l.debt), openedAt: Number(l.opened_at) * 1000 };
  } catch (e) {
    if (e instanceof EbbError && e.code === 704) return null;
    throw e;
  }
}

/** The debt at a moment, for a counter between two readings. The contract counts whole seconds on its own clock. */
export const owedAt = (loan: Pick<Loan, "debt" | "openedAt">, terms: Pick<LendTerms, "rate">, now: number) => loan.debt * (1 + (terms.rate * Math.max(0, now - loan.openedAt)) / 60_000);

export const isHealthy = (ebb: Ebb, id: string) => ask<boolean>(ebb, "healthy", { loan_id: BigInt(id) });

/** Leaves the shares with the market and takes USDC for them. The value is the loan's number. */
export async function borrow(ebb: Ebb, signer: Signer, shares: number, usdc: number): Promise<Sent<string>> {
  const sent = await ebb.actOn<bigint>("lend", lendMarket(ebb), "borrow", { owner: signer.address, fund: ebb.fund.token, shares: toUnits(shares), amount: toUnits(usdc) }, signer);
  return { ...sent, value: String(sent.value) };
}

/** Pays a loan back. The debt still grows until it settles, so the owner agrees to at most `max`. The value is what it cost. */
export async function repay(ebb: Ebb, signer: Signer, id: string, max: number): Promise<Sent<number>> {
  const sent = await ebb.actOn<bigint>("lend", lendMarket(ebb), "repay", { owner: signer.address, loan_id: BigInt(id), max_usdc: toUnits(max) }, signer);
  return { ...sent, value: fromUnits(sent.value) };
}

/** Has a bad loan's shares sold through Ebb. Anybody may sign this. The contract itself keeps to the largest discount. */
export async function liquidate(ebb: Ebb, signer: Signer, id: string): Promise<Sent<Liquidation>> {
  const { value: v, ...sent } = await ebb.actOn<RawLiquidation>("lend", lendMarket(ebb), "liquidate", { loan_id: BigInt(id), min_out: 0n }, signer);
  const value = {
    loan: String(v.loan), shares: fromUnits(v.shares), owed: fromUnits(v.owed), out: fromUnits(v.out), atNav: fromUnits(v.at_nav),
    repaid: fromUnits(v.repaid), toOwner: fromUnits(v.to_owner), badDebt: fromUnits(v.bad_debt), sale: String(v.sale),
  };
  return { ...sent, value };
}
