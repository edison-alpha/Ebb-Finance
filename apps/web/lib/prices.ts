/** What the real funds trade at on the main network, and what is known about them. For charts and details:
 *  the full price Ebb trades at comes from the funds themselves, through `nav_guard`. */

const DAY = 86_400_000;
const HORIZON = "https://horizon.stellar.org";
const USDC = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
const ETHERFUSE = "GCRYUGD5NVARGXT56XEZI5CIFCQETYHAPQQTHO2O3IQZTHDH4LATMYWC";
/** A day with less trade than this, in USDC, says little about the price. */
const MIN_VOLUME = 10;
/** A day this far from the days around it was one odd trade. */
const ODD = 0.03;

/** `issuer`: the real token on Stellar. Many copies carry the same ticker, so it is written out here. */
const funds: Record<string, { issuer?: string; /** Its contract, where the token is not a classic asset. */ contract?: string; from: "trades" | "llama" | "fixed"; /** Its name at DefiLlama. */ coin?: string; /** The currency it is kept in, when that is not the dollar. */ currency?: string }> = {
  BENJI: { issuer: "GBHNGLLIE3KWGKCHIKMHJ5HVZHYIK7WTBE4QF5PLAKL4CJGSEU7HZIW5", from: "fixed" },
  USTBL: { contract: "CARUUX2FZNPH6DGJOEUFSIUQWYHNL5AVDV7PMVSHWL7OBYIBFC76F4TO", from: "llama", coin: "spiko-us-t-bills-money-market-fund" },
  // Traded on Stellar too, but so little that single trades move the average by percents.
  USDY: { issuer: "GAJMPX5NBOG6TQFPQGRABJEEB2YE7RFRLUKJDZAZGAD5GFX4J7TADAZ6", from: "llama", coin: "ondo-us-dollar-yield" },
  USTRY: { issuer: ETHERFUSE, from: "trades" },
  CETES: { issuer: ETHERFUSE, from: "trades", currency: "MXN" },
  TESOURO: { issuer: ETHERFUSE, from: "trades", currency: "BRL" },
  WTGX: { issuer: "GDMBNMFJ3TRFLASJ6UGETFME3PJPNKPU24C7KFDBEBPQFG2CI6UC3JG6", from: "fixed" },
  SAFO: { contract: "CDGSC6BA4TCAOVSFQCUEHDMOIIHYYVNYBT6YEARS4MX3ITAHUINVGQHX", from: "llama", coin: "safo" },
  SPKCC: { contract: "CDS2GCAQTNQINSCJUJIVBJXILKBWP5PU7LOBGHMP3X47QCQBFKPMTCNT", from: "llama", coin: "spiko-digital-assets-cash-carry-fund" },
  EUTBL: { contract: "CBGV2QFQBBGEQRUKUMCPO3SZOHDDYO6SCP5CH6TW7EALKVHCXTMWDDOF", from: "llama", coin: "eutbl", currency: "EUR" },
  UKTBL: { contract: "CDT3KU6TQZNOHKNOHNAFFDQZDURVC3MSTL4ML7TUTZGNOPBZCLABP4FR", from: "llama", coin: "spiko-uk-t-bills-money-market-fund", currency: "GBP" },
  eurSAFO: { contract: "CBOOCGZSVRSZFRE4U2NWR2B4RXYVJWRCBTGOUD2JPI2TDJPWMTJX7FZP", from: "llama", coin: "spiko-amundi-overnight-swap-fund-eur", currency: "EUR" },
  gbpSAFO: { contract: "CAGYRRKPFSWKM6SJOE4QAAVYMOSHMDS5WOQ4T5A2E6XNCU7LZZKUNQKP", from: "llama", coin: "spiko-amundi-overnight-swap-fund-gbp", currency: "GBP" },
  chfSAFO: { contract: "CAJD2IBSP7VO2VYJQUYJSOGPJINTUYV7MQITINXVPTIH3CCLCUENNMW4", from: "llama", coin: "spiko-amundi-overnight-swap-fund-chf", currency: "CHF" },
  eurSPKCC: { contract: "CDWOB6T7SVSMMQN5V3P2OPTBAXOP7DAZHGVW3PYTZIKHVFKN6TBSXR6A", from: "llama", coin: "spiko-digital-assets-cash-carry-fund-euro-share-class", currency: "EUR" },
  GILTS: { issuer: ETHERFUSE, from: "llama", coin: "etherfuse-gilts", currency: "GBP" },
  EUROB: { issuer: ETHERFUSE, from: "llama", coin: "etherfuse-eurob", currency: "EUR" },
  deJTRSY: { contract: "CBI7UCH5KGSVQRO5H4SUCZUTZABCITZLRHQQZTWL2TK4RZ72TAR6IHRV", from: "llama", coin: "jtrsy-derwa" },
  deJAAA: { contract: "CC64WBDGS6QQP22QTTIACYIXT3WF7BBQEYOQPLTP7GTKYY7PZ74QYGSL", from: "llama", coin: "defi-janus-henderson-anemoy-aaa-clo-fund" },
};

export type Point = [at: number, usd: number];
export type RealPrice = {
  /** Where the prices come from. A fixed one is $1 by the fund's own rules. */
  from: "trades" | "llama" | "fixed";
  /** One a day in US dollars, the oldest first. */
  points: Point[];
  /** The currency the fund is kept in, when that is not the dollar. Its dollar price then also moves with the exchange rate. */
  currency?: string;
  /** The same days in that currency, where the fund's manager publishes them. */
  own?: Point[];
  /** USDC traded on Stellar in the last 30 days. */
  volume?: number;
  /** Accounts on Stellar that hold the token, and how much there is. */
  holders?: number;
  supply?: number;
  /** What the fund earns its holders a year, in basis points. */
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

async function llama(name: string, now: number) {
  const coin = `coingecko:${name}`;
  const got = await get<{ coins: Record<string, { prices: { timestamp: number; price: number }[] }> }>(`https://coins.llama.fi/chart/${coin}?start=${Math.floor(now / 1000) - 365 * 86_400}&span=365&period=1d`);
  // It gives no volume, but it has odd days too: some coins start at almost zero.
  return { points: clean(got.coins[coin].prices.map((p) => ({ at: p.timestamp * 1000, usd: p.price, volume: Infinity }))) };
}

/** What Spiko itself published for every day, in the fund's own currency. */
async function ownPrices(code: string, now: number): Promise<Point[]> {
  const day = (at: number) => new Date(at).toISOString().slice(0, 10);
  const days = await get<{ day: string; amount: { value: string } }[]>(`https://public-api.spiko.io/v0/net-asset-values/${code}?startDay=${day(now - 365 * DAY)}&endDay=${day(now)}`);
  // It has published a zero for a day before.
  return clean(days.map((d) => ({ at: Date.parse(d.day), usd: Number(d.amount.value), volume: Infinity })).sort((a, b) => a.at - b.at));
}

async function held(code: string, issuer: string) {
  const [a] = (await get<Page<Asset>>(`${HORIZON}/assets?asset_code=${code}&asset_issuer=${issuer}`))._embedded.records;
  const supply = [a.balances.authorized, a.contracts_amount, a.claimable_balances_amount, a.liquidity_pools_amount].reduce((sum, n) => sum + Number(n ?? 0), 0);
  return { holders: a.accounts.authorized, supply };
}

/** DefiLlama's numbers for BENJI and USDY on Stellar. */
const POOLS: Record<string, string> = { BENJI: "1b368a53-6534-5635-9a44-c53bf1a295df", USDY: "a66e2d12-188b-407d-aaec-d95640e08ef7" };

/** Spiko publishes what its own funds earn, each in its own currency. */
const SPIKO = ["USTBL", "SAFO", "SPKCC", "EUTBL", "UKTBL", "eurSAFO", "gbpSAFO", "chfSAFO", "eurSPKCC"];

async function yieldOf(code: string, bonds: Promise<Record<string, { bond_symbol: string; current_basis_points: number }>>) {
  if (POOLS[code]) return (await get<{ data: { apy: number }[] }>(`https://yields.llama.fi/chart/${POOLS[code]}`)).data.at(-1)!.apy * 100;
  if (SPIKO.includes(code)) return Number((await get<{ monthlyYield: string }>(`https://public-api.spiko.io/v0/share-classes/${code}/yield`)).monthlyYield) * 10_000;
  return Object.values(await bonds).find((b) => b.bond_symbol === code)?.current_basis_points;
}

export async function readPrices(now = Date.now()): Promise<RealPrices> {
  const bonds = get<Record<string, { bond_symbol: string; current_basis_points: number }>>("https://api.etherfuse.com/lookup/bonds/cost");
  // Whoever needs it hears of a failure.
  bonds.catch(() => {});
  const read = await Promise.all(Object.entries(funds).map(async ([code, { issuer, contract, from, coin, currency }]): Promise<[string, RealPrice | null]> => {
    try {
      const [price, token, rate, traded, own] = await Promise.all([
        from === "trades" ? trades(code, issuer!, now) : from === "llama" ? llama(coin!, now) : { points: [[now - 365 * DAY, 1], [now, 1]] as Point[] },
        // The price is worth showing without these.
        issuer ? held(code, issuer).catch(() => null) : null,
        yieldOf(code, bonds).catch(() => undefined),
        from === "llama" && issuer ? trades(code, issuer, now).catch(() => null) : null,
        currency && SPIKO.includes(code) ? ownPrices(code, now).catch(() => null) : null,
      ]);
      if (price.points.length < 2) throw new Error("no prices");
      return [code, { from, volume: traded?.volume, ...price, ...token, currency, own: own && own.length > 1 ? own : undefined, yieldBps: rate, token: issuer ? `https://stellar.expert/explorer/public/asset/${code}-${issuer}` : contract && `https://stellar.expert/explorer/public/contract/${contract}` }];
    } catch (e) {
      console.error("price of", code, e);
      return [code, null];
    }
  }));
  if (read.every(([, p]) => !p || p.from === "fixed")) throw new Error("no prices at all");
  return { funds: Object.fromEntries(read), readAt: now };
}
