import { Account, Address, Asset, Contract, Keypair, rpc, scValToNative, TransactionBuilder, xdr } from "@stellar/stellar-sdk";

/** Where the full price of each fund comes from: whoever runs the fund, wherever they publish it.
 *  A second source has to agree before a price is signed. */

const ETHERFUSE = "https://api.etherfuse.com/lookup/bonds/cost";
const ETHERFUSE_ISSUER = "GCRYUGD5NVARGXT56XEZI5CIFCQETYHAPQQTHO2O3IQZTHDH4LATMYWC";
const ETHEREUM = "https://ethereum-rpc.publicnode.com";
/** Ondo's own price contract for USDY, on Ethereum. */
const ONDO = { contract: "0xA0219AA5B31e65Bc920B5b6DFb8EdF0988121De0", getPrice: "0x98d5fdca" };
/** Chainlink's feed of the official price of USTBL, on Ethereum. */
const CHAINLINK = { contract: "0x477e363c51Ab0C4D13B22CD6B57D56d4a3Cb7Abe", latestRoundData: "0xfeaf968c", decimals: 6 };
/** Funds publish on working days only, so a price may be as old as a long holiday weekend. */
const OLDEST = 6 * 86_400;
/** Reflector's feed of what trades on Stellar's main network. */
const REFLECTOR = { rpc: "https://mainnet.sorobanrpc.com", contract: "CALI2BYU2JE6WVRUFYTS6MSBNEHGJ35P4AVCZYF3B6QOE3QKOB2PLE6M", decimals: 14, passphrase: "Public Global Stellar Network ; September 2015" };
const LLAMA = "https://coins.llama.fi/prices/current/coingecko:";
/** How far apart two sources may be. The contract asks the same of its signers. */
const APART = 0.01;
const KEEP = 600_000;

async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const answer = await fetch(url, { ...init, signal: AbortSignal.timeout(10_000) });
  if (!answer.ok) throw new Error(`${new URL(url).host} answered ${answer.status}`);
  return answer.json() as Promise<T>;
}

async function etherfuse(code: string) {
  const all = await json<Record<string, { bond_symbol: string; bond_cost_in_usd: string }>>(ETHERFUSE);
  return Number(Object.values(all).find((b) => b.bond_symbol === code)?.bond_cost_in_usd);
}

/** The numbers a contract on Ethereum answers with. */
async function ethereum(to: string, data: string): Promise<bigint[]> {
  const call = { jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to, data }, "latest"] };
  const { result } = await json<{ result?: string }>(ETHEREUM, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(call) });
  return (result?.slice(2).match(/.{64}/g) ?? []).map((word) => BigInt(`0x${word}`));
}

const ondo = async () => Number((await ethereum(ONDO.contract, ONDO.getPrice))[0]) / 1e18;

async function chainlink() {
  const [, answer, , updatedAt] = await ethereum(CHAINLINK.contract, CHAINLINK.latestRoundData);
  if (!(Date.now() / 1000 - Number(updatedAt) < OLDEST)) throw new Error("Chainlink's price is too old");
  return Number(answer) / 10 ** CHAINLINK.decimals;
}

async function llama(coin: string) {
  const { coins } = await json<{ coins: Record<string, { price: number }> }>(LLAMA + coin);
  return coins[`coingecko:${coin}`]?.price;
}

async function reflector(code: string) {
  const token = new Asset(code, ETHERFUSE_ISSUER).contractId(REFLECTOR.passphrase);
  const asset = xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Stellar"), new Address(token).toScVal()]);
  const tx = new TransactionBuilder(new Account(Keypair.random().publicKey(), "0"), { fee: "100", networkPassphrase: REFLECTOR.passphrase })
    .addOperation(new Contract(REFLECTOR.contract).call("lastprice", asset))
    .setTimeout(30)
    .build();
  const got = await new rpc.Server(REFLECTOR.rpc).simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(got)) throw new Error("Reflector did not answer");
  return Number(scValToNative(got.result!.retval)?.price) / 10 ** REFLECTOR.decimals;
}

type Read = () => Promise<number>;
const sources: Record<string, { first: Read; second?: Read }> = {
  // The fund keeps a share at one dollar and pays its interest in new shares.
  BENJI: { first: async () => 1 },
  USTBL: { first: chainlink, second: () => llama("spiko-us-t-bills-money-market-fund") },
  USDY: { first: ondo, second: () => llama("ondo-us-dollar-yield") },
  USTRY: { first: () => etherfuse("USTRY"), second: () => reflector("USTRY") },
  CETES: { first: () => etherfuse("CETES"), second: () => reflector("CETES") },
  TESOURO: { first: () => etherfuse("TESOURO"), second: () => reflector("TESOURO") },
};

/** The first source's price, once the second does not contradict it. While one of them is silent, the other counts alone. */
export async function agreed(first: Read, second?: Read): Promise<number> {
  const [price, check] = await Promise.all([first, second].map(async (read) => {
    try {
      const n = await read?.();
      if (n === undefined || (n > 0 && Number.isFinite(n))) return n;
      throw new Error(`not a price: ${n}`);
    } catch (e) {
      console.warn(new Date().toISOString(), "price source", String(e));
    }
  }));
  if (price && check && Math.abs(check / price - 1) > APART) throw new Error(`the sources disagree: ${price} and ${check}`);
  const real = price ?? check;
  if (!real) throw new Error("no source gave a price");
  return real;
}

const kept = new Map<string, { price: number; at: number }>();
/** What one share of the real fund is worth, in dollars. */
export async function realPrice(code: string): Promise<number> {
  const old = kept.get(code);
  if (old && Date.now() - old.at < KEEP) return old.price;
  const { first, second } = sources[code];
  const price = await agreed(first, second);
  kept.set(code, { price, at: Date.now() });
  return price;
}
