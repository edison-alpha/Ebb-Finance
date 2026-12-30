import assert from "node:assert/strict";
import { test } from "node:test";
import { type EbbEvent, explain, toTrades, toUnits } from "../src/index.ts";
import { RefusedLate, refusals } from "../src/errors.ts";

for (const [code, [reason, words]] of Object.entries(refusals)) {
  test(`code ${code} reads the same before and after sending: ${reason}`, () => {
    const early = explain(`HostError: Error(Contract, #${code})\nEvent log: Error(Contract, #10)`);
    const late = new RefusedLate("hash", [{ topics: ["error", { contract: Number(code) }] }]);
    for (const e of [early, late]) assert.deepEqual([e.code, e.reason, e.message], [Number(code), reason, words]);
  });
}

for (const [typed, units] of [
  [0, 0n], [0.0000001, 1n], [0.00000009, 0n], [0.1, 1_000_000n], [0.3, 3_000_000n], [0.7, 7_000_000n], [1.1, 11_000_000n],
  [1.005, 10_050_000n], [4.35, 43_500_000n], [9.99999999, 99_999_999n], [10, 100_000_000n], [999.9999999, 9_999_999_999n],
  [1_000, 10_000_000_000n], [8_192.1234567, 81_921_234_567n], [250_000, 2_500_000_000_000n], [1_234_567.89, 12_345_678_900_000n],
] as const) {
  test(`${typed} is ${units} on the chain`, () => assert.equal(toUnits(typed), units));
}

for (const wrong of [-0.0000001, -5, NaN, Infinity, -Infinity]) {
  test(`${wrong} is not an amount`, () => assert.throws(() => toUnits(wrong), RangeError));
}

// One sale to one buyer, seen from both sides, for prices from full to 5% off.
for (const bps of [0, 0.5, 1, 2.35, 3.71, 7.51, 10, 50, 100, 500]) {
  test(`both sides of a sale at ${bps} basis points off agree`, () => {
    const shares = 1_000;
    const pays = shares * (1 - bps / 10_000);
    const u = (n: number) => String(toUnits(n));
    const event = (name: string, data: EbbEvent["data"]): EbbEvent => ({ id: name, tx: "t", at: 1, name, data });
    const events = [
      event("sold", { seller: "s", shares: u(shares), gross: u(shares), fee: u(0.1), usdc: u(pays - 0.1) }),
      event("filled", { buyer: "b", seller: "s", shares: u(shares), usdc: u(pays), discount: String(Math.round(bps * 1_000_000)) }),
    ];
    const [[sell], [buy]] = ["s", "b"].map((who) => toTrades(events, who, (a) => a));
    assert.equal(sell.shares, buy.shares);
    assert.ok(Math.abs(sell.usdc + sell.fee - buy.usdc) < 1e-6);
    assert.ok(Math.abs(buy.bps - bps) < 1e-6);
    assert.ok(Math.abs(sell.bps - bps - 1) < 1e-3, "the seller also pays the fee of 1 basis point");
    assert.deepEqual(toTrades(events, "someone else", (a) => a), []);
  });
}
