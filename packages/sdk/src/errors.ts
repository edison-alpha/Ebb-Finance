/** Every refusal the contracts can give, in words a visitor can act on. */
export const refusals = {
  100: ["NotRegistered", "This fund is not listed on Ebb."],
  102: ["NotFound", "This order was already filled or cancelled."],
  103: ["NotEligible", "The fund has not approved this account."],
  200: ["NavStale", "The fund’s price is too old. Trading is paused until the next one."],
  201: ["NavStep", "The new price is too far from the last one."],
  202: ["NavDisagree", "The price sources disagree."],
  203: ["NavOrder", "This price report is not newer than the last one."],
  204: ["BadSignature", "The price report is not signed by enough sources."],
  300: ["QuoteExpired", "This price ran out. Get a new one."],
  301: ["Slippage", "The payout fell below the amount you confirmed. Nothing was sold."],
  302: ["NotFunded", "Your wallet does not hold enough for this order."],
  303: ["NoLiquidity", "Buyers want less than this right now. Nothing was sold."],
  304: ["BookFull", "The line is full. Offer a better price, or try again later."],
  305: ["NotAtNav", "This buyer does not pay the full price."],
  306: ["StillGood", "This order is still good."],
  307: ["TooManyOrders", "You already have 3 orders waiting. Cancel one first."],
  400: ["BadInput", "That amount does not work. The smallest order is 10."],
  500: ["BalanceChanged", "Something would have stayed with Ebb, so nothing was moved."],
  308: ["FundRefused", "The fund does not take these shares right now. They are still in your wallet."],
  600: ["DeskEmpty", "The reserve for payouts on other networks is empty right now. Nothing was moved. Choose Stellar instead."],
  601: ["BadAmount", "This amount does not cover Circle’s delivery fee. Nothing was moved."],
  602: ["BadRecipient", "That address cannot receive money."],
  603: ["BadNetwork", "Ebb does not pay out on that network."],
  700: ["StillHealthy", "This loan is still within its limit, so nobody may sell its shares."],
  701: ["OverLimit", "That is more than you can borrow against these shares right now."],
  702: ["NotOwner", "Only the borrower can repay this loan."],
  703: ["MarketEmpty", "The demo market has too little USDC left to lend."],
  704: ["LoanNotFound", "This loan has already ended."],
  705: ["TooLittle", "This does not cover the debt."],
} as const;

/** What the token contracts themselves say. */
const tokenSays: Record<number, string> = {
  10: "Your wallet does not hold enough for this.",
  11: "This account may not hold that token.",
  13: "This account is not set up for that token yet.",
};

export type RefusalCode = keyof typeof refusals;

export class EbbError extends Error {
  readonly code?: RefusalCode;
  readonly reason: string;

  constructor(message: string, reason: string, code?: RefusalCode) {
    super(message);
    this.name = "EbbError";
    this.reason = reason;
    this.code = code;
  }
}

/** A transaction the network took in and then refused. Nothing was moved, so it is safe to send again. */
export class RefusedLate extends EbbError {
  readonly hash: string;

  constructor(hash: string, events: unknown[]) {
    const said = events.map((e) => JSON.stringify(e, (_, v) => (typeof v === "bigint" ? String(v) : v)));
    const raw = said.filter((e) => e.includes('"error"')).join(" ");
    const code = [...raw.matchAll(/"contract":\s*(\d+)/g)].map((m) => Number(m[1])).find((c) => c in refusals) as RefusalCode | undefined;
    const [reason, text] = code ? refusals[code] : [raw.slice(0, 400), "Someone else traded first, so nothing was moved. Try again."];
    super(text, reason, code);
    this.hash = hash;
  }
}

/** Turns the network's own error text into one of ours. */
export function explain(raw: string): EbbError {
  // The first one is what the whole call ended with; later ones are the steps that led to it.
  const code = Number(raw.match(/Error\(Contract, #(\d+)\)/)?.[1]);
  if (code in refusals) {
    const [reason, text] = refusals[code as RefusalCode];
    return new EbbError(text, reason, code as RefusalCode);
  }
  return new EbbError(tokenSays[code] ?? "The network refused this, and nothing was moved.", raw.slice(0, 400));
}
