// Adds what lenders and the last line of the slip on the Proof page need, to the Ebb that is already on testnet:
// a DEMO lending market with test dollars, and a fund that froze the first buyer in its line.
// Run it after `book`, because both belong to one book, and `story` after it. It makes them again each time.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import deployment from "@ebb/sdk/deployment.json" with { type: "json" };
import { type ContractName, type Deployment, Ebb, keySigner, MAIN_FUND, spec, toUnits } from "@ebb/sdk";
import { Address, Operation, scValToNative } from "@stellar/stellar-sdk";
import { navKeys, navSigner, type Role, secretOf } from "../src/keys.ts";
import { LAB_HOURS, lastClose, publishNav } from "../src/nav.ts";
import { makeToken } from "./funds.ts";

const root = join(import.meta.dirname, "../../..");
const at = structuredClone(deployment) as Deployment;
const ebb = new Ebb(at);
const { chain } = ebb;
const signer = (role: Role) => keySigner(secretOf(role), at.network.passphrase);
const admin = signer("admin");
const { book, guard, issuer } = at.contracts;
const { usdc } = at.tokens;
const save = () => writeFileSync(join(root, "packages/sdk/src/deployment.json"), `${JSON.stringify(at, null, 2)}\n`);

/** Test dollars to lend. */
const CASH = 10_000_000;
/** 90% of the full price, at most 0.5% off, and 1% interest a minute so that a loan goes bad while you watch. */
const TERMS = { ltv_bps: 9_000, max_discount_bps: 50, rate_bps_per_min: 100 };

async function make(name: ContractName, crate: string, args: object) {
  const wasm = readFileSync(join(root, `contracts/target/wasm/${crate}.wasm`));
  const wasmHash = scValToNative((await chain.send(Operation.uploadContractWasm({ wasm }), admin)).value!);
  const constructorArgs = spec(name).funcArgsToScVals("__constructor", args);
  const made = await chain.send(Operation.createCustomContract({ address: new Address(admin.address), wasmHash, constructorArgs }), admin);
  const id = Address.fromScVal(made.value!).toString();
  console.log(`- ${crate} is at ${id}`);
  return id;
}

const lend = await make("lend", "lend_demo", { config: { book, usdc, ...TERMS } });
await ebb.act("issuer", "set_holder", { who: lend, allowed: true }, admin);
for (const { code, token } of at.funds) if (code !== MAIN_FUND) await ebb.act("funds", "set_holder", { fund: token, who: lend, allowed: true }, admin);
await ebb.act("issuer", "grant", { to: lend, shares: 0n, usdc: toUnits(CASH) }, admin);
at.lend = lend;
save();
console.log(`- every fund has approved it, and it can lend ${CASH} test USDC`);

const stand = await make("funds", "mock_funds", { admin: admin.address, guard, usdc, first: issuer });
const { token: fund } = await makeToken(ebb, "FROZEN", stand);
await ebb.actOn("funds", stand, "add_fund", { fund }, admin);
await ebb.act("guard", "add_fund", { fund, signers: navKeys().map(navSigner), hours: LAB_HOURS }, admin);
await publishNav(ebb, fund, toUnits(1), BigInt(lastClose(Date.now() / 1000)), BigInt(Math.floor(Date.now() / 1000)), navKeys(), admin);
await ebb.act("book", "add_fund", { fund, door: undefined }, admin);
const allow = (who: string, allowed: boolean) => ebb.actOn("funds", stand, "set_holder", { fund, who, allowed }, admin);
await allow(book, true);

/** Waits for the full price as long as Ebb lets an order wait. */
async function standInLine(role: "stranger" | "investor", amount: number, allowance: number) {
  const buyer = signer(role);
  await chain.send(chain.tokenCall(fund, "trust", buyer.address), buyer);
  await allow(buyer.address, true);
  const { sequence } = await chain.server.getLatestLedger();
  await ebb.act("book", "place_bid", {
    buyer: buyer.address, fund, max_usdc: toUnits(amount), base_bps: 0, rate_bps: 0,
    expires_at: BigInt(Math.floor(Date.now() / 1000) + 29 * 86_400), allow: { amount: toUnits(allowance), until: sequence + 550_000 },
  }, buyer);
}
const { stranger, seller } = at.lab;
await chain.send(chain.tokenCall(usdc, "trust", stranger), signer("stranger"));
await ebb.act("issuer", "grant", { to: stranger, shares: 0n, usdc: toUnits(1_000) }, admin);
await standInLine("stranger", 1_000, 1_000);
await allow(stranger, false);
// This wallet also stands in line for the real demo funds, so its allowance covers those too.
await standInLine("investor", 100_000, 1_000_000);
await ebb.actOn("funds", stand, "open_account", { user: seller }, signer("lab"));
at.lab.frozen = { fund, issuer: stand };
save();
console.log("- the first buyer in line of that fund is frozen, and the next one is not");
