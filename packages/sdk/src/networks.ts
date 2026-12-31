import { keccak_256 } from "@noble/hashes/sha3.js";
import type { Sent, Signer } from "./chain.ts";
import type { Ebb, LiveQuote, RawQuote } from "./ebb.ts";
import { EbbError } from "./errors.ts";
import { fromUnits, toUnits } from "./units.ts";

/** Paying out on other networks. Circle burns USDC on Stellar, mints it there, and pays the gas. */

const CIRCLE = "https://iris-api-sandbox.circle.com/v2";
const STELLAR = 27;
const FINALIZED = 2_000;

/** Where a sale can be paid out: Circle's number for the network, and a site that shows its transactions.
 *  All of them use the same kind of address. The desk refuses every other network. */
export const networks = {
  base: { name: "Base", domain: 6, explorer: "https://sepolia.basescan.org" },
  ethereum: { name: "Ethereum", domain: 0, explorer: "https://sepolia.etherscan.io" },
  arbitrum: { name: "Arbitrum", domain: 3, explorer: "https://sepolia.arbiscan.io" },
  optimism: { name: "Optimism", domain: 2, explorer: "https://sepolia-optimism.etherscan.io" },
  polygon: { name: "Polygon", domain: 7, explorer: "https://amoy.polygonscan.com" },
  avalanche: { name: "Avalanche", domain: 1, explorer: "https://testnet.snowtrace.io" },
} as const;
export type NetworkId = keyof typeof networks;

export const arrivalUrl = (network: NetworkId, hash: string) => `${networks[network].explorer}/tx/${hash}`;

/** The address as 20 bytes, or null. Mixed capitals in an address are a checksum, so a typo shows. */
export function evmAddress(text: string): Uint8Array | null {
  const hex = text.trim().match(/^0x([0-9a-f]{40})$/i)?.[1];
  if (!hex || /^0+$/.test(hex)) return null;
  const low = hex.toLowerCase();
  if (hex !== low && hex !== hex.toUpperCase()) {
    const hash = keccak_256(new TextEncoder().encode(low));
    const nibble = (i: number) => (i % 2 ? hash[i >> 1] & 15 : hash[i >> 1] >> 4);
    if ([...low].some((c, i) => hex[i] !== (nibble(i) > 7 ? c.toUpperCase() : c))) return null;
  }
  return Uint8Array.from({ length: 20 }, (_, i) => Number.parseInt(low.slice(i * 2, i * 2 + 2), 16));
}

/** Null when Circle does not know the thing asked for yet. */
async function circle<T>(path: string): Promise<T | null> {
  const got = await fetch(CIRCLE + path, { signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (got?.status === 404) return null;
  if (!got?.ok) throw new EbbError("Circle does not answer right now. Try again in a moment.", `circle ${got?.status}`);
  return got.json();
}

/** What Circle takes for the delivery right now, in USDC. */
export async function deliveryFee(network: NetworkId): Promise<number> {
  const all = await circle<{ finalityThreshold: number; forwardFee?: { med?: number; medium?: number } }[]>(`/burn/USDC/fees/${STELLAR}/${networks[network].domain}?forward=true`);
  const fee = all?.find((f) => f.finalityThreshold === FINALIZED)?.forwardFee;
  const micro = fee?.med ?? fee?.medium;
  if (!micro) throw new EbbError("Circle gave no price for the delivery. Try again in a moment.", "no forward fee");
  return micro / 1e6;
}

function deskOf({ at }: Ebb) {
  if (!at.payout) throw new EbbError("Payouts on other networks are not set up here.", "no desk");
  return at.payout;
}

/** The most one payment may take, so that one visitor cannot empty the reserve for the others.
 *  It exists because testnet needs a reserve, and it is kept here: the contract itself only checks what the reserve holds. */
export const MAX_PAYOUT = 10_000;

/** What the desk still holds of Circle's USDC. */
export async function payoutReserve(ebb: Ebb): Promise<number> {
  const { desk, usdc } = deskOf(ebb);
  return fromUnits(await ebb.chain.balance(usdc, desk));
}

/** The most one payment can be right now. */
export const payoutLimit = async (ebb: Ebb) => Math.min(MAX_PAYOUT, await payoutReserve(ebb));

function checkSize(usdc: number) {
  if (usdc > MAX_PAYOUT) throw new EbbError(`One payment to another network can be at most ${MAX_PAYOUT.toLocaleString("en-US")} USDC on testnet.`, "too large");
}

/** Gas prices move, so the signer allows a fifth more than Circle's price. Circle may keep all of it. */
export const feeCap = (fee: number) => Math.ceil(fee * 1.2 * 1e6) / 1e6;

/** Where the money should go. `fee` is what Circle asked for when the owner agreed to it. */
export type Destination = { network: NetworkId; to: string; fee: number };

function payoutOf({ network, to, fee }: Destination) {
  const address = evmAddress(to);
  if (!address) throw new EbbError(`That is not an address on ${networks[network].name}. Check it for typos.`, "bad address");
  return { domain: networks[network].domain, to: address, max_fee: toUnits(feeCap(fee)) };
}

/** Sends USDC from the wallet to another network. The value is what left it. */
export async function sendAway(ebb: Ebb, signer: Signer, amount: number, going: Destination): Promise<Sent<number>> {
  checkSize(amount);
  const args = { from: signer.address, amount: toUnits(amount), payout: payoutOf(going) };
  const sent = await ebb.actOn<bigint>("desk", deskOf(ebb).desk, "send", args, signer);
  return { ...sent, value: fromUnits(sent.value) };
}

/** Sells into a quote and sends everything it pays to another network. One signature, one transaction:
 *  if either half is refused, neither happens. */
export async function sellAndSend(ebb: Ebb, signer: Signer, quote: Pick<LiveQuote, "shares" | "expiresAt">, minUsdc: number, going: Destination): Promise<Sent<{ sale: LiveQuote; sent: number }>> {
  checkSize(minUsdc);
  const args = { ...ebb.saleTerms(signer, quote, minUsdc), payout: payoutOf(going) };
  const done = await ebb.actOn<{ sale: [string, unknown][]; sent: bigint }>("desk", deskOf(ebb).desk, "sell_and_send", args, signer);
  // The desk passes the book's answer on without knowing its type, so it arrives as names and values.
  const sale = Object.fromEntries(done.value.sale) as RawQuote;
  return { ...done, value: { sale: ebb.quoteOf(sale), sent: fromUnits(done.value.sent) } };
}

/** Where a payout is by now. `arrived` is its transaction on the other network. */
export type Delivery = { signed: boolean; arrived: string | null; failed: boolean };
type Message = { status: string; forwardState?: string | null; forwardTxHash?: string | null; destinationMintTxHash?: string | null };

export async function delivery(hash: string): Promise<Delivery> {
  const m = (await circle<{ messages: Message[] }>(`/messages/${STELLAR}?transactionHash=${hash}`))?.messages[0];
  const done = /^(complete|confirmed)$/i.test(m?.forwardState ?? "");
  return { signed: m?.status === "complete", arrived: (done && (m?.forwardTxHash ?? m?.destinationMintTxHash)) || null, failed: /fail/i.test(m?.forwardState ?? "") };
}
