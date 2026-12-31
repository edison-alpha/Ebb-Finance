import { type BidRow, demoLines, type Ebb, EbbError, keySigner, MAIN_FUND, payoutReserve, toUnits } from "@ebb/sdk";
import { navKeys, type Role, secretOf } from "./keys.ts";
import { lastClose, movePrice } from "./nav.ts";
import { LOW, refill } from "./reserve.ts";
import { realPrice } from "./sources.ts";
import type { Store } from "./store.ts";

/** The demo's own buyers, so a visitor always finds somebody in line. */
const buyers = ["investor", "firm_a", "firm_b"] as const;
const DAY = 86_400_000;
/** Between two closings, a price is only published again once the real one has moved this far. */
const MOVED = 0.005;
/** At most this many publications per fund and round, so that visitors do not wait for them. */
const STEPS = 4;

export class Keeper {
  /** The same Ebb, once for every fund. */
  private readonly ebbs: Ebb[];
  private readonly ebb: Ebb;
  private readonly store: Store;
  /** One job at a time: the demo accounts cannot send two transactions at once. */
  private queue: Promise<unknown> = Promise.resolve();
  private reading?: Promise<void>;
  private round?: Promise<void>;
  private filling?: Promise<void>;
  problems: Record<string, string> = {};
  /** Circle's USDC that is left for payouts on other networks. */
  reserve?: { usdc: number; low: boolean; at: number };
  lastRun = 0;

  constructor(ebb: Ebb, store: Store) {
    this.ebb = ebb;
    this.ebbs = ebb.at.funds.map((f) => ebb.in(f.code));
    this.store = store;
  }

  private signer = (role: Role) => keySigner(secretOf(role), this.ebb.at.network.passphrase);

  private alone<T>(job: () => Promise<T>): Promise<T> {
    const run = this.queue.then(job, job);
    this.queue = run.catch(() => {});
    return run;
  }

  /** Visitors who ask at the same moment share one reading. */
  index = () => (this.reading ??= this.read().finally(() => (this.reading = undefined)));

  private async read() {
    const { book } = this.ebb.at.contracts;
    const { events, cursor } = await this.ebb.events(this.store.cursor(book));
    this.store.add(book, events, cursor);
  }

  /** Publishes what the real fund is worth, once the office has closed or when that has moved. */
  private async price(ebb: Ebb) {
    const { token } = ebb.fund;
    const due = BigInt(lastClose(Date.now() / 1000));
    const target = toUnits(await realPrice(ebb.fund.code));
    // A price that went stale cannot be read. The real one is then tried as it is.
    let last = { seq: 0n, as_of: 0n, price: target };
    try {
      last = await ebb.read("guard", "nav", { fund: token });
    } catch (e) {
      if (!(e instanceof EbbError && e.code === 200)) throw e;
    }
    if (last.as_of >= due && Math.abs(Number(target) / Number(last.price) - 1) < MOVED) return;
    await movePrice(ebb, last, target, last.as_of > due ? last.as_of : due, navKeys(), this.signer("admin"), STEPS);
  }

  private async bids(ebb: Ebb) {
    const { bids } = await ebb.line();
    for (const role of buyers) {
      const want = demoLines[ebb.fund.code][role];
      const signer = this.signer(role);
      const mine = bids.filter((b) => b.owner === signer.address);
      if (!want) {
        for (const old of mine) await ebb.cancelBid(signer, old.id);
        continue;
      }
      const good = (b: BidRow) => b.usdc >= want.usdc * 0.8 && b.expiresAt - Date.now() > DAY;
      if (mine.some(good)) continue;
      for (const old of mine) await ebb.cancelBid(signer, old.id);
      const { usdc, shares } = await ebb.holdings(signer.address);
      if (shares[ebb.fund.code] === null) await ebb.openAccount(signer);
      // One wallet stands behind its bids in every fund.
      const all = this.ebbs.reduce((sum, e) => sum + (demoLines[e.fund.code][role]?.usdc ?? 0), 0);
      if (usdc < all * 2) {
        await ebb.act("issuer", "grant", { to: signer.address, shares: 0n, usdc: toUnits(all * 20) }, this.signer("admin"));
      }
      await ebb.placeBid(signer, want.usdc, want.base, want.rate);
    }
  }

  /** Orders that have ended and were meant for the fund. Anybody may do this; we do it so that no seller has to come back. */
  private async cash(ebb: Ebb) {
    const { asks } = await ebb.line();
    for (const ask of asks.filter((a) => a.toFund && a.expiresAt <= Date.now())) {
      try {
        await ebb.cashIn(this.signer("admin"), ask.id);
      } catch (e) {
        // The shares have left the wallet, or the network's clock is a moment behind ours.
        if (!(e instanceof EbbError && (e.code === 302 || e.code === 306))) throw e;
      }
    }
  }

  /** Orders meet when they are placed. This catches the ones whose money came back later. */
  private async cross(ebb: Ebb) {
    const { bids, asks } = await ebb.line();
    const bid = bids.find((b) => b.base === 0 && b.rate === 0 && b.usdc >= 1);
    const ask = bid && asks.find((a) => a.shares >= 1 && a.owner !== bid.owner);
    if (bid && ask) await ebb.cross(this.signer("admin"), ask.id, bid.id);
  }

  /** Looks at the reserve for payouts, and tops it up from new accounts. It uses none of the demo accounts, so it runs beside the other jobs. */
  topUp = () => (this.filling ??= this.fillReserve().finally(() => (this.filling = undefined)));

  private async fillReserve() {
    if (!this.ebb.at.payout) return;
    try {
      await this.lookAtReserve();
      const { asked, failed } = await refill(this.ebb, 3);
      if (asked) await this.lookAtReserve();
      if (failed.length) throw new Error(`${failed.length} of ${asked} refills failed: ${failed[0]}`);
      delete this.problems.reserve;
    } catch (e) {
      this.problems.reserve = e instanceof Error ? e.message : String(e);
      console.error(new Date().toISOString(), "reserve", e);
    }
  }

  private async lookAtReserve() {
    const usdc = await payoutReserve(this.ebb);
    this.reserve = { usdc, low: usdc < LOW, at: Date.now() };
    if (this.reserve.low) console.warn(new Date().toISOString(), `reserve is low: ${usdc} USDC`);
  }

  /** Every job runs, whatever happens to the others. A visitor who asks for something gets their turn between two jobs. */
  tick = () => (this.round ??= this.jobs().finally(() => (this.round = undefined)));

  private async jobs() {
    const jobs: [string, () => Promise<unknown>][] = [];
    for (const job of ["cash", "price", "bids", "cross"] as const) for (const ebb of this.ebbs) jobs.push([`${job} ${ebb.fund.code}`, () => this[job](ebb)]);
    for (const [name, job] of [...jobs, ["index", this.index] as const]) {
      try {
        await this.alone(job);
        delete this.problems[name];
      } catch (e) {
        this.problems[name] = e instanceof Error ? e.message : String(e);
        console.error(new Date().toISOString(), name, e);
      }
    }
    this.lastRun = Date.now();
  }

  /** Takes the other side of one waiting order, as the next visitor would. */
  meet = (side: "sell" | "buy", id: string, fund: string): Promise<{ tx: string }> =>
    this.alone(async () => {
      const ebb = this.ebb.in(fund);
      let line = await ebb.line();
      // A server of the network can be a moment behind, and not know a new order yet.
      for (let i = 0; i < 3 && !(side === "sell" ? line.asks : line.bids).some((o) => o.id === id); i++) {
        await new Promise((r) => setTimeout(r, 1_000));
        line = await ebb.line();
      }
      if (side === "sell") {
        const ask = line.asks.find((a) => a.id === id);
        if (!ask) throw new EbbError("This order was already filled or cancelled.", "NotFound", 102);
        if (ask.shares < 0.01) throw new EbbError("The wallet no longer holds the shares for this order.", "NotFunded", 302);
        const buyer = this.signer("buyer");
        const { nav } = await ebb.price();
        await this.stock(ebb, "buyer", 0, Math.max(ask.shares * nav * 1.01, 10));
        // Orders ahead of this one are served first, so the bid has to reach past them.
        const ahead = line.asks.slice(0, line.asks.indexOf(ask) + 1).reduce((sum, a) => sum + a.shares, 0);
        const sent = await ebb.placeBid(buyer, Math.max(ahead * nav, 10), 0, 0);
        if (sent.value.id) await ebb.cancelBid(buyer, sent.value.id);
        await this.index();
        return { tx: sent.hash };
      }
      const bid = line.bids.find((b) => b.id === id);
      if (!bid) throw new EbbError("This order was already filled or cancelled.", "NotFound", 102);
      if (bid.usdc < 0.01) throw new EbbError("The wallet no longer holds the USDC for this order.", "NotFunded", 302);
      // A sale starts with the cheapest buyer, so it has to be large enough to reach this one.
      const seller = this.signer("seller");
      const { nav } = await ebb.price();
      const everything = await ebb.quote((line.bids.reduce((sum, b) => sum + b.usdc, 0) * 2) / nav, seller.address);
      let shares = 0;
      let reached = false;
      const cheapest = [...line.bids].filter((b) => b.usdc >= 0.01).sort((a, b) => cost(a, everything.waitDays) - cost(b, everything.waitDays));
      for (const [i, b] of cheapest.entries()) {
        shares += b.usdc / nav / (1 - cost(b, everything.waitDays) / 10_000);
        if (b === bid) {
          reached = i < 4;
          break;
        }
      }
      if (!reached) throw new EbbError("Four other buyers are ahead of this order. Offer a better price.", "behind", 303);
      // A discount that grows with the wait moves every second, so then a hair less than the line can take.
      const moving = cheapest.slice(0, cheapest.indexOf(bid) + 1).some((b) => b.rate > 0);
      shares = moving ? shares * 0.99999 : shares - 0.000001;
      await this.stock(ebb, "seller", shares, 0);
      const quote = await ebb.quote(shares, seller.address);
      const sent = await ebb.exit(seller, quote, quote.out * 0.999);
      await this.index();
      return { tx: sent.hash };
    });

  private async stock(ebb: Ebb, role: Role, shares: number, usdc: number) {
    const signer = this.signer(role);
    const { code, token } = ebb.fund;
    if ((await ebb.holdings(signer.address)).shares[code] === null) await ebb.openAccount(signer);
    const has = await ebb.balances(signer.address);
    // Enough for the next visitors too, so most of them do not have to wait for this.
    const [moreShares, moreUsdc] = [shares - has.shares, usdc - has.usdc].map((n) => toUnits(Math.max(0, n) * 10));
    const [to, admin] = [signer.address, this.signer("admin")];
    if (code !== MAIN_FUND && moreShares) await ebb.act("funds", "grant", { fund: token, to, shares: moreShares }, admin);
    const own = code === MAIN_FUND ? moreShares : 0n;
    if (own || moreUsdc) await ebb.act("issuer", "grant", { to, shares: own, usdc: moreUsdc }, admin);
  }
}

const cost = (b: { base: number; rate: number }, waitDays: number) => b.base + (b.rate * waitDays) / 365;
