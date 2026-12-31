import assert from "node:assert/strict";
import { test } from "node:test";
import { type EbbEvent, explain, fromUnits, newestSale, orderTerms, owedAt, spec, toTrades, toUnits } from "../src/index.ts";

test("amounts survive the trip to the chain and back", () => {
  for (const n of [0, 0.01, 0.1 + 0.2, 9_998.1234567, 250_000, 1_000_000_000]) assert.ok(Math.abs(fromUnits(toUnits(n)) - n) < 1e-6, String(n));
  assert.equal(toUnits(0.1 + 0.2), 3_000_000n);
  assert.equal(toUnits(1.99999999), 19_999_999n);
  assert.throws(() => toUnits(-1));
  assert.throws(() => toUnits(NaN));
});

test("a short order never cuts off the money of a longer one", () => {
  const now = 1_000_000;
  const day = 86_400;
  const alone = orderTerms(100n, 1, [], now, 500);
  assert.equal(Number(alone.expires_at), now + day);
  assert.equal(alone.allow.amount, 100n);

  const beside = orderTerms(100n, 1, [{ left: 40n, expires_at: BigInt(now + 30 * day) }], now, 500);
  assert.equal(Number(beside.expires_at), now + day);
  assert.equal(beside.allow.amount, 140n);
  assert.ok((beside.allow.until - 500) * 5 >= 30 * day);

  // One that has ended already needs nothing any more.
  assert.deepEqual(orderTerms(100n, 1, [{ left: 40n, expires_at: BigInt(now - 1) }], now, 500), alone);
  // Unless the fund still has to take it: then the allowance has to outlast the order.
  assert.equal(orderTerms(100n, 1, [{ left: 40n, expires_at: BigInt(now - 1), to_fund: true }], now, 500).allow.amount, 140n);
  const last = orderTerms(100n, 1, [], now, 500, true);
  assert.equal(Number(last.expires_at), now + day);
  assert.ok((last.allow.until - 500) * 5 >= 8 * day);
  // Two minutes, for people who want to see the end of it.
  assert.equal(Number(orderTerms(100n, 2 / 1_440, [], now, 500, true).expires_at), now + 120);
  // The contract refuses anything over 30 days on its own clock, which runs a little behind.
  assert.ok(Number(orderTerms(100n, 30, [], now, 500).expires_at) < now - 60 + 30 * day);
});

test("the first code in the network's text is the one that counts", () => {
  const e = explain('HostError: Error(Contract, #301)\n\nEvent log: ["failing with contract error", Error(Contract, #10)]');
  assert.equal(e.code, 301);
  assert.equal(e.reason, "Slippage");
  assert.equal(explain("HostError: Error(Contract, #10)").code, undefined);
  assert.match(explain("HostError: Error(Contract, #10)").message, /does not hold enough/);
  assert.match(explain("something else").message, /nothing was moved/);
});

test("every code in the contract has words, and the other way round", async () => {
  const { refusals } = await import("../src/errors.ts");
  const codes = [...spec("book").errorCases(), ...spec("desk").errorCases(), ...spec("lend").errorCases().filter((c) => Number(c.value) >= 700)].map((c) => Number(c.value));
  assert.deepEqual(codes.sort((a, b) => a - b), Object.keys(refusals).map(Number));
});

test("a debt grows between two readings as the contract counts it", () => {
  const loan = { debt: 90, openedAt: 1_000_000 };
  assert.equal(owedAt(loan, { rate: 0.01 }, 1_000_000), 90);
  assert.ok(Math.abs(owedAt(loan, { rate: 0.01 }, 1_000_000 + 180_000) - 92.7) < 1e-9);
  // The network's clock can be a moment ahead of ours.
  assert.equal(owedAt(loan, { rate: 0.01 }, 999_000), 90);
});

const u = (n: number) => String(toUnits(n));
const event = (tx: string, name: string, data: EbbEvent["data"], at = 1): EbbEvent => ({ id: tx + name, tx, at, name, data });
const name = (a: string) => `<${a}>`;

test("a sale lists its buyers", () => {
  const events = [
    event("t1", "sold", { seller: "me", shares: u(100), gross: u(100), fee: u(0.01), usdc: u(99.95) }),
    event("t1", "filled", { buyer: "a", seller: "me", shares: u(60), usdc: u(60), discount: "0" }),
    event("t1", "filled", { buyer: "b", seller: "me", shares: u(40), usdc: u(39.96), discount: "10000000" }),
    event("t2", "sold", { seller: "other", shares: u(1), gross: u(1), fee: "0", usdc: u(1) }),
  ];
  const [trade, ...rest] = toTrades(events, "me", name);
  assert.equal(rest.length, 0);
  assert.deepEqual(trade.fills.map((f) => [f.who, Math.round(f.usdc), f.bps]), [["<a>", 60, 0], ["<b>", 40, 10]]);
  assert.ok(Math.abs(trade.bps - 5) < 1e-6);
});

test("meeting two buyers while getting in line is one sale", () => {
  const meets = (buyer: string, shares: number) => [
    event("t1", "sold", { seller: "me", shares: u(shares), gross: u(shares), fee: u(shares / 10_000), usdc: u(shares * 0.9999) }),
    event("t1", "filled", { buyer, seller: "me", shares: u(shares), usdc: u(shares), discount: "0" }),
  ];
  const trades = toTrades([...meets("a", 100), ...meets("b", 300)], "me", name);
  assert.equal(trades.length, 1);
  assert.equal(trades[0].shares, 400);
  assert.ok(Math.abs(trades[0].bps - 1) < 1e-6);
});

test("the newest sale counts every buyer it met, and nobody else's", () => {
  const sold = (tx: string, seller: string, shares: number) => event(tx, "sold", { seller, fund: "f", shares: u(shares), gross: u(shares), fee: "0", usdc: u(shares) });
  const sale = newestSale([sold("t1", "me", 5), sold("t2", "me", 100), sold("t2", "me", 300)], () => "BENJI");
  assert.deepEqual([sale?.tx, sale?.fund, sale?.shares, sale?.usdc], ["t2", "BENJI", 400, 400]);
  assert.equal(newestSale([], () => "BENJI"), null);
});

const bought = (tx: string, shares: number, at: number) => event(tx, "filled", { buyer: "me", seller: "s", shares: u(shares), usdc: u(shares), discount: "0" }, at);

test("what the fund paid for the rest of an order is a sale without a discount", () => {
  const events = [event("t1", "cashed_in", { owner: "me", id: "4", shares: u(70), usdc: u(70) }), event("t2", "cashed_in", { owner: "x", id: "5", shares: u(9), usdc: u(9) })];
  const trades = toTrades(events, "me", name);
  assert.equal(trades.length, 1);
  assert.deepEqual([trades[0].side, trades[0].usdc, trades[0].bps, trades[0].fee, trades[0].byFund], ["sell", 70, 0, 0, true]);
});

test("cashing in marks the purchase it came from", () => {
  const events = [bought("t1", 10, 1), bought("t2", 20, 2), event("t3", "redeemed", { holder: "me", shares: u(20), usdc: u(20) }, 3)];
  const trades = toTrades(events, "me", name);
  assert.deepEqual(trades.map((t) => [t.id, t.redeemed?.tx]), [["t2", "t3"], ["t1", undefined]]);
});

test("cashing in several purchases at once marks exactly those", () => {
  const events = [bought("t1", 10, 1), bought("t2", 20, 2), bought("t3", 24, 3), event("t4", "redeemed", { holder: "me", shares: u(30), usdc: u(30) }, 4)];
  assert.deepEqual(toTrades(events, "me", name).map((t) => [t.id, t.redeemed?.tx]), [["t3", undefined], ["t2", "t4"], ["t1", "t4"]]);
});

test("cashing in an amount that fits no purchase marks nothing", () => {
  const events = [bought("t1", 10, 1), bought("t2", 20, 2), event("t3", "redeemed", { holder: "me", shares: u(15), usdc: u(15) }, 3)];
  assert.ok(toTrades(events, "me", name).every((t) => !t.redeemed));
});

test("shares cashed in at one fund leave the same amount of another alone", () => {
  const codeOf = (token: unknown) => (token === "CR" ? "CETES" : "BENJI");
  const buy = (tx: string, fund: string, at: number) => event(tx, "filled", { fund, buyer: "me", seller: "s", shares: u(10), usdc: u(10), discount: "0" }, at);
  const events = [buy("t1", "LX", 1), buy("t2", "CR", 2), event("t3", "redeemed", { holder: "me", fund: "CR", shares: u(10), usdc: u(10) }, 3)];
  assert.deepEqual(toTrades(events, "me", name, codeOf).map((t) => [t.fund, t.redeemed?.tx]), [["CETES", "t3"], ["BENJI", undefined]]);
  // The first stand-in knows one fund and does not name it.
  const first = [buy("t1", "LX", 1), buy("t2", "CR", 2), event("t3", "redeemed", { holder: "me", shares: u(10), usdc: u(10) }, 3)];
  assert.deepEqual(toTrades(first, "me", name, codeOf).map((t) => [t.fund, t.redeemed?.tx]), [["CETES", undefined], ["BENJI", "t3"]]);
});

test("every listed fund has its own token and a line of demo buyers", async () => {
  const { demoLines, Ebb, priceSources, QUIET_FUND } = await import("../src/index.ts");
  const { default: at } = await import("../src/deployment.json", { with: { type: "json" } });
  const { funds } = at as never as { funds: { code: string; token: string }[] };
  assert.deepEqual(funds.map((f) => f.code), Object.keys(demoLines));
  assert.deepEqual(funds.map((f) => f.code), Object.keys(priceSources), "every fund says where its price comes from");
  assert.equal(new Set(funds.map((f) => f.token)).size, funds.length);
  // A link to a fund's page works in any spelling, so no two may differ in capitals only.
  assert.equal(new Set(funds.map((f) => f.code.toLowerCase())).size, funds.length);
  assert.deepEqual(Object.keys(demoLines).filter((code) => !demoLines[code].investor), [QUIET_FUND], "one fund where only the fund pays the full price");
  for (const { code, token } of funds) {
    assert.equal(new Ebb(at as never, code).fund.token, token);
    assert.equal(new Ebb(at as never).codeOf(token), code);
  }
});
