"use client";

import { demoLines } from "@ebb/sdk/funds";
import { type PointerEvent, type ReactNode, useState } from "react";
import { Action, Segmented, Skeleton } from "@/components/app/ui";
import { money } from "@/lib/app/model";
import type { Point, RealPrice } from "@/lib/prices";
import type { usePrices } from "@/lib/use-prices";

const DAY = 86_400_000;
const ranges = { "30": "1 month", "90": "3 months", "365": "1 year" };
type Range = keyof typeof ranges;

/** Four digits: some of these shares are worth a few cents, and others move by a hundredth of one a day. */
export const usd = (n: number) => `$${money(n, 4)}`;
const short = (n: number) => new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);
const date = (at: number, year = false) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: year ? "numeric" : undefined, timeZone: "UTC" }).format(at);

const sources = {
  trades: "Average price of each day’s trades against USDC on Stellar’s main network. Days with almost no trade are left out.",
  llama: "Daily price from DefiLlama.",
  fixed: "The fund keeps a share at $1 and pays its interest as new shares, so the price does not move.",
};

function Chart({ points }: { points: Point[] }) {
  const [picked, setPicked] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [from, to] = [points[0][0], points.at(-1)![0]];
  const prices = points.map((p) => p[1]);
  const [low, high] = [Math.min(...prices), Math.max(...prices)];
  // Some air above and below. A price that never moves runs through the middle.
  const air = (high - low) * 0.12 || high * 0.01;
  const x = (at: number) => ((at - from) / (to - from)) * 100;
  const y = (p: number) => 100 - ((p - low + air) / (high - low + 2 * air)) * 100;
  const line = points.map(([at, p], i) => `${i ? "L" : "M"}${x(at).toFixed(2)} ${y(p).toFixed(2)}`).join("");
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
            <span className="tabular w-12 text-right text-[11px] leading-none text-muted">{usd(p)}</span>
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
              {date(at)}, {usd(price)}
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
            aria-valuetext={`${date(at, true)}, ${usd(price)}`}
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

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line py-3 last:border-0">
      <dt className="shrink-0 text-[14px] text-muted">{label}</dt>
      <dd className="tabular text-right text-[15px] font-medium">{children}</dd>
    </div>
  );
}

function Prices({ price }: { price: RealPrice }) {
  const [range, setRange] = useState<Range>("365");
  const [last, now] = price.points.at(-1)!;
  const points = price.from === "fixed" ? price.points : price.points.filter(([at]) => at >= last - Number(range) * DAY);
  const change = (now / points[0][1] - 1) * 100;
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pt-2">
        <p className="tabular flex items-baseline gap-3">
          <span className="text-[34px] leading-none tracking-[-0.035em]">{usd(now)}</span>
          {price.from !== "fixed" && <span className="text-[14px] text-muted">{change >= 0 ? "Up" : "Down"} {Math.abs(change).toFixed(2)}% in {ranges[range]}</span>}
        </p>
        {price.from !== "fixed" && (
          <div className="w-full sm:w-[290px]"><Segmented<Range> label="How far back" value={range} onChange={setRange} options={(Object.keys(ranges) as Range[]).map((value) => ({ value, label: ranges[value] }))} /></div>
        )}
      </div>
      {/* A new range starts at today again. */}
      <Chart key={range} points={points} />
      <p className="pt-3 text-[13px] text-muted">{sources[price.from]}</p>
    </>
  );
}

/** What the real fund behind the picked one is worth, and what is known about it. */
export function RealPriceCard({ code, name, prices: { prices, failed, retry } }: { code: string; name: string; prices: ReturnType<typeof usePrices> }) {
  const price = prices?.funds[code];
  const missing = prices ? !price : failed;
  return (
    <section aria-label={`The real ${code}`} className="grid rounded-card border border-line bg-card *:min-w-0 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex min-h-[400px] flex-col px-5 pb-5 pt-5 sm:px-6">
        <h2 className="text-[19px] font-medium leading-snug tracking-[-0.02em]">Price of the real {code}</h2>
        {price ? (
          <Prices key={code} price={price} />
        ) : missing ? (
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
      <div className="flex flex-col border-line px-5 pb-5 pt-5 max-lg:border-t sm:px-6 lg:border-l">
        <h2 className="text-[19px] font-medium leading-snug tracking-[-0.02em]">About the real {code}</h2>
        <dl className="pt-2">
          <Detail label="Run by">{name}</Detail>
          <Detail label="Owns">{demoLines[code].owns}</Detail>
          {price?.yieldBps !== undefined && <Detail label="Pays a year">{(price.yieldBps / 100).toFixed(2)}%</Detail>}
          {price?.holders !== undefined && <Detail label="Accounts on Stellar">{money(price.holders, 0)}</Detail>}
          {price?.supply !== undefined && <Detail label="Shares on Stellar">{short(price.supply)}</Detail>}
          {price?.volume !== undefined && <Detail label="Traded for USDC, 30 days">${short(price.volume)}</Detail>}
        </dl>
        {price?.token && <a href={price.token} target="_blank" rel="noreferrer" className="flex min-h-11 items-center text-[14px] font-medium text-link hover:underline">See its token on Stellar</a>}
        <p className="mt-auto pt-3 text-[13px] text-muted">For information. In this testnet app every share is set at 1 USDC, so a sale here pays about 1 USDC a share.</p>
      </div>
    </section>
  );
}
