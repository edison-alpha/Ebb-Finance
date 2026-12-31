import assert from "node:assert/strict";
import { test } from "node:test";
import { nextStep } from "../src/nav.ts";
import { demoLines, priceSources } from "@ebb/sdk";
import { agreed, sources } from "../src/sources.ts";

const is = (n: number) => async () => n;

test("every fund has a price, and a second source wherever the app says so", () => {
  assert.deepEqual(Object.keys(sources).sort(), Object.keys(demoLines).sort());
  for (const [code, { second }] of Object.entries(sources)) assert.equal(!!second, !!priceSources[code].check, code);
});

test("a price from Spiko or Centrifuge that is too old does not count, and euros are turned into dollars", async (t) => {
  let day = new Date(Date.now() - 86_400_000).toISOString();
  let tokens = 1;
  const answers = (url: string) => {
    if (url.includes("spiko.io")) return { day, amount: { value: "1.05", currency: "EUR" } };
    if (url.includes("frankfurter")) return { rates: { USD: 1.1 } };
    return { data: { tokens: { items: Array(tokens).fill({ tokenPrice: "1046259713754210000", tokenPriceComputedAt: String(Date.parse(day)) }) } } };
  };
  t.mock.method(globalThis, "fetch", async (url: string) => Response.json(answers(String(url))));
  assert.ok(Math.abs((await sources.EUTBL.first()) - 1.155) < 1e-9);
  assert.equal(await sources.deJTRSY.first(), 1.04625971375421);
  tokens = 2;
  await assert.rejects(sources.deJTRSY.first(), /2 tokens/);
  tokens = 1;
  day = new Date(Date.now() - 30 * 86_400_000).toISOString();
  await assert.rejects(sources.EUTBL.first(), /too old/);
  await assert.rejects(sources.deJTRSY.first(), /too old/);
});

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
