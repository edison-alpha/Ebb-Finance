import { type BidRow, type Ebb, EbbError, keySigner, toUnits } from "@ebb/sdk";
import { keyOf, type Role, secretOf } from "./keys.ts";
import { lastClose, publishNav } from "./nav.ts";
import type { Store } from "./store.ts";

/** The demo's own buyers, so a visitor always finds somebody in line. */
const demoBids: { role: Role; usdc: number; base: number; rate: number }[] = [
  { role: "investor", usdc: 6_000, base: 0, rate: 0 },
  { role: "firm_a", usdc: 40_000, base: 1, rate: 300 },
  { role: "firm_b", usdc: 120_000, base: 3, rate: 500 },
];
const DAY = 86_400_000;

export class Keeper {
  private readonly ebb: Ebb;
  private readonly store: Store;
  /** One job at a time: the demo accounts cannot send two transactions at once. */
  private queue: Promise<unknown> = Promise.resolve();
  private reading?: Promise<void>;
  problems: Record<string, string> = {};
  lastRun = 0;

  constructor(ebb: Ebb, store: Store) {
    this.ebb = ebb;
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

  /** Publishes the fund's price once the office has closed. LXF is a money fund, so a share stays at 1. */
  private async price() {
    const { lxf } = this.ebb.at.tokens;
    const due = BigInt(lastClose(Date.now() / 1000));
    let last = { seq: 0n, as_of: 0n };
    try {
      last = await this.ebb.read("guard", "nav", { fund: lxf });
    } catch (e) {
      if (!(e instanceof EbbError && e.code === 200)) throw e;
    }
    if (last.as_of >= due) return;
    // Seconds always rise, also when the last number cannot be read because its price went stale.
    const seq = BigInt(Math.floor(Date.now() / 1000));
    await publishNav(this.ebb, lxf, toUnits(1), due, seq, (["nav_1", "nav_2", "nav_3"] as const).map(keyOf), this.signer("admin"));
  }

  private async bids() {
    const { bids } = await this.ebb.line();
    for (const want of demoBids) {
      const signer = this.signer(want.role);
      const mine = bids.filter((b) => b.owner === signer.address);
      const good = (b: BidRow) => b.usdc >= want.usdc * 0.8 && b.expiresAt - Date.now() > DAY;
      if (mine.some(good)) continue;
      for (const old of mine) await this.ebb.cancelBid(signer, old.id);
      const { usdc } = await this.ebb.balances(signer.address);
      if (usdc < want.usdc * 2) {
        await this.ebb.act("issuer", "grant", { to: signer.address, shares: 0n, usdc: toUnits(want.usdc * 20) }, this.signer("admin"));
      }
      await this.ebb.placeBid(signer, want.usdc, want.base, want.rate);
    }
  }

  /** Orders meet when they are placed. This catches the ones whose money came back later. */
  private async cross() {
    const { bids, asks } = await this.ebb.line();
    const bid = bids.find((b) => b.base === 0 && b.rate === 0 && b.usdc >= 1);
    const ask = bid && asks.find((a) => a.shares >= 1 && a.owner !== bid.owner);
    if (bid && ask) await this.ebb.cross(this.signer("admin"), ask.id, bid.id);
  }

  /** Every job runs, whatever happens to the others. */
  tick = () =>
    this.alone(async () => {
      for (const job of ["price", "bids", "cross", "index"] as const) {
        try {
          await this[job]();
          delete this.problems[job];
        } catch (e) {
          this.problems[job] = e instanceof Error ? e.message : String(e);
          console.error(new Date().toISOString(), job, e);
        }
      }
      this.lastRun = Date.now();
    });

  /** Takes the other side of one waiting order, as the next visitor would. */
  meet = (side: "sell" | "buy", id: string): Promise<{ tx: string }> =>
    this.alone(async () => {
      const line = await this.ebb.line();
      if (side === "sell") {
        const ask = line.asks.find((a) => a.id === id);
        if (!ask) throw new EbbError("This order is already gone.", "NotFound", 102);
        if (ask.shares < 0.01) throw new EbbError("The wallet no longer holds the LXF for this order.", "NotFunded", 302);
        const buyer = this.signer("buyer");
        await this.stock("buyer", 0, Math.max(ask.shares * 1.01, 10));
        // Orders ahead of this one are served first, so the bid has to reach past them.
        const ahead = line.asks.slice(0, line.asks.indexOf(ask) + 1).reduce((sum, a) => sum + a.shares, 0);
        const sent = await this.ebb.placeBid(buyer, Math.max(ahead, 10), 0, 0);
        if (sent.value.id) await this.ebb.cancelBid(buyer, sent.value.id);
        await this.index();
        return { tx: sent.hash };
      }
      const bid = line.bids.find((b) => b.id === id);
      if (!bid) throw new EbbError("This order is already gone.", "NotFound", 102);
      if (bid.usdc < 0.01) throw new EbbError("The wallet no longer holds the USDC for this order.", "NotFunded", 302);
      // A sale starts with the cheapest buyer, so it has to be large enough to reach this one.
      const seller = this.signer("seller");
      const everything = await this.ebb.quote(line.bids.reduce((sum, b) => sum + b.usdc, 0) * 2, seller.address);
      let shares = 0;
      let reached = false;
      const cheapest = [...line.bids].filter((b) => b.usdc >= 0.01).sort((a, b) => cost(a, everything.waitDays) - cost(b, everything.waitDays));
      for (const [i, b] of cheapest.entries()) {
        shares += b.usdc / (1 - cost(b, everything.waitDays) / 10_000);
        if (b === bid) {
          reached = i < 4;
          break;
        }
      }
      if (!reached) throw new EbbError("Four other buyers are ahead of this order. Offer a better price.", "behind", 303);
      // A discount that grows with the wait moves every second, so then a hair less than the line can take.
      const moving = cheapest.slice(0, cheapest.indexOf(bid) + 1).some((b) => b.rate > 0);
      shares = moving ? shares * 0.99999 : shares - 0.000001;
      await this.stock("seller", shares, 0);
      const quote = await this.ebb.quote(shares, seller.address);
      const sent = await this.ebb.exit(seller, quote, quote.out * 0.999);
      await this.index();
      return { tx: sent.hash };
    });

  private async stock(role: Role, shares: number, usdc: number) {
    const signer = this.signer(role);
    let has = await this.ebb.balances(signer.address);
    if (has.lxf + has.usdc === 0) {
      await this.ebb.openAccount(signer);
      has = await this.ebb.balances(signer.address);
    }
    const missing = { shares: Math.max(0, shares - has.lxf), usdc: Math.max(0, usdc - has.usdc) };
    if (missing.shares || missing.usdc) {
      await this.ebb.act("issuer", "grant", { to: signer.address, shares: toUnits(missing.shares * 1.1), usdc: toUnits(missing.usdc * 1.1) }, this.signer("admin"));
    }
  }
}

const cost = (b: { base: number; rate: number }, waitDays: number) => b.base + (b.rate * waitDays) / 365;
