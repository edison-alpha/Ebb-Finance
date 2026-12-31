import assert from "node:assert/strict";
import { test } from "node:test";
import { nextStep } from "../src/nav.ts";
import { agreed } from "../src/sources.ts";

const is = (n: number) => async () => n;

test("a price moves at most as far as the contract allows, and ends exactly on the real one", () => {
  for (const real of [10_853_970n, 598_690n, 2_267_260n, 10_000_001n, 10_000_000n]) {
    let price = 10_000_000n;
    let steps = 0;
    while (price !== real) {
      const next = nextStep(price, real);
      const moved = next > price ? next - price : price - next;
      // What nav_guard refuses: (price - last) * 50 > last.
      assert.ok(moved > 0n && moved * 50n <= price, `${price} to ${next}`);
      price = next;
      assert.ok(++steps < 200);
    }
  }
});

test("a price counts when the second source is close to it, silent or missing, and counts alone when the first is silent", async () => {
  assert.equal(await agreed(is(1.0854)), 1.0854);
  assert.equal(await agreed(is(1.0854), is(1.09)), 1.0854);
  assert.equal(await agreed(is(1.0854), () => Promise.reject(new Error("down"))), 1.0854);
  assert.equal(await agreed(() => Promise.reject(new Error("down")), is(1.09)), 1.09);
  assert.equal(await agreed(is(0), is(1.09)), 1.09);
});

test("no price counts when the sources disagree or none has one", async () => {
  await assert.rejects(agreed(is(1.0854), is(1.12)), /disagree/);
  await assert.rejects(agreed(is(1.0854), is(1.05)), /disagree/);
  for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) await assert.rejects(agreed(is(bad)), /no source/);
  await assert.rejects(agreed(() => Promise.reject(new Error("down")), () => Promise.reject(new Error("down"))), /no source/);
});
