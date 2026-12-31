"use client";

import { demoLines } from "@ebb/sdk/funds";
import Link from "next/link";
import { type PointerEvent, type ReactNode, useState } from "react";
import { Action, Segmented, Skeleton } from "@/components/app/ui";
import { money, pctText, priceText as usd } from "@/lib/app/model";
import { useEbb } from "@/lib/app/store";
import type { Point, RealPrice } from "@/lib/prices";
import { usePrices } from "@/lib/use-prices";

const DAY = 86_400_000;
const ranges = { "30": "1 month", "90": "3 months", "365": "1 year" };
type Range = keyof typeof ranges;

export const short = (n: number) => new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);
const date = (at: number, year = false) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: year ? "numeric" : undefined, timeZone: "UTC" }).format(at);

const sources = {
  trades: "Average price of each day’s trades against USDC on Stellar’s main network. Days with almost no trade are left out.",
  llama: "Daily price from DefiLlama.",
  fixed: "The fund keeps a share at $1 and pays its interest as new shares, so the price does not move.",
};

/** How far the price moved from the first point to the last, in percent. */
export const change = (points: Point[]) => (points.at(-1)![1] / points[0][1] - 1) * 100;

const names: Record<string, string> = { EUR: "euros", GBP: "pounds", CHF: "Swiss francs", MXN: "Mexican pesos", BRL: "Brazilian reais" };
export const currencyName = (code = "") => names[code] ?? code;

/** The line to draw, in the currency the fund is kept in where that is known, and how to write its prices. */
export const drawn = (price: RealPrice) =>
  price.own ? { points: price.own, currency: price.currency!, text: (n: number) => `${price.currency} ${money(n, 4)}` } : { points: price.points, currency: "USD", text: usd };
export const moves = (points: Point[]) => {
  const moved = change(points);
  return `${moved >= 0 ? "Up" : "Down"} ${Math.abs(moved).toFixed(2)}%`;
};

/** The time these points really cover. Some funds are younger than the range that was asked for. */
export function span(points: Point[], days: number) {
  const real = Math.round((points.at(-1)![0] - points[0][0]) / DAY);
  return real < days * 0.9 ? `${real} days` : ranges[String(days) as Range];
}

/** Points as a line in a box of 100 by 100. */
export function linePath(points: Point[]) {
  const [from, to] = [points[0][0], points.at(-1)![0]];
  const prices = points.map((p) => p[1]);
  const [low, high] = [Math.min(...prices), Math.max(...prices)];
  // Some air above and below. A price that never moves runs through the middle.
  const air = (high - low) * 0.12 || high * 0.01;
  const x = (at: number) => ((at - from) / (to - from)) * 100;
  const y = (p: number) => 100 - ((p - low + air) / (high - low + 2 * air)) * 100;
  return { from, to, low, high, x, y, line: points.map(([at, p], i) => `${i ? "L" : "M"}${x(at).toFixed(2)} ${y(p).toFixed(2)}`).join("") };
}

function Chart({ points, text }: { points: Point[]; text: (n: number) => string }) {
  const [picked, setPicked] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const { from, to, low, high, x, y, line } = linePath(points);
  const index = Math.min(points.length - 1, hover ?? picked ?? points.length - 1);
  const [at, price] = points[index];
  const left = x(at);
  const lines = high === low ? [low] : [low, (low + high) / 2, high];
  const follow = (e: PointerEvent<HTMLInputElement>) => {
    if (e.pointerType !== "mouse") return;
    const box = e.currentTarget.getBoundingClientRect();
    const when = from + ((e.clientX - box.left) / box.width) * (to - from);
    setHover(points.reduce((best, p, i) => (Math.abs(p[0] - when) < Math.abs(points[best][0] - when) ? i : best), 0));
  };

  return (
    <>
      <div className="relative mt-9 min-h-[190px] flex-1 rounded-[8px] has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-link">
        {lines.map((p) => (
          <span key={p} aria-hidden className="absolute inset-x-0 flex -translate-y-1/2 items-center gap-2" style={{ top: `${y(p)}%` }}>
            <span className="flex-1 border-t border-dashed border-line" />
            <span className="tabular w-12 text-right text-[11px] leading-none text-muted">{text(p).replace(/^[A-Z]+ /, "")}</span>
          </span>
        ))}
        <div className="absolute inset-y-0 left-0 right-14">
          <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
            <path d={`${line}L100 100L0 100Z`} className="fill-link/10" />
            <path d={line} fill="none" className="stroke-link" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          <span aria-hidden className="pointer-events-none absolute inset-y-0 w-0" style={{ left: `${left}%` }}>
            <span className="absolute bottom-0 border-l border-dashed border-link/50" style={{ top: `${y(price)}%` }} />
            <span className="absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-card bg-brand shadow-[0_0_0_4px_#7d70ff47]" style={{ top: `${y(price)}%` }} />
            <span className={`tabular absolute whitespace-nowrap rounded-[8px] bg-ink px-2.5 py-1 text-[12px] font-medium text-white ${left < 20 ? "left-0 -translate-x-2" : left > 80 ? "right-0 translate-x-2" : "left-0 -translate-x-1/2"}`} style={{ top: `calc(${y(price)}% - 38px)` }}>
              {date(at)}, {text(price)}
            </span>
          </span>
          <input
            type="range"
            min={0}
            max={points.length - 1}
            value={picked === null ? points.length - 1 : Math.min(picked, points.length - 1)}
            onChange={(e) => setPicked(Number(e.target.value))}
            onPointerMove={follow}
            onPointerLeave={() => setHover(null)}
            aria-label="Day of the price"
            aria-valuetext={`${date(at, true)}, ${text(price)}`}
            className="absolute inset-0 size-full cursor-crosshair touch-pan-y opacity-0"
          />
        </div>
      </div>
      <div aria-hidden className="tabular mr-14 flex justify-between border-t border-line pt-2 text-[12px] text-muted">
        {[from, (from + to) / 2, to].map((t) => <span key={t}>{date(t, to - from > 200 * DAY)}</span>)}
      </div>
    </>
  );
}

export function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line py-3 last:border-0">
      <dt className="shrink-0 text-[14px] text-muted">{label}</dt>
      <dd className="tabular text-right text-[15px] font-medium">{children}</dd>
    </div>
  );
}

export function Prices({ price }: { price: RealPrice }) {
  const [range, setRange] = useState<Range>("365");
  const line = drawn(price);
  const cut = (all: Point[]) => (price.from === "fixed" ? all : all.filter(([at]) => at >= all.at(-1)![0] - Number(range) * DAY));
  const points = cut(line.points);
  const dollars = cut(price.points);
  const foreign = price.currency && currencyName(price.currency);
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pt-2">
        <p className="tabular flex items-baseline gap-3">
          <span className="text-[34px] leading-none tracking-[-0.035em]">{line.text(points.at(-1)![1])}</span>
          {price.from !== "fixed" && <span className="text-[14px] text-muted">{moves(points)} in {span(points, Number(range))}{foreign && `, in ${price.own ? foreign : "US dollars"}`}</span>}
        </p>
        {price.from !== "fixed" && (
          <div className="w-full sm:w-[290px]"><Segmented<Range> label="How far back" value={range} onChange={setRange} options={(Object.keys(ranges) as Range[]).map((value) => ({ value, label: ranges[value] }))} /></div>
        )}
      </div>
      {foreign && (
        <p className="tabular pt-2 text-[14px] text-muted">
          {price.own
            ? `In US dollars: ${usd(dollars.at(-1)![1])}, ${moves(dollars).toLowerCase()} in ${span(dollars, Number(range))}. The difference is the exchange rate, not the fund.`
            : `The fund is kept in ${foreign}. Its price here is in US dollars, so it also moves with the exchange rate.`}
        </p>
      )}
      {/* A new range starts at today again. */}
      <Chart key={range} points={points} text={line.text} />
      <p className="pt-3 text-[13px] text-muted">{price.own ? "Published each day by Spiko, in the fund’s own currency. The dollar price is from DefiLlama." : sources[price.from]}</p>
    </>
  );
}

/** The chart with its heading, or what stands there until it can be read. */
export function PriceChart({ code }: { code: string }) {
  const { prices, failed, retry } = usePrices();
  const price = prices?.funds[code];
  return (
    <div className="flex min-h-[400px] flex-col px-5 pb-5 pt-5 sm:px-6">
      <h2 className="text-[19px] font-medium leading-snug tracking-[-0.02em]">Market price of the real {code}</h2>
      {price ? (
        <Prices key={code} price={price} />
      ) : (prices ? !price : failed) ? (
        <div role="status" className="flex flex-1 flex-col items-center justify-center gap-4 text-center text-[15px] text-muted">
          <p>We can’t read the real price of {code} at the moment.</p>
          <Action tone="paper" onClick={retry}>Try again</Action>
        </div>
      ) : (
        <>
          <Skeleton className="mt-3 h-8 w-40" />
          <Skeleton className="mt-9 min-h-0 w-full flex-1" />
        </>
      )}
    </div>
  );
}

/** What is known about the real fund. A figure nobody publishes is left out. */
export function Facts({ code, name, all }: { code: string; name: string; /** Also the ones most people can skip. */ all?: boolean }) {
  const price = usePrices().prices?.funds[code];
  const line = price && price.from !== "fixed" ? drawn(price) : null;
  const year = line?.points.map((p) => p[1]);
  const last = price?.points.at(-1)?.[1];
  const time = line && span(line.points, 365).replace("1 year", "a year");
  return (
    <>
      <dl className="pt-2">
        <Detail label="Run by">{name}</Detail>
        <Detail label="Owns">{demoLines[code].owns}</Detail>
        {price?.currency && <Detail label="Kept in">{currencyName(price.currency).replace(/^./, (c) => c.toUpperCase())}</Detail>}
        {price?.yieldBps !== undefined && <Detail label="Pays a year">{pctText(Math.round(price.yieldBps))}</Detail>}
        {price?.supply !== undefined && last !== undefined && <Detail label="Value on Stellar">${short(price.supply * last)}</Detail>}
        {price?.holders !== undefined && <Detail label="Accounts on Stellar">{money(price.holders, 0)}</Detail>}
        {price?.volume !== undefined && <Detail label="Traded for USDC, 30 days">${short(price.volume)}</Detail>}
        {all && price?.supply !== undefined && <Detail label="Shares on Stellar">{short(price.supply)}</Detail>}
        {all && year && <Detail label={`Lowest in ${time}`}>{line!.text(Math.min(...year))}</Detail>}
        {all && year && <Detail label={`Highest in ${time}`}>{line!.text(Math.max(...year))}</Detail>}
      </dl>
      {all && price?.token && <a href={price.token} target="_blank" rel="noreferrer" className="flex min-h-11 items-center text-[14px] font-medium text-link hover:underline">See the real token on Stellar</a>}
    </>
  );
}

/** The real fund behind the picked one, on Home. Its own page has the rest. */
export function RealPriceCard() {
  const { code, name } = useEbb().fund;
  return (
    <section aria-label={`The real ${code}`} className="grid rounded-card border border-line bg-card *:min-w-0 lg:grid-cols-[minmax(0,1fr)_360px]">
      <PriceChart code={code} />
      <div className="flex flex-col border-line px-5 pb-5 pt-5 max-lg:border-t sm:px-6 lg:border-l">
        <h2 className="text-[19px] font-medium leading-snug tracking-[-0.02em]">About {code}</h2>
        <Facts code={code} name={name} />
        <Link href={`/fund/${code}`} className="btn btn-raised mt-auto flex min-h-12 items-center justify-center rounded-[14px] bg-raised px-3 text-[15px] font-medium hover:bg-[#404040]">All about {code}</Link>
      </div>
    </section>
  );
}
