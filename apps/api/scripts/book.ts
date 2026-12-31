// Opens a new book on the Ebb that is already on testnet. The funds, their prices and all balances stay.
// Orders on the old book end there, and payouts need a new desk: run `npm run payout -- --new` after this.
// The demo lending market belongs to one book too: run `npm run lend`, and then `npm run story`.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Address, Operation, scValToNative } from "@stellar/stellar-sdk";
import { type ContractName, type Deployment, Ebb, keySigner, MAIN_FUND, spec, toUnits } from "@ebb/sdk";
import { keyOf, navKeys, navSigner, type Role } from "../src/keys.ts";
import { LAB_HOURS, lastClose, publishNav } from "../src/nav.ts";

const root = join(import.meta.dirname, "../../..");
const file = join(root, "packages/sdk/src/deployment.json");
const step = (text: string) => console.log(`- ${text}`);
/** Test dollars behind the main fund's door. */
const RESERVE = 1_000_000_000;

export async function openBook(old: Deployment) {
  const at = structuredClone(old);
  const { passphrase } = at.network;
  const signer = (role: Role) => keySigner(keyOf(role).secret(), passphrase);
  const admin = signer("admin");
  const { chain } = new Ebb(at);
  const { guard, issuer, funds } = at.contracts;
  const { usdc, main } = at.tokens;
  at.since = (await chain.server.getLatestLedger()).sequence;

  async function make(name: ContractName, crate: string, args: object | null) {
    const wasm = readFileSync(join(root, `contracts/target/wasm/${crate}.wasm`));
    const wasmHash = scValToNative((await chain.send(Operation.uploadContractWasm({ wasm }), admin)).value!);
    const constructorArgs = args ? spec(name).funcArgsToScVals("__constructor", args) : [];
    const made = await chain.send(Operation.createCustomContract({ address: new Address(admin.address), wasmHash, constructorArgs }), admin);
    return Address.fromScVal(made.value!).toString();
  }
  // The first stand-in cannot be reached by the book, so the main fund gets a door of its own.
  at.door = await make("funds", "mock_funds", { admin: admin.address, guard, usdc, first: issuer });
  const book = await make("book", "ebb_book", { admin: admin.address, guard, usdc, treasury: keyOf("treasury").publicKey(), min_order: toUnits(10) });
  at.contracts.book = book;
  // The broken fund keeps something back from one book only, so a new book gets its own and the old one still works.
  const leakyFund = await make("leaky", "leaky_fund", null);
  at.lab = { seller: at.lab.seller, stranger: at.lab.stranger, staleFund: at.lab.staleFund, leakyFund };
  delete at.payout;
  delete at.lend;
  step(`ebb_book is at ${book}, the main fund's door at ${at.door}`);

  const ebb = new Ebb(at);
  await ebb.actOn("funds", at.door, "add_fund", { fund: main }, admin);
  await ebb.act("issuer", "grant", { to: at.door, shares: 0n, usdc: toUnits(RESERVE) }, admin);
  await ebb.act("issuer", "set_holder", { who: book, allowed: true }, admin);
  for (const { code, token } of at.funds) {
    if (code !== MAIN_FUND) await ebb.act("funds", "set_holder", { fund: token, who: book, allowed: true }, admin);
    await ebb.act("book", "add_fund", { fund: token, door: code === MAIN_FUND ? at.door : funds }, admin);
  }
  for (const fund of [at.lab.staleFund, leakyFund]) await ebb.act("book", "add_fund", { fund, door: undefined }, admin);
  step(`${at.funds.length} funds are listed and have approved Ebb`);

  // For the safety page: a fund that keeps something back, with a buyer of its own.
  const now = Date.now() / 1000;
  await ebb.act("guard", "add_fund", { fund: leakyFund, signers: navKeys().map(navSigner), hours: LAB_HOURS }, admin);
  await publishNav(ebb, leakyFund, toUnits(1), BigInt(lastClose(now)), BigInt(Math.floor(now)), navKeys(), admin);
  await ebb.actOn("leaky", leakyFund, "give", { to: at.lab.seller, amount: toUnits(1_000) }, admin);
  await ebb.actOn("leaky", leakyFund, "short", { who: book }, admin);
  const { sequence } = await chain.server.getLatestLedger();
  const buyer = signer("firm_a");
  await ebb.act("book", "place_bid", {
    buyer: buyer.address, fund: leakyFund, max_usdc: toUnits(1_000), base_bps: 0, rate_bps: 0,
    expires_at: BigInt(Math.floor(Date.now() / 1000) + 29 * 86_400), allow: { amount: toUnits(41_000), until: sequence + 550_000 },
  }, buyer);
  writeFileSync(file, `${JSON.stringify(at, null, 2)}\n`);
  console.log("Wrote packages/sdk/src/deployment.json. The API puts the first buyers in line when it starts.");
}

if (import.meta.main) await openBook(JSON.parse(readFileSync(file, "utf8")));
