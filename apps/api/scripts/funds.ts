// Lists the other demo funds on the Ebb that is already on testnet, next to LXF.
// Nothing that is there changes: same contracts, same addresses, same history.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Address, Asset, AuthRequiredFlag, AuthRevocableFlag, Keypair, Operation, scValToNative } from "@stellar/stellar-sdk";
import { demoLines, type Deployment, Ebb, keySigner, spec, toUnits } from "@ebb/sdk";
import { keyOf, type Role } from "../src/keys.ts";
import { lastClose, OFFICE_HOURS, publishNav } from "../src/nav.ts";

const root = join(import.meta.dirname, "../../..");
const file = join(root, "packages/sdk/src/deployment.json");
const step = (text: string) => console.log(`- ${text}`);
/** Test dollars the stand-in holds to pay everyone who cashes in. */
const RESERVE = 1_000_000_000;

export async function listFunds(old: Omit<Deployment, "funds">) {
  const { passphrase } = old.network;
  const signer = (role: Role) => keySigner(keyOf(role).secret(), passphrase);
  const admin = signer("admin");
  const deployment: Deployment = { ...old, funds: [{ code: "LXF", name: demoLines.LXF.name, token: old.tokens.lxf }] };
  const lxf = new Ebb(deployment);
  const { chain } = lxf;
  const { book, guard, issuer } = old.contracts;

  const wasm = readFileSync(join(root, "contracts/target/wasm/mock_funds.wasm"));
  const wasmHash = scValToNative((await chain.send(Operation.uploadContractWasm({ wasm }), admin)).value!);
  const constructorArgs = spec("funds").funcArgsToScVals("__constructor", { admin: admin.address, guard, usdc: old.tokens.usdc, first: issuer });
  const made = await chain.send(Operation.createCustomContract({ address: new Address(admin.address), wasmHash, constructorArgs }), admin);
  const funds = Address.fromScVal(made.value!).toString();
  deployment.contracts = { ...old.contracts, funds };
  step(`mock_funds is at ${funds}`);
  await lxf.act("issuer", "grant", { to: funds, shares: 0n, usdc: toUnits(RESERVE) }, admin);

  const signers = (["nav_1", "nav_2", "nav_3"] as const).map(keyOf);
  const close = lastClose(Date.now() / 1000);
  for (const [code, { name }] of Object.entries(demoLines)) {
    if (code === "LXF") continue;
    // Made for this one step and then forgotten: the stand-in takes over the token.
    const maker = keySigner(Keypair.random().secret(), passphrase);
    await chain.server.fundAddress(maker.address);
    await chain.send(Operation.setOptions({ setFlags: (AuthRequiredFlag | AuthRevocableFlag) as never }), maker);
    const asset = new Asset(code, maker.address);
    const token = asset.contractId(passphrase);
    await chain.send(Operation.createStellarAssetContract({ asset }), maker);
    await chain.send(chain.tokenCall(token, "set_admin", funds), maker);
    await lxf.act("funds", "add_fund", { fund: token }, admin);
    await lxf.act("funds", "set_holder", { fund: token, who: book, allowed: true }, admin);
    await lxf.act("guard", "add_fund", { fund: token, signers: signers.map((k) => k.rawPublicKey()), hours: OFFICE_HOURS }, admin);
    await lxf.act("book", "add_fund", { fund: token }, admin);
    await publishNav(lxf, token, toUnits(1), BigInt(close), BigInt(Math.floor(Date.now() / 1000)), signers, admin);
    deployment.funds.push({ code, name, token });
    step(`${code} is at ${token}`);
  }
  writeFileSync(file, JSON.stringify(deployment, null, 2) + "\n");
  console.log("Wrote packages/sdk/src/deployment.json. The API puts the first buyers in line when it starts.");
  return deployment;
}

if (import.meta.main) {
  const now = JSON.parse(readFileSync(file, "utf8"));
  if (now.contracts.funds) throw new Error("The other funds are already listed.");
  await listFunds(now);
}
