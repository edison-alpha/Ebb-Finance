// Sets up payouts on other networks: deploys the desk once (or a new one with --new), then fills it with Circle's testnet USDC.
// Run it again when the desk runs low. New test accounts get free XLM and swap it for USDC on Stellar's own exchange.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import deployment from "@ebb/sdk/deployment.json" with { type: "json" };
import { type Deployment, Ebb, keySigner, networks, payoutReserve, spec } from "@ebb/sdk";
import { Address, Operation, scValToNative } from "@stellar/stellar-sdk";
import { secretOf } from "../src/keys.ts";
import { refill, USDC } from "../src/reserve.ts";

/** Circle's own contract and issuer on Stellar testnet: https://developers.circle.com/cctp/references/stellar-contracts */
const MESSENGER = "CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP";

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

console.log(`- the desk holds ${await payoutReserve(ebb)} USDC from Circle`);
const { asked, failed } = await refill(ebb);
if (failed.length) console.log(`- ${failed.length} of ${asked} refills failed, run this again: ${failed[0]}`);
if (asked) console.log(`- now it holds ${await payoutReserve(ebb)}`);
