// Copies real fund tokens from Stellar's main network, so the tests can run Ebb against them.
// It only reads: the token contracts, their issuers' rules, and one real holder of each fund.
// Run from anywhere: node contracts/mainnet.mjs
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { Asset, Contract, Keypair, Networks, rpc, xdr } from "@stellar/stellar-sdk";

const ETHERFUSE = "GCRYUGD5NVARGXT56XEZI5CIFCQETYHAPQQTHO2O3IQZTHDH4LATMYWC";
/** Anyone can copy a name. These issuers are the ones the companies' own websites point to. */
const USDC = new Asset("USDC", "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN");
const funds = [
  new Asset("BENJI", "GBHNGLLIE3KWGKCHIKMHJ5HVZHYIK7WTBE4QF5PLAKL4CJGSEU7HZIW5"),
  new Asset("USDY", "GAJMPX5NBOG6TQFPQGRABJEEB2YE7RFRLUKJDZAZGAD5GFX4J7TADAZ6"),
  ...["USTRY", "CETES", "TESOURO", "KTB", "GILTS", "EUROB"].map((code) => new Asset(code, ETHERFUSE)),
];
const server = new rpc.Server("https://mainnet.sorobanrpc.com");
const { LedgerKey, LedgerKeyAccount, LedgerKeyTrustLine } = xdr;

const contractOf = (asset) => asset.contractId(Networks.PUBLIC);
const accountId = (who) => Keypair.fromPublicKey(who).xdrAccountId();
const accountKey = (who) => LedgerKey.account(new LedgerKeyAccount({ accountId: accountId(who) }));
const trustKey = (who, asset) => LedgerKey.trustline(new LedgerKeyTrustLine({ accountId: accountId(who), asset: asset.toTrustLineXDRObject() }));

/** The largest approved holder among 200 that can also be paid in USDC, or else the largest one. */
async function holderOf(asset) {
  const res = await fetch(`https://horizon.stellar.org/accounts?asset=${asset.code}:${asset.issuer}&limit=200`);
  if (!res.ok) throw new Error(`Horizon says ${res.status} for ${asset.code}`);
  const { _embedded } = await res.json();
  const line = (account, a) => account.balances.find((b) => b.asset_code === a.code && b.asset_issuer === a.issuer);
  const good = _embedded.records
    .filter((a) => line(a, asset)?.is_authorized && Number(line(a, asset).balance) - Number(line(a, asset).selling_liabilities) >= 50)
    .sort((a, b) => Number(!!line(b, USDC)) - Number(!!line(a, USDC)) || Number(line(b, asset).balance) - Number(line(a, asset).balance));
  if (!good.length) throw new Error(`Nobody holds 50 ${asset.code}`);
  return good[0].account_id;
}

const holders = await Promise.all(funds.map(holderOf));
const keys = new Map();
const want = (key) => keys.set(key.toXDR("base64"), key);
for (const asset of [USDC, ...funds]) {
  want(new Contract(contractOf(asset)).getFootprint());
  want(accountKey(asset.issuer));
}
funds.forEach((asset, i) => [accountKey(holders[i]), trustKey(holders[i], asset), trustKey(holders[i], USDC)].forEach(want));

const { entries, latestLedger } = await server.getLedgerEntries(...keys.values());
const { latestLedgerCloseTime } = await server.getHealth();
const lines = [
  `ledger ${latestLedger} ${latestLedgerCloseTime}`,
  `usdc ${contractOf(USDC)}`,
  ...funds.map((asset, i) => `fund ${asset.code} ${contractOf(asset)} ${holders[i]}`),
  ...entries.map((e) => `entry ${e.liveUntilLedgerSeq ?? "-"} ${e.lastModifiedLedgerSeq} ${e.key.toXDR("base64")} ${e.val.toXDR("base64")}`),
];
writeFileSync(join(import.meta.dirname, "tests/mainnet.txt"), `${lines.join("\n")}\n`);
console.log(`${entries.length} of ${keys.size} entries at ledger ${latestLedger}`);
