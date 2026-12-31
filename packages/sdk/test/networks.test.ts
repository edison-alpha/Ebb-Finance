import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import deployment from "../src/deployment.json" with { type: "json" };
import { arrivalUrl, delivery, deliveryFee, type Deployment, Ebb, evmAddress, feeCap, keySigner, MAX_PAYOUT, networks, newSecret, payoutLimit, sellAndSend, sendAway, spec } from "../src/index.ts";

const real = globalThis.fetch;
afterEach(() => void (globalThis.fetch = real));
const answer = (body: unknown, status = 200) => void (globalThis.fetch = async () => new Response(JSON.stringify(body), { status }));

// From EIP-55 itself.
const good = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";

test("an address on the other networks is read with its checksum", () => {
  assert.equal(Buffer.from(evmAddress(good)!).toString("hex"), good.slice(2).toLowerCase());
  assert.ok(evmAddress(` ${good.toLowerCase()} `), "all small letters carry no checksum");
  assert.ok(evmAddress(`0x${good.slice(2).toUpperCase()}`));
  assert.equal(evmAddress(good.replace("5aA", "5aa")), null, "one wrong capital");
  assert.equal(evmAddress(good.replace("6053", "6054")), null, "one wrong digit");
  for (const bad of ["", "0x", good.slice(2), good.slice(0, -1), `${good}0`, `0x${"0".repeat(40)}`, "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5"]) assert.equal(evmAddress(bad), null, bad);
});

test("the fee comes from the settled kind of transfer, and the cap is a fifth above it", async () => {
  answer([{ finalityThreshold: 1000, forwardFee: { med: 1 } }, { finalityThreshold: 2000, forwardFee: { low: 1, med: 55_000, high: 9 } }]);
  assert.equal(await deliveryFee("base"), 0.055);
  assert.equal(feeCap(0.055), 0.066);
  assert.equal(feeCap(0.0554671), 0.066561);
  answer([]);
  await assert.rejects(deliveryFee("base"), /no price/);
  answer({}, 500);
  await assert.rejects(deliveryFee("base"), /does not answer/);
});

test("each network asks for its own fee and has its own explorer", async () => {
  const asked: string[] = [];
  globalThis.fetch = async (url) => {
    asked.push(new URL(String(url)).pathname);
    return Response.json([{ finalityThreshold: 2000, forwardFee: { med: 50_000 } }]);
  };
  for (const id of ["base", "ethereum", "avalanche"] as const) await deliveryFee(id);
  assert.deepEqual(asked, [6, 0, 1].map((domain) => `/v2/burn/USDC/fees/27/${domain}`));
  assert.equal(arrivalUrl("polygon", "0x1"), "https://amoy.polygonscan.com/tx/0x1");
  const all = Object.values(networks);
  assert.equal(new Set(all.map((n) => n.domain)).size, all.length);
});

/** An Ebb whose transactions end here, so the test can see what would be signed. */
function caught(answer: unknown) {
  const at = { ...deployment, payout: { desk: deployment.contracts.book, usdc: deployment.tokens.usdc } } as Deployment;
  const calls: { method: string; args: Record<string, unknown> }[] = [];
  const ebb = new Ebb(at);
  ebb.actOn = (async (name: "desk", _id: string, method: string, args: Record<string, unknown>) => {
    spec(name).funcArgsToScVals(method, args); // Throws when the contract would not understand it.
    calls.push({ method, args });
    return { hash: "h", at: 0, value: answer };
  }) as typeof ebb.actOn;
  return { ebb, calls, me: keySigner(newSecret(), at.network.passphrase) };
}

test("a sale and its payout are one call", async () => {
  const unit = 10_000_000n;
  const sale = { shares: 20n * unit, gross: 20n * unit, crossed: 20n * unit, fee: 20_000n, out: 20n * unit - 20_000n, short: 0n, nav: unit, wait: 86_400n, at: 100n, fills: [] };
  const { ebb, calls, me } = caught({ sale: Object.entries(sale), sent: 199_980_000n });
  const { value } = await sellAndSend(ebb, me, { shares: 20, expiresAt: 160_000 }, 19.9, { network: "arbitrum", to: good, fee: 0.05 });
  assert.equal(value.sent, 19.998);
  assert.equal(value.sale.out, 19.998);
  assert.equal(calls.length, 1);
  const { method, args } = calls[0];
  assert.equal(method, "sell_and_send");
  assert.equal(args.min_usdc_out, 199_000_000n);
  assert.deepEqual(args.payout, { domain: 3, to: evmAddress(good), max_fee: 600_000n });
});

test("a typo in the address stops everything before it is signed", async () => {
  const { ebb, calls, me } = caught(0n);
  const typo = { network: "optimism" as const, to: good.replace("6053", "6054"), fee: 0.05 };
  await assert.rejects(sendAway(ebb, me, 5, typo), /not an address on Optimism/);
  await assert.rejects(sellAndSend(ebb, me, { shares: 20, expiresAt: 160_000 }, 19, typo), /not an address on Optimism/);
  assert.equal(calls.length, 0);
});

test("one payment cannot empty the reserve for everybody else", async () => {
  const { ebb, calls, me } = caught(0n);
  const going = { network: "base" as const, to: good, fee: 0.05 };
  await assert.rejects(sendAway(ebb, me, MAX_PAYOUT + 1, going), /at most 10,000 USDC/);
  await assert.rejects(sellAndSend(ebb, me, { shares: 20_000, expiresAt: 160_000 }, MAX_PAYOUT + 1, going), /at most 10,000 USDC/);
  assert.equal(calls.length, 0);
  await sendAway(ebb, me, MAX_PAYOUT, going);
  assert.equal(calls.length, 1);
  for (const [holds, most] of [[500_000n, MAX_PAYOUT], [25n, 25], [0n, 0]] as const) {
    ebb.chain.balance = async () => holds * 10_000_000n;
    assert.equal(await payoutLimit(ebb), most);
  }
});

test("a payment has arrived only once Circle confirms it there", async () => {
  answer({}, 404);
  assert.deepEqual(await delivery("a"), { signed: false, arrived: null, failed: false });
  answer({ messages: [{ status: "pending_confirmations" }] });
  assert.deepEqual(await delivery("a"), { signed: false, arrived: null, failed: false });
  answer({ messages: [{ status: "complete", forwardState: "PENDING", forwardTxHash: "0x1" }] });
  assert.deepEqual(await delivery("a"), { signed: true, arrived: null, failed: false });
  answer({ messages: [{ status: "complete", forwardState: "CONFIRMED", forwardTxHash: "0x1" }] });
  assert.deepEqual(await delivery("a"), { signed: true, arrived: "0x1", failed: false });
  answer({ messages: [{ status: "complete", forwardState: "FAILED" }] });
  assert.equal((await delivery("a")).failed, true);
});
