// Sets up payouts on other networks: deploys the desk once (or a new one with --new), then fills it with Circle's testnet USDC.
// Run it again when the desk runs low. New test accounts get free XLM and swap it for USDC on Stellar's own exchange.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import deployment from "@ebb/sdk/deployment.json" with { type: "json" };
import { type Deployment, Ebb, fromUnits, keySigner, networks, spec } from "@ebb/sdk";
import { Address, Asset, Horizon, Keypair, Operation, scValToNative, TransactionBuilder } from "@stellar/stellar-sdk";
import { secretOf } from "../src/keys.ts";

/** Ten times what a demo account starts with. */
const FULL = 500_000;
/** What one new account's XLM buys, a little under it. */
const PER_ACCOUNT = 13_000;
/** Circle's own contract and issuer on Stellar testnet: https://developers.circle.com/cctp/references/stellar-contracts */
const MESSENGER = "CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP";
const USDC = new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5");

const at = structuredClone(deployment) as Deployment;
const ebb = new Ebb(at);
const { chain } = ebb;
const { passphrase } = at.network;
const admin = keySigner(secretOf("admin"), passphrase);
const usdc = USDC.contractId(passphrase);

if (!at.payout || process.argv.includes("--new")) {
  const wasm = readFileSync(join(import.meta.dirname, "../../../contracts/target/wasm/payout_desk.wasm"));
  const wasmHash = scValToNative((await chain.send(Operation.uploadContractWasm({ wasm }), admin)).value!);
  const domains = Object.values(networks).map((n) => n.domain);
  const config = { book: at.contracts.book, test_usdc: at.tokens.usdc, circle_usdc: usdc, messenger: MESSENGER, domains };
  const constructorArgs = spec("desk").funcArgsToScVals("__constructor", { config });
  const made = await chain.send(Operation.createCustomContract({ address: new Address(admin.address), wasmHash, constructorArgs }), admin);
  at.payout = { desk: Address.fromScVal(made.value!).toString(), usdc };
  writeFileSync(join(import.meta.dirname, "../../../packages/sdk/src/deployment.json"), `${JSON.stringify(at, null, 2)}\n`);
  console.log(`- payout_desk is at ${at.payout.desk}`);
}

const { desk } = at.payout!;
const horizon = new Horizon.Server("https://horizon-testnet.stellar.org");
async function bring() {
  const key = Keypair.random();
  await chain.server.fundAddress(key.publicKey());
  const swap = new TransactionBuilder(await horizon.loadAccount(key.publicKey()), { fee: "10000", networkPassphrase: passphrase })
    .addOperation(Operation.changeTrust({ asset: USDC }))
    .addOperation(Operation.pathPaymentStrictSend({ sendAsset: Asset.native(), sendAmount: "9900", destination: key.publicKey(), destAsset: USDC, destMin: "100" }))
    .setTimeout(60)
    .build();
  swap.sign(key);
  await horizon.submitTransaction(swap);
  const got = await chain.balance(usdc, key.publicKey());
  await chain.send(chain.tokenCall(usdc, "transfer", key.publicKey(), desk, got), keySigner(key.secret(), passphrase));
}
const holds = async () => fromUnits(await chain.balance(usdc, desk));
const has = await holds();
console.log(`- the desk holds ${has} USDC from Circle`);
const missing = Math.max(0, Math.ceil((FULL - has) / PER_ACCOUNT));
const failed: PromiseRejectedResult[] = [];
// Six at a time, to go easy on the faucet.
for (let left = missing; left > 0; left -= 6) {
  const done = await Promise.allSettled(Array.from({ length: Math.min(6, left) }, bring));
  failed.push(...done.filter((r) => r.status === "rejected"));
}
if (failed.length) console.log(`- ${failed.length} of ${missing} refills failed, run this again: ${failed[0].reason}`);
if (missing) console.log(`- now it holds ${await holds()}`);
