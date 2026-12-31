import { Chain, type ContractName, type Sent, type Signer, spec } from "./chain.ts";
import { EbbError } from "./errors.ts";
import { type Fund, MAIN_FUND } from "./funds.ts";
import { type EbbEvent, readEvent, toTrades } from "./trades.ts";
import { fromUnits, toBps, toUnits } from "./units.ts";

export type Deployment = {
  network: { name: string; rpcUrl: string; passphrase: string; explorer: string };
  /** Ledger the contracts were created in. Nothing happened before it. */
  since: number;
  /** `issuer` plays the company behind the main fund, `funds` the one behind the other funds. */
  contracts: { book: string; guard: string; issuer: string; funds: string };
  tokens: { main: string; usdc: string };
  /** Plays the place where the main fund takes shares back. For the other funds that is `contracts.funds`. */
  door: string;
  /** Every fund in the app, the main one first. */
  funds: Fund[];
  /** Payouts on other networks, once `npm run payout` has set them up. `usdc` is Circle's own testnet token on Stellar. */
  payout?: { desk: string; usdc: string };
  /** The DEMO lending market, once `npm run lend` has set it up. */
  lend?: string;
  /** Names for the accounts we run ourselves. */
  people: Record<string, string>;
  /** Accounts and funds that exist only to show a rule at work. */
  lab: { seller: string; stranger: string; staleFund: string; leakyFund: string; /** A fund that froze the first buyer in its line, and the stand-in that runs it. */ frozen?: { fund: string; issuer: string } };
};

export type BidRow = { id: string; owner: string; who: string; usdc: number; left: number; base: number; rate: number; expiresAt: number };
export type AskRow = { id: string; owner: string; who: string; shares: number; left: number; expiresAt: number; /** The fund pays for what is left when the order ends. */ toFund: boolean };
export type Line = { bids: BidRow[]; asks: AskRow[] };
export type Price = { nav: number; asOf: number; validUntil: number };

export type QuoteFill = { who: string; usdc: number; bps: number };
export type LiveQuote = {
  shares: number;
  gross: number;
  fills: QuoteFill[];
  crossed: number;
  fee: number;
  /** Everything the seller gives up, fee included, over the part that is filled. */
  bps: number;
  out: number;
  short: number;
  waitDays: number;
  /** The last moment this quote can be used, by the network's clock. */
  expiresAt: number;
};
/** What an account holds. A fund it was never set up for is null. */
export type Holdings = { usdc: number; shares: Record<string, number | null> };
export type Placed = { id: string | null; shares: number; usdc: number; waiting: number };

/** The contract's own form of a quote. */
export type RawQuote = {
  shares: bigint; gross: bigint; crossed: bigint; fee: bigint; out: bigint; short: bigint; nav: bigint; wait: bigint; at: bigint;
  fills: { buyer: string; shares: bigint; usdc: bigint; discount: bigint }[];
};
type RawBid = { id: bigint; owner: string; left: bigint; base_bps: number; rate_bps: number; expires_at: bigint };
type RawAsk = { id: bigint; owner: string; left: bigint; expires_at: bigint; to_fund: boolean };
type RawBook = { bids: { bid: RawBid; usable: bigint }[]; asks: { ask: RawAsk; usable: bigint }[] };
type RawPlaced = { id: bigint; shares: bigint; usdc: bigint; resting: bigint };

export const QUOTE_SECONDS = 60;
/** How long an order can stay open. The contract takes up to 30 days. */
export const ORDER_DAYS = [1, 7, 30] as const;
export type OrderDays = (typeof ORDER_DAYS)[number];
const DAY_SECONDS = 86_400;
/** The network's clock runs a little behind ours, so the longest order stays an hour under the contract's limit. */
const MAX_ORDER_SECONDS = 30 * DAY_SECONDS - 3_600;
/** How long the contract lets the fund take an order after it has ended. */
const DOOR_SECONDS = 7 * DAY_SECONDS;
const LEDGER_SECONDS = 5;
/** Ledgers can close a little faster than 5 seconds, so an allowance gets 10% on top. */
const ledgersFor = (seconds: number) => Math.ceil((seconds / LEDGER_SECONDS) * 1.1);

/** When a new order ends, and the one allowance that has to cover it and the owner's other orders until the last of them ends. */
export function orderTerms(amount: bigint, days: number, others: { left: bigint; expires_at: bigint; to_fund?: boolean }[], now: number, ledger: number, toFund = false) {
  const seconds = Math.min(Math.round(days * DAY_SECONDS), MAX_ORDER_SECONDS);
  // An order for the fund still needs its allowance after it has ended.
  const needed = (o: { expires_at: bigint; to_fund?: boolean }) => Number(o.expires_at) - now + (o.to_fund ? DOOR_SECONDS : 0);
  const open = others.filter((o) => needed(o) > 0);
  const longest = Math.max(seconds + (toFund ? DOOR_SECONDS : 0), ...open.map(needed));
  return {
    expires_at: BigInt(Math.floor(now) + seconds),
    allow: { amount: open.reduce((sum, o) => sum + o.left, amount), until: ledger + ledgersFor(longest) },
  };
}

/** Ebb, seen from one fund. `in` gives the same Ebb for another one. */
export class Ebb {
  readonly at: Deployment;
  readonly chain: Chain;
  readonly fund: Fund;

  constructor(deployment: Deployment, code = MAIN_FUND, chain = new Chain(deployment.network)) {
    const fund = deployment.funds.find((f) => f.code === code);
    if (!fund) throw new EbbError("This fund is not listed on Ebb.", "NotRegistered", 100);
    this.at = deployment;
    this.chain = chain;
    this.fund = fund;
  }

  in = (code: string) => (code === this.fund.code ? this : new Ebb(this.at, code, this.chain));
  codeOf = (token: unknown) => this.at.funds.find((f) => f.token === token)?.code ?? MAIN_FUND;

  nameOf = (address: string) => this.at.people[address] ?? `${address.slice(0, 4)}…${address.slice(-4)}`;
  txUrl = (hash: string) => `${this.at.network.explorer}/tx/${hash.slice(0, 64)}`;
  accountUrl = (address: string) => `${this.at.network.explorer}/account/${address}`;
  contractUrl = (id: string) => `${this.at.network.explorer}/contract/${id}`;

  // Reading. Nobody has to sign anything for these.

  async balances(who: string) {
    const [shares, usdc] = await Promise.all([this.chain.balance(this.fund.token, who), this.chain.balance(this.at.tokens.usdc, who)]);
    return { shares: fromUnits(shares), usdc: fromUnits(usdc) };
  }

  /** The dollars, and the shares in every fund, or only in the ones named. */
  async holdings(who: string, codes?: string[]): Promise<Holdings> {
    const funds = codes ? this.at.funds.filter((f) => codes.includes(f.code)) : this.at.funds;
    const [usdc, ...shares] = await Promise.all([this.at.tokens.usdc, ...funds.map((f) => f.token)].map((token) => this.chain.holding(token, who)));
    return {
      usdc: fromUnits(usdc ?? 0n),
      shares: Object.fromEntries(funds.map((f, i) => [f.code, shares[i] === null ? null : fromUnits(shares[i])])),
    };
  }

  async price(): Promise<Price> {
    const n = await this.read<{ price: bigint; as_of: bigint; valid_until: bigint }>("guard", "nav", { fund: this.fund.token });
    return { nav: fromUnits(n.price), asOf: Number(n.as_of) * 1000, validUntil: Number(n.valid_until) * 1000 };
  }

  async line(): Promise<Line> {
    const book = await this.read<RawBook>("book", "book", { fund: this.fund.token });
    return {
      bids: book.bids.map(({ bid: b, usable }) => ({
        id: String(b.id), owner: b.owner, who: this.nameOf(b.owner), usdc: fromUnits(usable), left: fromUnits(b.left),
        base: b.base_bps, rate: b.rate_bps, expiresAt: Number(b.expires_at) * 1000,
      })),
      asks: book.asks.map(({ ask: a, usable }) => ({
        id: String(a.id), owner: a.owner, who: this.nameOf(a.owner), shares: fromUnits(usable), left: fromUnits(a.left), expiresAt: Number(a.expires_at) * 1000, toFund: a.to_fund,
      })),
    };
  }

  async quote(shares: number, seller?: string): Promise<LiveQuote> {
    return this.quoteOf(await this.read<RawQuote>("book", "quote", { fund: this.fund.token, shares: toUnits(shares), seller }));
  }

  quoteOf(q: RawQuote): LiveQuote {
    const filled = Number(((q.shares * q.nav) / 10_000_000n) - ((q.short * q.nav) / 10_000_000n));
    const worth = (shares: bigint) => fromUnits((shares * q.nav) / 10_000_000n);
    return {
      shares: fromUnits(q.shares),
      gross: worth(q.shares),
      fills: q.fills.map((f) => ({ who: this.nameOf(f.buyer), usdc: worth(f.shares), bps: toBps(f.discount) })),
      crossed: fromUnits(q.crossed),
      fee: fromUnits(q.fee),
      bps: filled ? (1 - Number(q.out) / filled) * 10_000 : 0,
      out: fromUnits(q.out),
      short: worth(q.short),
      waitDays: Number(q.wait) / 86_400,
      expiresAt: (Number(q.at) + QUOTE_SECONDS) * 1000,
    };
  }

  /** Every event since the contracts were made, or since `cursor`. The network keeps about 7 days. */
  async events(cursor?: string): Promise<{ events: EbbEvent[]; cursor: string }> {
    const { book, issuer, funds } = this.at.contracts;
    const filters = [{ type: "contract" as const, contractIds: [book, issuer, funds] }];
    const names: Record<string, ContractName> = { [book]: "book", [issuer]: "issuer", [funds]: "funds" };
    const { server } = this.chain;
    const { oldestLedger, latestLedger } = await server.getHealth();
    const found: EbbEvent[] = [];
    // One page can end early without being the last, so the cursor's own ledger decides.
    for (let page = 0; page < 200; page++) {
      const limit = 1_000;
      const got = await server.getEvents(cursor ? { filters, cursor, limit } : { filters, startLedger: Math.max(oldestLedger + 10, this.at.since), limit });
      for (const e of got.events) {
        const event = readEvent(names[e.contractId?.contractId() ?? book], e);
        if (event) found.push(event);
      }
      const reached = Number(BigInt(got.cursor.split("-")[0]) >> 32n);
      const stuck = got.cursor === cursor;
      cursor = got.cursor;
      if (stuck || (got.events.length < limit && reached >= latestLedger)) break;
    }
    return { events: found, cursor: cursor! };
  }

  trades = (events: EbbEvent[], account: string) => toTrades(events, account, this.nameOf, this.codeOf);

  // Acting. Each of these asks the signer once.

  /** Test XLM for the network's own fees. An account does not exist before it has some. */
  async giveXlm(address: string) {
    if (!(await this.chain.exists(address))) await this.chain.server.fundAddress(address);
  }

  /** Test money, trustlines and the approval of every fund. Also fills the balances up again. */
  async openAccount(signer: Signer) {
    await this.giveXlm(signer.address);
    return this.act("funds", "open_account", { user: signer.address }, signer);
  }

  async exit(signer: Signer, quote: Pick<LiveQuote, "shares" | "expiresAt">, minUsdc: number): Promise<Sent<LiveQuote>> {
    const sent = await this.act<RawQuote>("book", "exit", { ...this.saleTerms(signer, quote, minUsdc), to: signer.address }, signer);
    return { ...sent, value: this.quoteOf(sent.value) };
  }

  /** What a seller agrees to when selling now, wherever the money goes. */
  saleTerms = (signer: Signer, quote: Pick<LiveQuote, "shares" | "expiresAt">, minUsdc: number) => ({
    seller: signer.address, fund: this.fund.token, shares: toUnits(quote.shares), min_usdc_out: toUnits(minUsdc), expires_at: BigInt(quote.expiresAt / 1000),
  });

  /** Waits for full-price buyers. With `toFund`, the fund pays for whatever is left after those days. */
  async placeAsk(signer: Signer, shares: number, days = 7, toFund = false): Promise<Sent<Placed>> {
    const amount = toUnits(shares);
    const args = { seller: signer.address, fund: this.fund.token, shares: amount, to_fund: toFund, ...(await this.terms(signer.address, "asks", amount, days, toFund)) };
    return placed(await this.act<RawPlaced>("book", "place_ask", args, signer));
  }

  async placeBid(signer: Signer, usdc: number, base: number, rate: number, days: OrderDays = 7): Promise<Sent<Placed>> {
    const amount = toUnits(usdc);
    const args = { buyer: signer.address, fund: this.fund.token, max_usdc: amount, base_bps: base, rate_bps: rate, ...(await this.terms(signer.address, "bids", amount, days)) };
    return placed(await this.act<RawPlaced>("book", "place_bid", args, signer));
  }

  cancelBid = (signer: Signer, id: string) => this.act<void>("book", "cancel_bid", { buyer: signer.address, fund: this.fund.token, bid_id: BigInt(id) }, signer);
  cancelAsk = (signer: Signer, id: string) => this.act<void>("book", "cancel_ask", { seller: signer.address, fund: this.fund.token, ask_id: BigInt(id) }, signer);
  cross = (signer: Signer, ask: string, bid: string) => this.act<bigint>("book", "cross", { fund: this.fund.token, ask_id: BigInt(ask), bid_id: BigInt(bid) }, signer);

  /** Lets the fund pay for an order that has ended. The seller is paid, whoever signs this. */
  async cashIn(signer: Signer, id: string): Promise<Sent<number>> {
    const sent = await this.act<bigint>("book", "cash_in", { fund: this.fund.token, ask_id: BigInt(id) }, signer);
    return { ...sent, value: fromUnits(sent.value) };
  }

  async redeem(signer: Signer, shares: number): Promise<Sent<number>> {
    const args = { holder: signer.address, shares: toUnits(shares) };
    const { code, token } = this.fund;
    const sent = code === MAIN_FUND ? await this.act<bigint>("issuer", "redeem", args, signer) : await this.act<bigint>("funds", "redeem", { ...args, fund: token }, signer);
    return { ...sent, value: fromUnits(sent.value) };
  }

  private async terms(owner: string, side: "bids" | "asks", amount: bigint, days: number, toFund = false) {
    // One allowance of USDC serves the bids in every fund. Each fund's shares have their own.
    const tokens = side === "bids" ? this.at.funds.map((f) => f.token) : [this.fund.token];
    const [books, { sequence }, now] = await Promise.all([
      Promise.all(tokens.map((fund) => this.read<RawBook>("book", "book", { fund }))),
      this.chain.server.getLatestLedger(),
      Date.now() / 1000,
    ]);
    const mine = books.flatMap<{ owner: string; left: bigint; expires_at: bigint; to_fund?: boolean }>((book) => (side === "bids" ? book.bids.map((b) => b.bid) : book.asks.map((a) => a.ask)));
    return orderTerms(amount, days, mine.filter((o) => o.owner === owner), now, sequence, toFund);
  }

  // The plumbing both kinds share.

  read = <T>(name: keyof Deployment["contracts"], method: string, args: object = {}, from?: string) => this.chain.read<T>(name, this.at.contracts[name], method, args, from);

  async act<T = void>(name: keyof Deployment["contracts"], method: string, args: object, signer: Signer): Promise<Sent<T>> {
    return this.actOn<T>(name, this.at.contracts[name], method, args, signer);
  }

  async actOn<T = void>(name: ContractName, id: string, method: string, args: object, signer: Signer): Promise<Sent<T>> {
    const sent = await this.chain.send(this.chain.call(name, id, method, args), signer);
    const value = sent.value && spec(name).funcResToNative(method, sent.value);
    return { ...sent, value: value && typeof value === "object" && "unwrap" in value ? value.unwrap() : value };
  }
}

function placed(sent: Sent<RawPlaced>): Sent<Placed> {
  const p = sent.value;
  return { ...sent, value: { id: p.id ? String(p.id) : null, shares: fromUnits(p.shares), usdc: fromUnits(p.usdc), waiting: fromUnits(p.resting) } };
}
