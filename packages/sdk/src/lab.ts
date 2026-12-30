import { EbbError } from "./errors.ts";
import type { Ebb } from "./ebb.ts";
import { toUnits } from "./units.ts";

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
