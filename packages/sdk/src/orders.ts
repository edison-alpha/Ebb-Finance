/** Real BENJI orders on Stellar's main network, read only.
 *  Its issuer writes `LIQ|BENJI|<id>` (or `LIQFL`) for a sale back to the fund, `PUR|BENJI|<id>`
 *  for a purchase, and `NAV 1.00|...` with the same id once the order is settled. */

const HORIZON = "https://horizon.stellar.org";
const ISSUER = "GBHNGLLIE3KWGKCHIKMHJ5HVZHYIK7WTBE4QF5PLAKL4CJGSEU7HZIW5";
const HOUR = 3_600_000;
/** An order settled sooner than this never really waited. */
const WAITED = 5 * 60_000;
/** Of 260 orders that waited in 120 days, all but one were settled within 92 hours. */
export const WINDOW_DAYS = 5;
const CHUNKS = 10;

export type FundOrder = { id: string; side: "sell" | "buy"; at: number; tx: string; amount: number | null };
export type FundLine = {
  /** Still waiting for the fund, the oldest first. */
  sellers: FundOrder[];
  buyers: FundOrder[];
  /** What both sides have waiting at the same time, in shares of $1. */
  couldSwap: number;
  /** Sellers of the last days who had to wait, and how many of them had a buyer waiting too. */
  recent: { sellers: number; met: number };
  readAt: number;
};

export type Memo = { memo?: string; hash: string; created_at: string; successful: boolean };
type Placed = FundOrder & { done: number | null };

/** Pairs every request with its settlement. */
export function pairOrders(rows: Memo[]): Placed[] {
  const placed = new Map<string, Placed>();
  const settled = new Map<string, number>();
  for (const { memo, hash, created_at, successful } of rows) {
    const [, nav, kind, id] = memo?.match(/^(NAV [\d.]+\|)?(PUR|LIQFL|LIQ)\|BENJI\|([^|]+)$/) ?? [];
    if (!successful || !kind) continue;
    const side = kind === "PUR" ? "buy" : "sell";
    const key = `${side} ${id}`;
    const at = Date.parse(created_at);
    if (nav) settled.set(key, at);
    else if (!placed.has(key) || at < placed.get(key)!.at) placed.set(key, { id, side, at, tx: hash, amount: null, done: null });
  }
  return [...placed].map(([key, order]) => ({ ...order, done: settled.get(key) ?? null })).sort((a, b) => a.at - b.at);
}

const sum = (orders: FundOrder[]) => orders.reduce((total, o) => total + (o.amount ?? 0), 0);

export function lineOf(orders: Placed[], now: number): FundLine {
  const until = (o: Placed) => o.done ?? now;
  const waited = orders.filter((o) => until(o) - o.at > WAITED);
  const buyersThen = waited.filter((o) => o.side === "buy");
  const sellersThen = waited.filter((o) => o.side === "sell");
  const open = (side: FundOrder["side"]) => orders.filter((o) => o.side === side && o.done === null).map(({ done: _, ...order }) => order);
  const sellers = open("sell");
  const buyers = open("buy");
  return {
    sellers,
    buyers,
    couldSwap: Math.min(sum(sellers), sum(buyers)),
    recent: {
      sellers: sellersThen.length,
      met: sellersThen.filter((s) => buyersThen.some((b) => b.at < until(s) && until(b) > s.at)).length,
    },
    readAt: now,
  };
}

async function get<T>(path: string, init?: RequestInit): Promise<T> {
  for (let tries = 1; ; tries++) {
    const answer = await fetch(HORIZON + path, { ...init, signal: AbortSignal.timeout(10_000) }).catch(() => null);
    if (answer?.ok) return answer.json() as Promise<T>;
    if (tries === 3) throw new Error(`Stellar's public API did not answer (${answer?.status ?? "no connection"}).`);
    await new Promise((later) => setTimeout(later, 400 * tries));
  }
}

type Page<T> = { _embedded: { records: T[] } };
type Operation = { type: string; asset_code?: string; amount?: string };

/** The transaction never changes, so its answer may be kept for good. */
async function amountOf(tx: string) {
  const page = await get<Page<Operation>>(`/transactions/${tx}/operations?limit=20`, { cache: "force-cache" });
  const op = page._embedded.records.find((o) => o.type === "create_claimable_balance" || (o.type === "payment" && /BENJI|USDPEND/.test(o.asset_code ?? "")));
  return op?.amount ? Number(op.amount) : null;
}

/** Reads the last days in slices, side by side. Most of what is there are daily dividends. */
async function recentMemos(now: number) {
  const [last] = (await get<Page<{ sequence: number }>>("/ledgers?order=desc&limit=1"))._embedded.records;
  // A ledger takes at least five seconds, so this reaches back far enough.
  const step = Math.ceil((WINDOW_DAYS * 24 * HOUR) / 5_000 / CHUNKS);
  const slice = async (k: number) => {
    const from = last.sequence - (CHUNKS - k) * step;
    const end = BigInt(from + step) << 32n;
    const found: Memo[] = [];
    for (let cursor = (BigInt(from) << 32n).toString(); ; ) {
      const rows = (await get<Page<Memo & { paging_token: string }>>(`/accounts/${ISSUER}/transactions?limit=200&order=asc&cursor=${cursor}`))._embedded.records;
      const mine = k === CHUNKS - 1 ? rows : rows.filter((r) => BigInt(r.paging_token) < end);
      found.push(...mine.filter((r) => r.memo?.includes("|BENJI|")));
      if (mine.length < 200) return found;
      cursor = rows.at(-1)!.paging_token;
    }
  };
  const all = (await Promise.all(Array.from({ length: CHUNKS }, (_, k) => slice(k)))).flat();
  return all.filter((r) => now - Date.parse(r.created_at) < WINDOW_DAYS * 24 * HOUR);
}

/** Who waits for the fund at this moment. */
export async function readFundLine(now = Date.now()): Promise<FundLine> {
  const orders = pairOrders(await recentMemos(now));
  const open = orders.filter((o) => o.done === null);
  // An amount that cannot be read stays unknown. It must not hide the rest of the line.
  await Promise.all(open.map(async (o) => void (o.amount = await amountOf(o.tx).catch(() => null))));
  return lineOf(orders, now);
}
