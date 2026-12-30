// Puts a fresh Ebb on testnet and writes its addresses into the SDK.
// Accounts are created once and kept in apps/api/.env, which stays out of git.
import { randomBytes } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Address, Asset, AuthRequiredFlag, AuthRevocableFlag, Keypair, Operation, scValToNative, type xdr } from "@stellar/stellar-sdk";
import { Chain, type ContractName, demoLines, type Deployment, Ebb, keySigner, MAIN_FUND, type Signer, spec, toUnits } from "@ebb/sdk";
import { envName, keyOf, navKeys, navSigner, pqEnvName, type Role, roles, sources } from "../src/keys.ts";
import { lastClose, OFFICE_HOURS, publishNav } from "../src/nav.ts";
import { listFunds } from "./funds.ts";

const root = join(import.meta.dirname, "../../..");
const network = {
  name: "testnet",
  rpcUrl: "https://soroban-testnet.stellar.org",
  passphrase: "Test SDF Network ; September 2015",
  explorer: "https://stellar.expert/explorer/testnet",
};
const chain = new Chain(network);
const step = (text: string) => console.log(`- ${text}`);

for (const role of roles) {
  if (process.env[envName(role)]) continue;
  const secret = Keypair.random().secret();
  appendFileSync(join(import.meta.dirname, "../.env"), `${envName(role)}=${secret}\n`);
  process.env[envName(role)] = secret;
}
for (const source of sources) {
  if (process.env[pqEnvName(source)]) continue;
  const seed = randomBytes(32).toString("hex");
  appendFileSync(join(import.meta.dirname, "../.env"), `${pqEnvName(source)}=${seed}\n`);
  process.env[pqEnvName(source)] = seed;
}
const signer = (role: Role): Signer => keySigner(keyOf(role).secret(), network.passphrase);
const address = (role: Role) => keyOf(role).publicKey();
const admin = signer("admin");

// Fresh for every deployment and then forgotten: the stand-in issuer contract takes over both tokens.
const [mainIssuer, usdcIssuer] = [Keypair.random(), Keypair.random()].map((k) => keySigner(k.secret(), network.passphrase));

const accounts = roles.filter((r) => !r.startsWith("nav_"));
const needFunds = async (who: string) => {
  if (!(await chain.exists(who))) await chain.server.fundAddress(who);
};
await Promise.all([...accounts.map(address), mainIssuer.address, usdcIssuer.address].map(needFunds));
step(`${accounts.length + 2} accounts have test XLM`);

const { sequence: since } = await chain.server.getLatestLedger();

/** The token contract of a new asset. */
async function token(code: string, issuer: Signer) {
  const asset = new Asset(code, issuer.address);
  const id = asset.contractId(network.passphrase);
  await chain.send(Operation.createStellarAssetContract({ asset }), admin);
  return id;
}

async function deploy(name: ContractName, file: string, args: object | null) {
  const wasm = readFileSync(join(root, `contracts/target/wasm/${file}.wasm`));
  const hash = scValToNative((await chain.send(Operation.uploadContractWasm({ wasm }), admin)).value!);
  const constructorArgs: xdr.ScVal[] = args ? spec(name).funcArgsToScVals("__constructor", args) : [];
  const made = await chain.send(Operation.createCustomContract({ address: new Address(admin.address), wasmHash: hash, constructorArgs }), admin);
  const id = Address.fromScVal(made.value!).toString();
  step(`${file} is at ${id}`);
  return id;
}

await chain.send(Operation.setOptions({ setFlags: (AuthRequiredFlag | AuthRevocableFlag) as never }), mainIssuer);
const [main, usdc, old] = [await token(MAIN_FUND, mainIssuer), await token("USDC", usdcIssuer), await token("OLD", usdcIssuer)];
step(`tokens: ${MAIN_FUND} ${main}, test USDC ${usdc}`);

const guard = await deploy("guard", "nav_guard", { admin: admin.address });
const book = await deploy("book", "ebb_book", { admin: admin.address, guard, usdc, treasury: address("treasury"), min_order: toUnits(10) });
const issuer = await deploy("issuer", "mock_issuer", { admin: admin.address, guard, fund: main, usdc });
const leaky = await deploy("leaky", "leaky_fund", null);

// Without `base`: the desk takes this deployment's own test USDC, so `npm run base` makes a new one.
const deployment: Deployment = {
  network,
  since,
  contracts: { book, guard, issuer, funds: "" },
  tokens: { main, usdc },
  funds: [{ code: MAIN_FUND, name: demoLines[MAIN_FUND].name, token: main }],
  people: {
    [address("investor")]: "Waiting investors",
    [address("firm_a")]: "Trading firm A",
    [address("firm_b")]: "Trading firm B",
    [address("buyer")]: "A new investor",
    [address("seller")]: "A seller leaving early",
  },
  lab: { seller: address("lab"), stranger: address("stranger"), staleFund: old, leakyFund: leaky },
};
const ebb = new Ebb(deployment);

await chain.send(chain.tokenCall(main, "set_admin", issuer), mainIssuer);
await chain.send(chain.tokenCall(usdc, "set_admin", issuer), usdcIssuer);
await chain.send(chain.tokenCall(usdc, "trust", address("treasury")), signer("treasury"));
await ebb.act("issuer", "set_holder", { who: book, allowed: true }, admin);
step("the stand-in issuer runs both tokens and has approved Ebb");

const signers = navKeys();
for (const fund of [main, old, leaky]) {
  await ebb.act("guard", "add_fund", { fund, signers: signers.map(navSigner), hours: OFFICE_HOURS }, admin);
  await ebb.act("book", "add_fund", { fund }, admin);
}
const close = BigInt(lastClose(Date.now() / 1000));
const par = toUnits(1);
await publishNav(ebb, main, par, close, 1n, signers, admin);
await publishNav(ebb, leaky, par, close, 1n, signers, admin);
// A price from ten days ago, so the lab can show that Ebb refuses it.
await publishNav(ebb, old, par, close - 864_000n, 1n, signers, admin);
step(`price signed by 3 test accounts, as of ${new Date(Number(close) * 1000).toISOString()}`);

const lab = signer("lab");
await ebb.act("issuer", "open_account", { user: lab.address }, lab);
await ebb.act("issuer", "grant", { to: lab.address, shares: toUnits(10_000_000), usdc: 0n }, admin);
await chain.send(chain.tokenCall(old, "trust", lab.address), lab);
await chain.send(chain.tokenCall(old, "mint", lab.address, toUnits(1_000)), usdcIssuer);
await ebb.actOn("leaky", leaky, "give", { to: lab.address, amount: toUnits(1_000) }, admin);
await ebb.actOn("leaky", leaky, "short", { who: book }, admin);

// The leaky fund needs a buyer of its own.
await ebb.act("issuer", "open_account", { user: address("firm_a") }, signer("firm_a"));
const { sequence } = await chain.server.getLatestLedger();
await ebb.act("book", "place_bid", {
  buyer: address("firm_a"), fund: leaky, max_usdc: toUnits(1_000), base_bps: 0, rate_bps: 0,
  expires_at: BigInt(Math.floor(Date.now() / 1000) + 29 * 86_400), allow: { amount: toUnits(41_000), until: sequence + 550_000 },
}, signer("firm_a"));
await listFunds(deployment);
