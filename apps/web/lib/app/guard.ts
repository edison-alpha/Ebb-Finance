// The checks an exit has to pass, with the error codes from the PRD. The proof page
// feeds them broken input; they run in the browser until the contract does.
import { QUOTE_SECONDS } from "./model";

/** An exit is refused once the fund price is this far past its next scheduled update. */
const NAV_GRACE_HOURS = 2;

export type Attempt = {
  quoteAge: number;
  navHoursLate: number;
  sellerAllowed: boolean;
  buyerAllowed: boolean;
  shares: number;
  depth: number;
  payout: number;
  minPayout: number;
  ebbBefore: number;
  ebbAfter: number;
};

export const goodAttempt: Attempt = {
  quoteAge: 5,
  navHoursLate: 0,
  sellerAllowed: true,
  buyerAllowed: true,
  shares: 10_000,
  depth: 166_000,
  payout: 9_998,
  minPayout: 9_997,
  ebbBefore: 0,
  ebbAfter: 0,
};

export type Refusal = { code: number; name: string; why: string };

/** The first rule an exit breaks, or null when it may go through. */
export function refusal(a: Attempt): Refusal | null {
  const n = (x: number) => x.toLocaleString("en-US");
  if (!a.sellerAllowed || !a.buyerAllowed) return { code: 103, name: "NotEligible", why: `The ${a.sellerAllowed ? "buyer" : "seller"} is not on the fund’s list.` };
  if (a.navHoursLate > NAV_GRACE_HOURS) return { code: 200, name: "NavStale", why: `The price is ${a.navHoursLate} hours late. The limit is ${NAV_GRACE_HOURS}.` };
  if (a.quoteAge > QUOTE_SECONDS) return { code: 300, name: "QuoteExpired", why: `The price is ${a.quoteAge} seconds old. The limit is ${QUOTE_SECONDS}.` };
  if (a.shares > a.depth) return { code: 303, name: "NoLiquidity", why: `${n(a.shares)} for sale, but buyers want only ${n(a.depth)}.` };
  if (a.payout < a.minPayout) return { code: 301, name: "Slippage", why: `The seller would get ${n(a.payout)}, but agreed to at least ${n(a.minPayout)}.` };
  if (a.ebbAfter !== a.ebbBefore) return { code: 500, name: "BalanceChanged", why: `Ebb would end with ${n(a.ebbAfter)} USDC instead of ${n(a.ebbBefore)}.` };
  return null;
}
