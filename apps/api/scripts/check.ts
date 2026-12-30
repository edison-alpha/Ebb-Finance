// Walks one new account through everything the app can do, on testnet. The API has to be running.
import assert from "node:assert/strict";
import deployment from "@ebb/sdk/deployment.json" with { type: "json" };
import { attempt, type Attempt, attempts, type Deployment, Ebb, keySigner, MAIN_FUND, newSecret, type Trade } from "@ebb/sdk";

const API = process.env.EBB_API ?? "http://localhost:4100";
const code = process.argv[2] ?? MAIN_FUND;
const ebb = new Ebb(deployment as Deployment, code);
const me = keySigner(newSecret(), ebb.at.network.passphrase);

async function step<T>(name: string, job: () => Promise<T>): Promise<T> {
  const start = performance.now();
  const value = await job();
  console.log(`ok  ${name} (${((performance.now() - start) / 1000).toFixed(1)} s)`);
  return value;
}
async function api<T>(path: string, body?: object): Promise<T> {
  const res = await fetch(API + path, body && { method: "POST", body: JSON.stringify(body) });
  const value = await res.json();
  assert.ok(res.ok, `${path}: ${JSON.stringify(value)}`);
  return value as T;
}
const near = (a: number, b: number, by = 0.01) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

await step("open an account", () => ebb.openAccount(me));
let has = await ebb.balances(me.address);
near(has.shares, 250_000);
near(has.usdc, 50_000);

const quote = await step("ask for a price", () => ebb.quote(10_000, me.address));
assert.equal(quote.short, 0);
const sale = await step("sell 10,000 shares", () => ebb.exit(me, quote, quote.out * 0.999));
near(sale.value.out, quote.out);
near((await ebb.balances(me.address)).usdc, 50_000 + sale.value.out);
near((await ebb.balances(ebb.at.contracts.book)).usdc, 0, 0);

const ask = await step("stand in line to sell", () => ebb.placeAsk(me, 9_000));
assert.ok(ask.value.id, "nothing is waiting");
await step("a test buyer takes it", () => api("/demo/meet", { side: "sell", id: ask.value.id, fund: code }));
assert.ok(!(await ebb.line()).asks.some((a) => a.id === ask.value.id));

const bid = await step("stand in line to buy", () => ebb.placeBid(me, 2_000, 0, 0));
assert.ok(bid.value.id, "nothing is waiting");
await step("a test seller takes it", () => api("/demo/meet", { side: "buy", id: bid.value.id, fund: code }));

const read = () => api<Trade[]>(`/trades?account=${me.address}`);
const bought = (await step("read the history", read)).find((t) => t.side === "buy");
assert.ok(bought, "the purchase is missing");
await step("cash the shares in at the fund", () => ebb.redeem(me, bought.shares));
const trades = await read();
assert.ok(trades.find((t) => t.id === bought.id)?.redeemed, "the purchase is not marked as cashed in");
assert.ok(trades.some((t) => t.tx === sale.hash), "the sale is missing");
assert.ok(trades.every((t) => t.fund === code), "a trade is under the wrong fund");

const extra = await step("place and cancel an order", async () => {
  const placed = await ebb.placeBid(me, 100, 5, 500);
  await ebb.cancelBid(me, placed.value.id!);
  return placed.value.id;
});
assert.ok(!(await ebb.line()).bids.some((b) => b.id === extra));

const { events } = await step("read the history without the API", () => ebb.events());
assert.deepEqual(ebb.trades(events, me.address).map((t) => t.id), trades.map((t) => t.id));

for (const kind of Object.keys(attempts) as Attempt[]) {
  const no = await attempt(ebb, kind);
  assert.equal(no.code, attempts[kind], `${kind}: ${no.reason}`);
  console.log(`ok  refused: ${kind} (${no.code} ${no.reason})`);
}
console.log(`\nEverything works. Sale: ${ebb.txUrl(sale.hash)}`);
