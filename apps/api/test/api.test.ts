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

test("the buyers of every fund can take all that a new account holds of it", async () => {
  // Prices of 31 December 2026, rounded up. A sale reaches four buyers, and ours are three.
  const dear: Record<string, number> = { USTBL: 1.12, USDY: 1.17, USTRY: 1.1, CETES: 0.07, TESOURO: 0.24, SAFO: 1.05, SPKCC: 1.05, EUTBL: 1.15, UKTBL: 1.34, eurSAFO: 1.1, gbpSAFO: 1.33, chfSAFO: 1.17, eurSPKCC: 1.08, GILTS: 1.39, EUROB: 1.11, deJTRSY: 1.06, deJAAA: 1.08 };
  for (const [code, { investor, firm_a, firm_b }] of Object.entries(demoLines)) {
    const depth = (investor?.usdc ?? 0) + firm_a.usdc + firm_b.usdc;
    assert.ok(depth >= 250_000 * (dear[code] ?? 1), `${code}: ${depth}`);
  }
});

test("our investor leaves the quiet fund, and stays in line everywhere else", async () => {
  const keys = { investor: Keypair.random(), firm_a: Keypair.random(), firm_b: Keypair.random() };
  for (const [role, key] of Object.entries(keys)) process.env[envName(role as keyof typeof keys)] = key.secret();
  const later = Date.now() + 5 * 86_400_000;
  const run = async (code: string) => {
    const { ebb, did } = pretend(code, [
      { id: 1n, owner: keys.investor.publicKey(), usdc: demoLines[MAIN_FUND].investor!.usdc, expiresAt: later },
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

test("the test buyer holds enough for the orders ahead of the visitor's too", async () => {
  for (const role of ["buyer", "admin"] as const) process.env[envName(role)] = Keypair.random().secret();
  let usdc = 55_000;
  let paid = 0;
  const asks = [
    { id: "134", owner: "somebody else", shares: 100_000 },
    { id: "151", owner: "a visitor", shares: 9_000 },
  ];
  const ebb = {
    at: { funds: [], network: { passphrase: "Test SDF Network ; September 2015" }, contracts: { book: "book" } },
    fund: { code: MAIN_FUND, token: "token" },
    in: () => ebb,
    line: async () => ({ bids: [], asks }),
    price: async () => ({ nav: 1 }),
    holdings: async () => ({ usdc, shares: { [MAIN_FUND]: 0 } }),
    balances: async () => ({ usdc, shares: 0 }),
    act: async (_: string, __: string, args: { usdc: bigint }) => void (usdc += Number(args.usdc) / 1e7),
    placeBid: async (_: unknown, amount: number) => {
      assert.ok(usdc >= amount, `holds ${usdc}, needs ${amount}`);
      paid = amount;
      return { hash: "tx", value: {} };
    },
    events: async () => ({ events: [], cursor: "1" }),
  };
  const sent = await new Keeper(ebb as unknown as Ebb, new Store(":memory:")).meet("sell", "151", MAIN_FUND);
  assert.equal(sent.tx, "tx");
  assert.equal(paid, 109_000);
});
