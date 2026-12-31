import { type Ebb, keySigner, payoutReserve } from "@ebb/sdk";
import { Asset, Horizon, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";

/** The reserve of Circle's testnet USDC behind `payout_desk`. Only testnet has one: there the pairs trade our own test dollar. */

/** Circle's own issuer on Stellar testnet: https://developers.circle.com/cctp/references/stellar-contracts */
export const USDC = new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5");
export const FULL = 500_000;
/** Under this the API reports a problem. */
export const LOW = 100_000;
/** What one new account's XLM buys, a little under it. */
const PER_ACCOUNT = 13_000;
/** At a time, to go easy on the faucet. */
const TOGETHER = 6;

/** How many new accounts it takes to fill the reserve up again. */
export const accountsFor = (holds: number) => Math.max(0, Math.ceil((FULL - holds) / PER_ACCOUNT));

const horizon = new Horizon.Server("https://horizon-testnet.stellar.org");

/** A new test account gets free XLM, swaps it for USDC on Stellar's own exchange, and gives that to the desk. */
async function bring({ at, chain }: Ebb) {
  const { desk, usdc } = at.payout!;
  const { passphrase } = at.network;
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

/** Fills the reserve, with at most so many new accounts. */
export async function refill(ebb: Ebb, most = Number.POSITIVE_INFINITY) {
  const asked = Math.min(most, accountsFor(await payoutReserve(ebb)));
  const failed: string[] = [];
  for (let left = asked; left > 0; left -= TOGETHER) {
    const done = await Promise.allSettled(Array.from({ length: Math.min(TOGETHER, left) }, () => bring(ebb)));
    failed.push(...done.filter((r) => r.status === "rejected").map((r) => String(r.reason)));
  }
  return { asked, failed };
}
