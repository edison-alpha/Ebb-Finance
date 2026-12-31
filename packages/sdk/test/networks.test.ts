import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { baseAddress, baseFee, delivery, feeCap } from "../src/index.ts";

const real = globalThis.fetch;
afterEach(() => void (globalThis.fetch = real));
const answer = (body: unknown, status = 200) => void (globalThis.fetch = async () => new Response(JSON.stringify(body), { status }));

// From EIP-55 itself.
const good = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";

test("an address on Base is read with its checksum", () => {
  assert.equal(Buffer.from(baseAddress(good)!).toString("hex"), good.slice(2).toLowerCase());
  assert.ok(baseAddress(` ${good.toLowerCase()} `), "all small letters carry no checksum");
  assert.ok(baseAddress(`0x${good.slice(2).toUpperCase()}`));
  assert.equal(baseAddress(good.replace("5aA", "5aa")), null, "one wrong capital");
  assert.equal(baseAddress(good.replace("6053", "6054")), null, "one wrong digit");
  for (const bad of ["", "0x", good.slice(2), good.slice(0, -1), `${good}0`, `0x${"0".repeat(40)}`, "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5"]) assert.equal(baseAddress(bad), null, bad);
});

test("the fee comes from the settled kind of transfer, and the cap is a fifth above it", async () => {
  answer([{ finalityThreshold: 1000, forwardFee: { med: 1 } }, { finalityThreshold: 2000, forwardFee: { low: 1, med: 55_000, high: 9 } }]);
  assert.equal(await baseFee(), 0.055);
  assert.equal(feeCap(0.055), 0.066);
  assert.equal(feeCap(0.0554671), 0.066561);
  answer([]);
  await assert.rejects(baseFee(), /no price/);
  answer({}, 500);
  await assert.rejects(baseFee(), /does not answer/);
});

test("a payment has arrived only once Circle confirms it on Base", async () => {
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
