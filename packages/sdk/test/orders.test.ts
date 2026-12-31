import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { lineOf, type Memo, pairOrders, readFundLine } from "../src/orders.ts";

const real = globalThis.fetch;
afterEach(() => void (globalThis.fetch = real));

const HOUR = 3_600_000;
const noon = Date.parse("2026-12-31T12:00:00Z");
/** One transaction, `hours` before noon. */
const row = (hours: number, memo: string, successful = true): Memo => ({ memo, successful, hash: `tx of ${memo}`, created_at: new Date(noon - hours * HOUR).toISOString() });
const line = (...rows: Memo[]) => lineOf(pairOrders(rows), noon);

test("an order waits until the same id is settled on the same side", () => {
  const now = line(row(9, "LIQ|BENJI|1a"), row(8, "PUR|BENJI|1b"), row(7, "LIQFL|BENJI|1c"), row(1, "NAV 1.00|LIQ|BENJI|1a"), row(1, "NAV 1.00|PUR|BENJI|1c"));
  assert.deepEqual(now.sellers.map((o) => o.id), ["1c"], "a settled purchase with the same id does not settle a sale");
  assert.deepEqual(now.buyers.map((o) => o.id), ["1b"]);
  assert.equal(now.sellers[0].tx, "tx of LIQFL|BENJI|1c");
});

test("dividends, scheduled purchases, other tokens and failed transactions are no orders", () => {
  const now = line(row(5, "DIVR 2026-12-30 3.4%"), row(4, "AIP|BENJI|2a"), row(4, "PUR|OTHER|2b"), row(3, "LIQ|BENJI|2c", false), { ...row(2, ""), memo: undefined });
  assert.deepEqual([now.sellers, now.buyers], [[], []]);
});

test("only sellers whose wait overlaps a buyer's wait count as met", () => {
  const now = line(
    row(40, "LIQ|BENJI|3a"), row(30, "NAV 1.00|LIQ|BENJI|3a"),
    row(35, "PUR|BENJI|3b"), row(31, "NAV 1.00|PUR|BENJI|3b"),
    row(20, "LIQ|BENJI|3c"), row(10, "NAV 1.00|LIQ|BENJI|3c"),
    row(9, "LIQ|BENJI|3d"), row(8.99, "NAV 1.00|LIQ|BENJI|3d"),
  );
  assert.deepEqual(now.recent, { sellers: 2, met: 1 }, "3d was settled within a minute and never waited");
});

test("what could swap is bounded by the smaller side", () => {
  const orders = pairOrders([row(3, "LIQ|BENJI|4a"), row(2, "PUR|BENJI|4b"), row(1, "PUR|BENJI|4c")]);
  [700, 200, 300].forEach((amount, i) => (orders[i].amount = amount));
  assert.equal(lineOf(orders, noon).couldSwap, 500);
  orders[2].amount = null;
  assert.equal(lineOf(orders, noon).couldSwap, 200, "an unknown amount counts as nothing");
});

/** A small Horizon: a page at a time, by cursor. */
function horizon(rows: { ledger: number; memo: string; hours: number }[], amounts: Record<string, string | null>) {
  const all = rows.map((r, i) => ({ ...row(r.hours, r.memo), hash: `h${i}`, paging_token: ((BigInt(r.ledger) << 32n) + BigInt(i)).toString() }));
  globalThis.fetch = (async (input: string) => {
    const url = new URL(input);
    const answer = (records: unknown[]) => new Response(JSON.stringify({ _embedded: { records } }));
    if (url.pathname === "/ledgers") return answer([{ sequence: 1_000_000 }]);
    const tx = url.pathname.match(/^\/transactions\/(\w+)\/operations$/)?.[1];
    if (tx) return amounts[tx] === null ? new Response("", { status: 404 }) : answer([{ type: "begin_sponsoring_future_reserves" }, { type: "payment", asset_code: "USDPEND", amount: amounts[tx] }]);
    const after = BigInt(url.searchParams.get("cursor")!);
    return answer(all.filter((r) => BigInt(r.paging_token) > after).slice(0, 200));
  }) as typeof fetch;
}

test("the line is read across pages and slices, each order once", async () => {
  const dividends = Array.from({ length: 450 }, () => ({ ledger: 990_000, memo: "DIVR 2026-12-30 3.4%", hours: 14 }));
  horizon([...dividends, { ledger: 990_001, memo: "LIQ|BENJI|5a", hours: 13 }, { ledger: 999_999, memo: "PUR|BENJI|5b", hours: 1 }], { h450: "1200.5000000", h451: "300.0000000" });
  const now = await readFundLine(noon);
  assert.deepEqual(now.sellers.map((o) => [o.id, o.amount]), [["5a", 1200.5]]);
  assert.deepEqual(now.buyers.map((o) => [o.id, o.amount]), [["5b", 300]]);
  assert.equal(now.couldSwap, 300);
});

test("an amount that cannot be read stays unknown, a line that cannot be read is an error", async () => {
  horizon([{ ledger: 999_000, memo: "LIQ|BENJI|6a", hours: 2 }], { h0: null });
  assert.equal((await readFundLine(noon)).sellers[0].amount, null);
  globalThis.fetch = async () => new Response("", { status: 503 });
  await assert.rejects(readFundLine(noon), /did not answer \(503\)/);
});
