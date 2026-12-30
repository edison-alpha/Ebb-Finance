/** Tokens and prices carry 7 decimals on chain. */
export const UNIT = 10_000_000n;
/** Discounts on chain are parts of 10^10, so a basis point is a million of them. */
const PER_BPS = 1_000_000;

/** Rounds down, so nobody signs for more than they typed. */
export function toUnits(amount: number): bigint {
  if (!Number.isFinite(amount) || amount < 0) throw new RangeError(`not an amount: ${amount}`);
  // 12 digits first hides binary noise such as 0.1 + 0.2; the 7 kept are then cut, not rounded.
  const [whole, part = ""] = amount.toFixed(amount < 1_000 ? 12 : 9).split(".");
  return BigInt(whole) * UNIT + BigInt(part.slice(0, 7));
}

export const fromUnits = (units: bigint) => Number(units) / Number(UNIT);
export const toBps = (discount: bigint) => Number(discount) / PER_BPS;
