import assert from "node:assert/strict";
import { test } from "node:test";
import { demoLines, type Ebb, MAIN_FUND, QUIET_FUND } from "@ebb/sdk";
import { Keypair } from "@stellar/stellar-sdk";
import { Keeper } from "../src/keeper.ts";
import { envName } from "../src/keys.ts";
import { lastClose } from "../src/nav.ts";
import { accountsFor, FULL, LOW } from "../src/reserve.ts";
import { Store } from "../src/store.ts";

const at = (iso: string) => Date.parse(iso) / 1000;

test("the price belongs to the last working day's close", () => {
  const friday = at("2027-01-01T17:00:00+07:00");
  assert.equal(lastClose(friday), friday);
  assert.equal(lastClose(friday - 1), at("2026-12-31T17:00:00+07:00"));
  assert.equal(lastClose(at("2027-01-03T12:00:00+07:00")), friday);
  assert.equal(lastClose(at("2027-01-04T16:59:59+07:00")), friday);
  assert.equal(lastClose(at("2027-01-04T17:00:00+07:00")), at("2027-01-04T17:00:00+07:00"));
});

test("events are kept once, in order, and whole transactions come back", () => {
  const store = new Store(":memory:");
  const e = (id: string, tx: string, data: Record<string, string>) => ({ id, tx, at: 1, name: "filled", data });
  store.add("B", [e("2", "t1", { buyer: "me" }), e("1", "t1", { seller: "x" }), e("3", "t2", { buyer: "y" })], "c1");
  store.add("B", [e("3", "t2", { buyer: "y" })], "c2");
  assert.equal(store.cursor("B"), "c2");
  assert.deepEqual(store.events("B").map((x) => x.id), ["1", "2", "3"]);
  assert.deepEqual(store.events("B", "me").map((x) => x.id), ["1", "2"]);
  assert.deepEqual(store.events("other"), []);
  store.close();
});

test("the reserve is filled up from new accounts only while something is missing", () => {
  assert.equal(accountsFor(FULL), 0);
  assert.equal(accountsFor(FULL + 16_000), 0);
  assert.equal(accountsFor(FULL - 1), 1);
  assert.ok(accountsFor(0) > accountsFor(LOW));
});

/** An Ebb with one fund, whose line and wallet we make up. It writes down what the keeper does. */
function pretend(code: string, bids: { id: bigint; owner: string; usdc: number; expiresAt: number }[]) {
  const did: string[] = [];
  const ebb = {
    at: { funds: [{ code }], network: { passphrase: "Test" } },
    fund: { code },
    in: () => ebb,
    line: async () => ({ bids, asks: [] }),
    holdings: async () => ({ usdc: 1e9, shares: { [code]: 0 } }),
    cancelBid: async (_: unknown, id: bigint) => did.push(`cancel ${id}`),
    placeBid: async (_: unknown, usdc: number, base: number, rate: number) => did.push(`bid ${usdc} ${base} ${rate}`),
  };
  return { ebb: ebb as unknown as Ebb, did };
}

test("our investor leaves the quiet fund, and stays in line everywhere else", async () => {
  const keys = { investor: Keypair.random(), firm_a: Keypair.random(), firm_b: Keypair.random() };
  for (const [role, key] of Object.entries(keys)) process.env[envName(role as keyof typeof keys)] = key.secret();
  const later = Date.now() + 5 * 86_400_000;
  const run = async (code: string) => {
    const { ebb, did } = pretend(code, [
      { id: 1n, owner: keys.investor.publicKey(), usdc: 6_000, expiresAt: later },
      { id: 2n, owner: "a visitor", usdc: 500, expiresAt: later },
    ]);
    await new Keeper(ebb, new Store(":memory:"))["bids"](ebb);
    return did;
  };
  const { firm_a: a, firm_b: b } = demoLines[QUIET_FUND];
  const firms = (x: typeof a) => `bid ${x.usdc} ${x.base} ${x.rate}`;
  assert.deepEqual(await run(QUIET_FUND), ["cancel 1", firms(a), firms(b)]);
  assert.deepEqual(await run(MAIN_FUND), [firms(demoLines[MAIN_FUND].firm_a), firms(demoLines[MAIN_FUND].firm_b)]);
});
