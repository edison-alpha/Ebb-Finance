/** What the real funds are worth on the main network. Only read, never used to trade: on Ebb's testnet a share is set at 1 USDC. */

const DAY = 86_400_000;
const HORIZON = "https://horizon.stellar.org";
const USDC = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
const ETHERFUSE = "GCRYUGD5NVARGXT56XEZI5CIFCQETYHAPQQTHO2O3IQZTHDH4LATMYWC";
/** A day with less trade than this, in USDC, says little about the price. */
const MIN_VOLUME = 10;
/** A day this far from the days around it was one odd trade. */
const ODD = 0.03;

/** `issuer`: the real token on Stellar. Many copies carry the same ticker, so it is written out here. */
const funds: Record<string, { issuer?: string; from: "trades" | "llama" | "fixed" }> = {
  BENJI: { issuer: "GBHNGLLIE3KWGKCHIKMHJ5HVZHYIK7WTBE4QF5PLAKL4CJGSEU7HZIW5", from: "fixed" },
  USTBL: { from: "llama" },
  USDY: { issuer: "GAJMPX5NBOG6TQFPQGRABJEEB2YE7RFRLUKJDZAZGAD5GFX4J7TADAZ6", from: "trades" },
  USTRY: { issuer: ETHERFUSE, from: "trades" },
  CETES: { issuer: ETHERFUSE, from: "trades" },
  TESOURO: { issuer: ETHERFUSE, from: "trades" },
};

export type Point = [at: number, usd: number];
export type RealPrice = {
  /** Where the prices come from. A fixed one is $1 by the fund's own rules. */
  from: "trades" | "llama" | "fixed";
  /** One a day, the oldest first. */
  points: Point[];
  /** USDC traded on Stellar in the last 30 days. */
  volume?: number;
  /** Accounts on Stellar that hold the token, and how much there is. */
  holders?: number;
  supply?: number;
  /** What the fund pays a year, in basis points, as its issuer says. */
  yieldBps?: number;
  /** Its token on Stellar's explorer. */
  token?: string;
};
/** Null for a fund that could not be read. */
export type RealPrices = { funds: Record<string, RealPrice | null>; readAt: number };

async function get<T>(url: string): Promise<T> {
  for (let tries = 1; ; tries++) {
    const answer = await fetch(url, { signal: AbortSignal.timeout(8_000), cache: "no-store" }).catch(() => null);
    if (answer?.ok) return answer.json() as Promise<T>;
    if (tries === 3) throw new Error(`${new URL(url).host} did not answer (${answer?.status ?? "no connection"}).`);
    await new Promise((later) => setTimeout(later, 400 * tries));
  }
}

type Page<T> = { _embedded: { records: T[] } };
type Trades = { timestamp: string; avg: string; counter_volume: string };
type Asset = { accounts: { authorized: number }; balances: { authorized: string }; contracts_amount?: string; claimable_balances_amount?: string; liquidity_pools_amount?: string };

const median = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1];

/** Leaves out the days that say little about the price. */
export function clean(days: { at: number; usd: number; volume: number }[]): Point[] {
  const traded = days.filter((d) => d.volume >= MIN_VOLUME);
  return traded.filter((d, i) => Math.abs(d.usd / median(traded.slice(Math.max(0, i - 4), i + 5).map((n) => n.usd)) - 1) <= ODD).map((d) => [d.at, d.usd]);
}

const typeOf = (code: string) => (code.length > 4 ? "credit_alphanum12" : "credit_alphanum4");

async function trades(code: string, issuer: string, now: number) {
  const end = Math.ceil(now / DAY) * DAY;
  // 200 days at most in one answer.
  const halves = await Promise.all([[end - 366 * DAY, end - 183 * DAY], [end - 183 * DAY, end]].map(([from, to]) =>
    get<Page<Trades>>(`${HORIZON}/trade_aggregations?base_asset_type=${typeOf(code)}&base_asset_code=${code}&base_asset_issuer=${issuer}&counter_asset_type=credit_alphanum4&counter_asset_code=USDC&counter_asset_issuer=${USDC}&resolution=${DAY}&start_time=${from}&end_time=${to}&limit=200&order=asc`)));
  const days = halves.flatMap((h) => h._embedded.records).map((r) => ({ at: Number(r.timestamp), usd: Number(r.avg), volume: Number(r.counter_volume) }));
  return { points: clean(days), volume: days.filter((d) => d.at > now - 31 * DAY).reduce((sum, d) => sum + d.volume, 0) };
}

async function llama(now: number) {
  const coin = "coingecko:spiko-us-t-bills-money-market-fund";
  const got = await get<{ coins: Record<string, { prices: { timestamp: number; price: number }[] }> }>(`https://coins.llama.fi/chart/${coin}?start=${Math.floor(now / 1000) - 365 * 86_400}&span=365&period=1d`);
  return { points: got.coins[coin].prices.map((p): Point => [p.timestamp * 1000, p.price]) };
}

async function held(code: string, issuer: string) {
  const [a] = (await get<Page<Asset>>(`${HORIZON}/assets?asset_code=${code}&asset_issuer=${issuer}`))._embedded.records;
  const supply = [a.balances.authorized, a.contracts_amount, a.claimable_balances_amount, a.liquidity_pools_amount].reduce((sum, n) => sum + Number(n ?? 0), 0);
  return { holders: a.accounts.authorized, supply };
}

async function yields() {
  const all = await get<Record<string, { bond_symbol: string; current_basis_points: number }>>("https://api.etherfuse.com/lookup/bonds/cost");
  return new Map(Object.values(all).map((b) => [b.bond_symbol, b.current_basis_points]));
}

export async function readPrices(now = Date.now()): Promise<RealPrices> {
  const rates = yields().catch(() => null);
  const read = await Promise.all(Object.entries(funds).map(async ([code, { issuer, from }]): Promise<[string, RealPrice | null]> => {
    try {
      const [price, token, rate] = await Promise.all([
        from === "trades" ? trades(code, issuer!, now) : from === "llama" ? llama(now) : { points: [[now - 365 * DAY, 1], [now, 1]] as Point[] },
        // The price is worth showing without these.
        issuer ? held(code, issuer).catch(() => null) : null,
        issuer === ETHERFUSE ? rates : null,
      ]);
      if (price.points.length < 2) throw new Error("no prices");
      return [code, { from, ...price, ...token, yieldBps: rate?.get(code), token: issuer && `https://stellar.expert/explorer/public/asset/${code}-${issuer}` }];
    } catch (e) {
      console.error("price of", code, e);
      return [code, null];
    }
  }));
  if (read.every(([, p]) => !p || p.from === "fixed")) throw new Error("no prices at all");
  return { funds: Object.fromEntries(read), readAt: now };
}
