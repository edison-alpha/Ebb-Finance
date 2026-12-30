import assert from "node:assert/strict";
import { test } from "node:test";
import { type EbbEvent, explain, fromUnits, spec, toTrades, toUnits } from "../src/index.ts";

test("amounts survive the trip to the chain and back", () => {
  for (const n of [0, 0.01, 0.1 + 0.2, 9_998.1234567, 250_000, 1_000_000_000]) assert.ok(Math.abs(fromUnits(toUnits(n)) - n) < 1e-6, String(n));
  assert.equal(toUnits(0.1 + 0.2), 3_000_000n);
  assert.equal(toUnits(1.99999999), 19_999_999n);
  assert.throws(() => toUnits(-1));
  assert.throws(() => toUnits(NaN));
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
  const codes = spec("book").errorCases().map((c) => Number(c.value));
  assert.deepEqual(codes.sort((a, b) => a - b), Object.keys(refusals).map(Number));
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

test("cashing in marks the purchase it came from", () => {
  const bought = (tx: string, shares: number, at: number) => event(tx, "filled", { buyer: "me", seller: "s", shares: u(shares), usdc: u(shares), discount: "0" }, at);
  const events = [bought("t1", 10, 1), bought("t2", 20, 2), event("t3", "redeemed", { holder: "me", shares: u(20), usdc: u(20) }, 3)];
  const trades = toTrades(events, "me", name);
  assert.deepEqual(trades.map((t) => [t.id, t.redeemed?.tx]), [["t2", "t3"], ["t1", undefined]]);
});
