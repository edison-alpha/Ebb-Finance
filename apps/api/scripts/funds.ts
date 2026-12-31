// Makes the other demo funds, next to the main one. `deploy.ts` runs this before it opens the book.
// `list.ts` uses it to add new ones to the Ebb that is already on testnet.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Address, Asset, AuthRequiredFlag, AuthRevocableFlag, Keypair, Operation, scValToNative } from "@stellar/stellar-sdk";
import { demoLines, type Deployment, Ebb, keySigner, MAIN_FUND, type Signer, spec, toUnits } from "@ebb/sdk";
import { keyOf, navKeys, navSigner, type Role } from "../src/keys.ts";
import { lastClose, OFFICE_HOURS, publishNav } from "../src/nav.ts";
import { realPrice } from "../src/sources.ts";

const root = join(import.meta.dirname, "../../..");
const file = join(root, "packages/sdk/src/deployment.json");
const step = (text: string) => console.log(`- ${text}`);
/** Test dollars the stand-in holds to pay everyone who cashes in. */
const RESERVE = 1_000_000_000;

type Maker = Signer & { token: string };

/** The token of a new fund, run by `owner`. Its maker is an account for this one step, and then forgotten. */
export async function makeToken({ chain, at }: Ebb, code: string, owner: string): Promise<Maker> {
  const maker = keySigner(Keypair.random().secret(), at.network.passphrase);
  await chain.server.fundAddress(maker.address);
  await chain.send(Operation.setOptions({ setFlags: (AuthRequiredFlag | AuthRevocableFlag) as never }), maker);
  const asset = new Asset(code, maker.address);
  const token = asset.contractId(at.network.passphrase);
  await chain.send(Operation.createStellarAssetContract({ asset }), maker);
  await chain.send(chain.tokenCall(token, "set_admin", owner), maker);
  return { ...maker, token };
}

/** The first price may be any, so it is the real one at once. Anybody may deliver it. */
export async function firstPrice(ebb: Ebb, code: string, maker: Maker) {
  const close = BigInt(lastClose(Date.now() / 1000));
  await publishNav(ebb, maker.token, toUnits(await realPrice(code)), close, BigInt(Math.floor(Date.now() / 1000)), navKeys(), maker);
}

export async function listFunds(old: Omit<Deployment, "funds">) {
  const { passphrase } = old.network;
  const signer = (role: Role) => keySigner(keyOf(role).secret(), passphrase);
  const admin = signer("admin");
  const deployment: Deployment = { ...old, funds: [{ code: MAIN_FUND, name: demoLines[MAIN_FUND].name, token: old.tokens.main }] };
  const ebb = new Ebb(deployment);
  const { chain } = ebb;
  const { guard, issuer } = old.contracts;

  const wasm = readFileSync(join(root, "contracts/target/wasm/mock_funds.wasm"));
  const wasmHash = scValToNative((await chain.send(Operation.uploadContractWasm({ wasm }), admin)).value!);
  const constructorArgs = spec("funds").funcArgsToScVals("__constructor", { admin: admin.address, guard, usdc: old.tokens.usdc, first: issuer });
  const made = await chain.send(Operation.createCustomContract({ address: new Address(admin.address), wasmHash, constructorArgs }), admin);
  const funds = Address.fromScVal(made.value!).toString();
  deployment.contracts = { ...old.contracts, funds };
  step(`mock_funds is at ${funds}`);
  await ebb.act("issuer", "grant", { to: funds, shares: 0n, usdc: toUnits(RESERVE) }, admin);

  for (const code of Object.keys(demoLines)) {
    if (code === MAIN_FUND) continue;
    const maker = await makeToken(ebb, code, funds);
    await ebb.act("funds", "add_fund", { fund: maker.token }, admin);
    await ebb.act("guard", "add_fund", { fund: maker.token, signers: navKeys().map(navSigner), hours: OFFICE_HOURS }, admin);
    await firstPrice(ebb, code, maker);
    deployment.funds.push({ code, name: demoLines[code].name, token: maker.token });
    step(`${code} is at ${maker.token}`);
  }
  writeFileSync(file, JSON.stringify(deployment, null, 2) + "\n");
  return deployment;
}
