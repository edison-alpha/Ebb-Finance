import { Address, Contract, scValToNative, StrKey, TransactionBuilder } from "@stellar/stellar-sdk";
import type { Ebb } from "./ebb.ts";
import { type EbbEvent, readEvent } from "./trades.ts";
import { fromUnits } from "./units.ts";

/** What the network itself says about Ebb, for people who would rather check than believe. */

/** The fingerprint of the program each contract runs, or null for a plain token. */
export async function codeHashes(ebb: Ebb, ids: string[]): Promise<Record<string, string | null>> {
  const { entries } = await ebb.chain.server.getLedgerEntries(...ids.map((id) => new Contract(id).getFootprint()));
  const found: Record<string, string | null> = {};
  for (const { val } of entries) {
    if (val.type !== "contractData" || val.value.val.type !== "scvContractInstance") continue;
    const { executable } = val.value.val.value;
    const id = Address.fromScAddress(val.value.contract).toString();
    found[id] = executable.type === "contractExecutableWasm" ? executable.value.toString() : null;
  }
  return found;
}

/** `price` is null when this key did not sign the last price. */
export type Reporter = { key: string; price: number | null };
export type Report = { nav: number; asOf: number; validUntil: number; seq: number; reporters: Reporter[]; /** Null once the network no longer keeps it. */ tx: string | null };

/** The fund's last price, and what each registered key signed for it. */
export async function lastReport(ebb: Ebb): Promise<Report> {
  const { token } = ebb.fund;
  const [now, fund] = await Promise.all([
    ebb.read<{ price: bigint; seq: bigint; as_of: bigint; valid_until: bigint }>("guard", "nav", { fund: token }),
    ebb.read<{ signers: { key: Uint8Array }[] }>("guard", "fund", { fund: token }),
  ]);
  const keys = fund.signers.map((s) => StrKey.encodeEd25519PublicKey(s.key));
  const tx = await submission(ebb, now.seq, Number(now.as_of));
  const signed = tx ? await signatures(ebb, tx) : new Map<string, number>();
  return {
    nav: fromUnits(now.price),
    asOf: Number(now.as_of) * 1000,
    validUntil: Number(now.valid_until) * 1000,
    seq: Number(now.seq),
    reporters: keys.map((key) => ({ key, price: signed.get(key) ?? null })),
    tx: signed.size ? tx : null,
  };
}

/** The transaction that delivered price number `seq`. It cannot be older than the price. */
async function submission(ebb: Ebb, seq: bigint, asOf: number): Promise<string | null> {
  const { server } = ebb.chain;
  const { latestLedger, oldestLedger } = await server.getHealth();
  const filters = [{ type: "contract" as const, contractIds: [ebb.at.contracts.guard] }];
  // Ledgers can close a little faster than every 5 seconds, so start 10% further back.
  const back = Math.ceil(((Date.now() / 1000 - asOf) / 5) * 1.1);
  const startLedger = Math.max(oldestLedger + 10, latestLedger - back);
  let cursor: string | undefined;
  for (let page = 0; page < 30; page++) {
    const got = await server.getEvents(cursor ? { filters, cursor, limit: 100 } : { filters, startLedger, limit: 100 });
    for (const e of got.events) {
      const event = readEvent("guard", e);
      if (event?.name === "nav_set" && event.data.fund === ebb.fund.token && event.data.seq === String(seq)) return e.txHash;
    }
    if (got.cursor === cursor || Number(BigInt(got.cursor.split("-")[0]) >> 32n) >= latestLedger) break;
    cursor = got.cursor;
  }
  return null;
}

async function signatures(ebb: Ebb, hash: string): Promise<Map<string, number>> {
  const got = await ebb.chain.server.getTransaction(hash);
  const signed = new Map<string, number>();
  if (got.status !== "SUCCESS") return signed;
  const tx = TransactionBuilder.fromXDR(got.envelopeXdr.toXDR("base64"), ebb.at.network.passphrase);
  const [op] = tx.operations;
  if (op.type !== "invokeHostFunction" || op.func.type !== "hostFunctionTypeInvokeContract") return signed;
  const sigs = scValToNative(op.func.value.args[2]) as { signer: Uint8Array; price: bigint }[];
  for (const s of sigs) signed.set(StrKey.encodeEd25519PublicKey(s.signer), fromUnits(s.price));
  return signed;
}

const WINDOW = 8_000;
export type LastSale = { tx: string; at: number; fund: string; shares: number; usdc: number };

/** The newest sale of all, or null if the network no longer keeps one. It keeps about 7 days. */
export async function lastSale(ebb: Ebb): Promise<LastSale | null> {
  const { server } = ebb.chain;
  const { latestLedger, oldestLedger } = await server.getHealth();
  const filters = [{ type: "contract" as const, contractIds: [ebb.at.contracts.book] }];
  const oldest = Math.max(oldestLedger + 10, ebb.at.since);
  // Backwards, half a day at a time: the newest sale is most often a few minutes old.
  for (let to = latestLedger; to > oldest; to -= WINDOW) {
    const startLedger = Math.max(oldest, to - WINDOW);
    const sold: EbbEvent[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 30; page++) {
      const got = await server.getEvents(cursor ? { filters, cursor, limit: 1_000 } : { filters, startLedger, limit: 1_000 });
      for (const e of got.events) {
        const event = readEvent("book", e);
        if (event?.name === "sold") sold.push(event);
      }
      if (got.cursor === cursor || Number(BigInt(got.cursor.split("-")[0]) >> 32n) >= to) break;
      cursor = got.cursor;
    }
    const sale = newestSale(sold, ebb.codeOf);
    if (sale) return sale;
  }
  return null;
}

/** Someone who waits in line can meet several buyers in one transaction. That is one sale. */
export function newestSale(sold: EbbEvent[], codeOf: (token: unknown) => string): LastSale | null {
  const last = sold.at(-1);
  if (!last) return null;
  const same = sold.filter((e) => e.tx === last.tx && e.data.fund === last.data.fund && e.data.seller === last.data.seller);
  const sum = (key: string) => fromUnits(same.reduce((total, e) => total + BigInt(e.data[key] as string), 0n));
  return { tx: last.tx, at: last.at, fund: codeOf(last.data.fund), shares: sum("shares"), usdc: sum("usdc") };
}
