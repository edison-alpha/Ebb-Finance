import { createHash } from "node:crypto";
import { Address, nativeToScVal, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
import type { Ebb, Signer } from "@ebb/sdk";
import { type NavKey, signBoth } from "./keys.ts";

const HOUR = 3_600;
const WIB = 7 * HOUR;
const DAY = 24 * HOUR;

/** Every demo fund works Monday to Friday, 09:00 to 17:00 WIB. The web app's clock and the contract follow the same hours. */
export const OFFICE_HOURS = { open: 9 * HOUR, close: 17 * HOUR, offset: WIB, days: 0b11111, settle: BigInt(DAY) };

/** The funds that only the Proof page uses close once a week. Their price then counts for the longest the contract allows, four days. */
export const LAB_HOURS = { ...OFFICE_HOURS, days: 0b00100 };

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

export type LastNav = { price: bigint; seq: bigint; as_of: bigint };
/** The last price the contract took, also when it is too old to trade on and `nav` no longer gives it. */
export async function lastNav(ebb: Ebb, token = ebb.fund.token): Promise<LastNav> {
  const key = xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Nav"), new Address(token).toScVal()]);
  const { val } = await ebb.chain.server.getContractData(ebb.at.contracts.guard, key, rpc.Durability.Persistent);
  if (val.type !== "contractData") throw new Error("the price could not be read");
  return scValToNative(val.value.val);
}

/** Says again what the funds of the Proof page are worth, after each closing. With an old price Ebb would refuse them for that instead. */
export async function labPrice(ebb: Ebb, keys: NavKey[], courier: Signer): Promise<boolean> {
  const { leakyFund, frozen } = ebb.at.lab;
  let published = false;
  for (const fund of frozen ? [leakyFund, frozen.fund] : [leakyFund]) {
    const last = await lastNav(ebb, fund);
    const now = Date.now() / 1000;
    const due = BigInt(lastClose(now));
    if (last.as_of >= due) continue;
    await publishNav(ebb, fund, last.price, due, BigInt(Math.floor(now)), keys, courier);
    published = true;
  }
  return published;
}

/** The contract refuses a price more than 2% from the last one, so a larger move takes several. */
export function nextStep(last: bigint, target: bigint): bigint {
  const most = last / 50n;
  return target > last + most ? last + most : target < last - most ? last - most : target;
}

/** Brings a fund's price to `target`, in at most `steps` publications. Returns where it stands then. */
export async function movePrice(ebb: Ebb, last: { price: bigint; seq: bigint }, target: bigint, asOf: bigint, keys: NavKey[], courier: Signer, steps: number): Promise<bigint> {
  let { price, seq } = last;
  for (let i = 0; i < steps && (i === 0 || price !== target); i++) {
    price = nextStep(price, target);
    // Seconds always rise, also when the last number could not be read.
    const now = BigInt(Math.floor(Date.now() / 1000));
    seq = now > seq ? now : seq + 1n;
    await publishNav(ebb, ebb.fund.token, price, asOf, seq, keys, courier);
  }
  return price;
}
