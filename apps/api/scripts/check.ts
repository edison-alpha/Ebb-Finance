// Walks one new account through everything the app can do, on testnet. The API has to be running.
// With EBB_REPORT it also adds what it found to that file, for the Proof page. .github/workflows/proof.yml runs it like that.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import deployment from "@ebb/sdk/deployment.json" with { type: "json" };
import { attempt, type Attempt, attempts, delivery, deliveryFee, type Deployment, Ebb, keySigner, type Liquidation, MAIN_FUND, type NetworkId, newSecret, sellAndSend, sellPastFrozen, type Trade } from "@ebb/sdk";
import { loanGoneBad } from "./loan.ts";

const API = process.env.EBB_API ?? "http://localhost:4100";
const code = process.argv[2] ?? MAIN_FUND;
const ebb = new Ebb(deployment as Deployment, code);
const me = keySigner(newSecret(), ebb.at.network.passphrase);

type Step = { name: string; seconds: number; tx?: string; network?: NetworkId; arrived?: string; /** What became of a loan. */ liquidation?: Liquidation; /** A sale past a frozen buyer. */ passedOver?: boolean };
const begun = Date.now();
const steps: Step[] = [];
let error: string | undefined;

async function step<T>(name: string, job: () => Promise<T>): Promise<T> {
  const start = performance.now();
  const value = await job();
  const seconds = Math.round((performance.now() - start) / 100) / 10;
  const { hash, tx, network, arrived, liquidation, passedOver } = (value ?? {}) as Partial<Step & { hash: string }>;
  steps.push({ name, seconds, tx: hash ?? tx, network, arrived, liquidation, passedOver });
  console.log(`ok  ${name} (${seconds.toFixed(1)} s)`);
  return value;
}

/** Also written when something failed: a robot that only reports good days proves nothing. */
function report() {
  const file = process.env.EBB_REPORT;
  if (!file) return;
  let old: unknown[] = [];
  try {
    old = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    // The first run has nothing to add to.
  }
  const run = { at: begun, ok: !error, seconds: (Date.now() - begun) / 1000, url: process.env.EBB_RUN_URL, steps, error };
  writeFileSync(file, `${JSON.stringify([run, ...old].slice(0, 60), null, 1)}\n`);
}
process.on("uncaughtExceptionMonitor", (e) => {
  error = String(e.message).split("\n")[0].slice(0, 200);
  report();
});
async function api<T>(path: string, body?: object): Promise<T> {
  const res = await fetch(API + path, body && { method: "POST", body: JSON.stringify(body) });
  const value = await res.json();
  assert.ok(res.ok, `${path}: ${JSON.stringify(value)}`);
  return value as T;
}
/** The keeper refills its buyers on its own clock, and may take a waiting order before we ask. That order was met all the same. */
async function meet(side: "sell" | "buy", id: string) {
  try {
    return await api<{ tx: string }>("/demo/meet", { side, id, fund: code });
  } catch (e) {
    // 102: the order is no longer in line.
    if (!(e as Error).message.includes('"code":102')) throw e;
  }
}
const near =(a: number, b: number, by = 0.01) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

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

// More than the people at the full price can take right now, so that some of it has to wait.
const inLine = (await ebb.line()).bids.filter((b) => b.base + b.rate === 0).reduce((sum, b) => sum + b.usdc, 0);
const ask = await step("stand in line to sell", async () => ebb.placeAsk(me, 9_000 + Math.ceil(inLine / (await ebb.price()).nav)));
assert.ok(ask.value.id, "nothing is waiting");
await step("a test buyer takes it", () => meet("sell", ask.value.id!));
assert.ok(!(await ebb.line()).asks.some((a) => a.id === ask.value.id));

const bid = await step("stand in line to buy", () => ebb.placeBid(me, 2_000, 0, 0));
assert.ok(bid.value.id, "nothing is waiting");
await step("a test seller takes it", () => meet("buy", bid.value.id!));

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
steps.push({ name: `${Object.keys(attempts).length} bad sales, each refused for its own reason`, seconds: 0 });

if (ebb.at.lab.frozen) {
  // The contract itself says who bought, and this fails if a frozen buyer is among them.
  await step("sell 100 shares past a buyer the fund has frozen", async () => ({ hash: (await sellPastFrozen(ebb, me)).hash, passedOver: true }));
}

if (ebb.at.lend) {
  const { opened, end } = await loanGoneBad(ebb, me, step);
  const l = end.liquidation;
  assert.equal(l.badDebt, 0, "the loan was not paid back in full");
  near(l.repaid, l.owed, 0);
  near(l.out, l.repaid + l.toOwner, 0.000001);
  console.log(`    loan ${opened.value}: ${l.shares} sold, ${l.atNav} at full price, ${l.repaid} repaid, ${l.toOwner} back to the borrower`);
}

if (ebb.at.payout) {
  await step("sell 100 shares and send the money to Base", async () => {
    const network = "base" as const;
    const [fee, price] = await Promise.all([deliveryFee(network), ebb.quote(100, me.address)]);
    // Nobody's address. What arrives there is test money.
    const sent = await sellAndSend(ebb, me, price, price.out * 0.999, { network, to: "0xd6ae3981267d8bc76abb8c5658ac33a8ac7ea196", fee });
    for (const start = Date.now(); Date.now() - start < 180_000; ) {
      const { arrived, failed } = await delivery(sent.hash).catch(() => ({ arrived: null, failed: false }));
      assert.ok(!failed, "Circle could not deliver it");
      if (arrived) return { hash: sent.hash, network, arrived };
      await new Promise((r) => setTimeout(r, 2_000));
    }
    throw new Error("the money did not arrive on Base within three minutes");
  });
}
report();
console.log(`\nEverything works. Sale: ${ebb.txUrl(sale.hash)}`);
