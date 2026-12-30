import { createHash } from "node:crypto";
import { Address, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import type { Ebb, Signer } from "@ebb/sdk";
import { type NavKey, signBoth } from "./keys.ts";

const HOUR = 3_600;
const WIB = 7 * HOUR;
const DAY = 24 * HOUR;

/** Every demo fund works Monday to Friday, 09:00 to 17:00 WIB. The web app's clock and the contract follow the same hours. */
export const OFFICE_HOURS = { open: 9 * HOUR, close: 17 * HOUR, offset: WIB, days: 0b11111, settle: BigInt(DAY) };

/** The last scheduled publication at or before `now`, in seconds. */
export function lastClose(now: number): number {
  for (let day = Math.floor((now + WIB) / DAY); ; day--) {
    const close = day * DAY + OFFICE_HOURS.close - WIB;
    // Day 0 of the epoch was a Thursday.
    if ((OFFICE_HOURS.days >> ((day + 3) % 7)) & 1 && close <= now) return close;
  }
}

/** The exact bytes `nav_guard` rebuilds before it checks a signature. */
export function navMessage(passphrase: string, guard: string, fund: string, seq: bigint, asOf: bigint, price: bigint): Uint8Array {
  const u64 = (n: bigint) => nativeToScVal(n, { type: "u64" });
  const network = createHash("sha256").update(passphrase).digest();
  const parts = [nativeToScVal(network, { type: "bytes" }), new Address(guard).toScVal(), new Address(fund).toScVal(), u64(seq), u64(asOf), nativeToScVal(price, { type: "i128" })];
  return xdr.ScVal.scvVec(parts).toXdr();
}

/** Signs one price with every key and delivers it. */
export async function publishNav(ebb: Ebb, fund: string, price: bigint, asOf: bigint, seq: bigint, keys: NavKey[], courier: Signer) {
  const { guard } = ebb.at.contracts;
  const message = navMessage(ebb.at.network.passphrase, guard, fund, seq, asOf, price);
  const sigs = keys.map((k) => ({ signer: k.ed.rawPublicKey(), price, pq_key: k.pqPublic, ...signBoth(k, message) }));
  return ebb.act("guard", "submit_nav", { fund, report: { seq, as_of: asOf }, sigs }, courier);
}
