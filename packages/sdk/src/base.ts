import { keccak_256 } from "@noble/hashes/sha3.js";
import type { Signer } from "./chain.ts";
import type { Ebb } from "./ebb.ts";
import { EbbError } from "./errors.ts";
import { fromUnits, toUnits } from "./units.ts";

/** Paying out on Base. Circle burns USDC on Stellar, mints it on Base, and pays the gas there. */

const CIRCLE = "https://iris-api-sandbox.circle.com/v2";
const STELLAR = 27;
const BASE = 6;
const FINALIZED = 2_000;

export const baseTxUrl = (hash: string) => `https://sepolia.basescan.org/tx/${hash}`;

/** The address as 20 bytes, or null. Mixed capitals in an address are a checksum, so a typo shows. */
export function baseAddress(text: string): Uint8Array | null {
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
export async function baseFee(): Promise<number> {
  const all = await circle<{ finalityThreshold: number; forwardFee?: { med?: number; medium?: number } }[]>(`/burn/USDC/fees/${STELLAR}/${BASE}?forward=true`);
  const fee = all?.find((f) => f.finalityThreshold === FINALIZED)?.forwardFee;
  const micro = fee?.med ?? fee?.medium;
  if (!micro) throw new EbbError("Circle gave no price for the delivery. Try again in a moment.", "no forward fee");
  return micro / 1e6;
}

function deskOf({ at }: Ebb) {
  if (!at.base) throw new EbbError("Payouts on Base are not set up here.", "no desk");
  return at.base;
}

/** What the desk has left to pay out. There is no limit besides that. */
export async function baseLimit(ebb: Ebb): Promise<number> {
  const { desk, usdc } = deskOf(ebb);
  return fromUnits(await ebb.chain.balance(usdc, desk));
}

/** Gas on Base moves, so the signer allows a fifth more than Circle's price. Circle may keep all of it. */
export const feeCap = (fee: number) => Math.ceil(fee * 1.2 * 1e6) / 1e6;

export async function sendToBase(ebb: Ebb, signer: Signer, amount: number, to: string, fee: number) {
  const address = baseAddress(to);
  if (!address) throw new EbbError("That is not an address on Base. Check it for typos.", "bad address");
  const args = { from: signer.address, amount: toUnits(amount), to: address, max_fee: toUnits(feeCap(fee)) };
  const sent = await ebb.actOn<bigint>("desk", deskOf(ebb).desk, "send", args, signer);
  return { ...sent, value: fromUnits(sent.value) };
}

/** Where a payout is by now. `arrived` is its transaction on Base. */
export type Delivery = { signed: boolean; arrived: string | null; failed: boolean };
type Message = { status: string; forwardState?: string | null; forwardTxHash?: string | null; destinationMintTxHash?: string | null };

export async function delivery(hash: string): Promise<Delivery> {
  const m = (await circle<{ messages: Message[] }>(`/messages/${STELLAR}?transactionHash=${hash}`))?.messages[0];
  const done = /^(complete|confirmed)$/i.test(m?.forwardState ?? "");
  return { signed: m?.status === "complete", arrived: (done && (m?.forwardTxHash ?? m?.destinationMintTxHash)) || null, failed: /fail/i.test(m?.forwardState ?? "") };
}
