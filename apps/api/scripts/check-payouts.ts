// Sells fund shares from new accounts on testnet and has the money paid out on every network at the same time.
// Needs no keys and no running API. Name networks to try only those: npm run check:payouts -w @ebb/api base polygon
import assert from "node:assert/strict";
import deployment from "@ebb/sdk/deployment.json" with { type: "json" };
import { arrivalUrl, delivery, deliveryFee, type Deployment, Ebb, feeCap, keySigner, type NetworkId, networks, newSecret, sellAndSend } from "@ebb/sdk";

/** Large enough that the price moves between signing and settling. */
const SHARES = 5_000;
const PATIENCE = 180_000;
/** Nobody's address. What arrives there is test money. */
const to = "0xd6ae3981267d8bc76abb8c5658ac33a8ac7ea196";

const ebb = new Ebb(deployment as Deployment);
const named = process.argv.slice(2) as NetworkId[];
const all = named.length ? named : (Object.keys(networks) as NetworkId[]);

async function pay(network: NetworkId) {
  const me = keySigner(newSecret(), ebb.at.network.passphrase);
  await ebb.openAccount(me);
  const [before, fee, quote] = await Promise.all([ebb.balances(me.address), deliveryFee(network), ebb.quote(SHARES, me.address)]);
  const sent = await sellAndSend(ebb, me, quote, quote.out * 0.999, { network, to, fee });
  const after = await ebb.balances(me.address);
  assert.equal(before.shares - after.shares, SHARES, "the shares are still there");
  assert.ok(after.usdc - before.usdc < 0.000001, "money stayed behind on Stellar");
  const start = Date.now();
  while (Date.now() - start < PATIENCE) {
    const { arrived, failed } = await delivery(sent.hash).catch(() => ({ arrived: null, failed: false }));
    assert.ok(!failed, "Circle could not deliver it");
    if (arrived) return { network, usdc: sent.value.sent, "fee at most": feeCap(fee), seconds: Math.round((Date.now() - start) / 1000), left: ebb.txUrl(sent.hash), arrived: arrivalUrl(network, arrived) };
    await new Promise((r) => setTimeout(r, 2_000));
  }
  throw new Error(`not delivered after ${PATIENCE / 1000} s: ${ebb.txUrl(sent.hash)}`);
}

const done = await Promise.allSettled(all.map(pay));
for (const [i, d] of done.entries()) console.log(all[i], d.status === "fulfilled" ? d.value : d.reason);
if (done.some((d) => d.status === "rejected")) process.exitCode = 1;
