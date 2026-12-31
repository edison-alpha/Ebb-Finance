"use client";

import { type PointerEvent, useState } from "react";
import { Skeleton } from "@/components/app/ui";
import { daysText, money, pctText, quote } from "@/lib/app/model";
import { useEbb } from "@/lib/app/store";
import { useNow } from "@/lib/app/use-now";
import { DAY, weekStart } from "@/lib/issuer-clock";

const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const SLOT = DAY / 48;
const SLOTS = 7 * 48;

/** Averages each point with its neighbours, so the drawn line turns in curves instead of spikes. */
const soften = (values: number[], reach: number) =>
  values.map((_, i) => {
    let sum = 0;
    for (let k = -reach; k <= reach; k++) sum += values[Math.min(values.length - 1, Math.max(0, i + k))];
    return sum / (2 * reach + 1);
  });

/** A round step that gives the axis two to four lines, in basis points. */
const stepFor = (most: number) => [0.5, 1, 2, 5, 10, 20].find((s) => most / s <= 4) ?? 50;

/** What selling costs at every hour of one week. The discount follows the wait, so it swells
 *  over the weekend and runs out again before the issuer opens. */
export function Week({ shares }: { shares: number }) {
  const { bids, loaded, fund, nav } = useEbb();
  const now = useNow();
  const [picked, setPicked] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);

  const start = weekStart(now ?? 0);
  const chosen = hover ?? picked;
  const slot = chosen ?? Math.floor(((now ?? 0) - start) / SLOT);
  const q = quote(shares, bids, chosen === null ? (now ?? 0) : start + slot * SLOT, nav);
  // One point every half hour; x counts slots, so the pointer and the line agree.
  // Only the drawing is softened: the figures shown are the exact ones.
  const exact = Array.from({ length: SLOTS + 1 }, (_, i) => quote(shares, bids, start + i * SLOT, nav).bps);
  const curve = soften(soften(exact, 5), 5);
  const most = Math.max(...exact);
  const least = Math.min(...exact);
  const swells = most - least > 0.01;
  const step = stepFor(most);
  const top = Math.max(most * 1.12, step * 2);
  const y = (bps: number) => 100 - (bps / top) * 100;
  const ticks = Array.from({ length: Math.floor(top / step) }, (_, i) => (i + 1) * step);
  const peak = curve.indexOf(Math.max(...curve));
  const line = curve.map((bps, i) => `${i ? "L" : "M"}${i} ${y(bps).toFixed(2)}`).join("");
  const left = `${(slot / SLOTS) * 100}%`;
  const height = `${y(curve[Math.min(SLOTS, Math.max(0, slot))])}%`;
  const side = slot < 60 ? "left-0 -translate-x-2" : slot > SLOTS - 60 ? "right-0 translate-x-2" : "left-0 -translate-x-1/2";
  const today = Math.floor(slot / 48);
  const time = `${days[today]} ${String(Math.floor((slot % 48) / 2)).padStart(2, "0")}:${slot % 2 ? "30" : "00"}`;
  const follow = (e: PointerEvent<HTMLInputElement>) => {
    if (e.pointerType !== "mouse") return;
    const box = e.currentTarget.getBoundingClientRect();
    setHover(Math.min(SLOTS - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * SLOTS))));
  };

  const ready = now !== null && loaded;
  return (
    <div className="relative flex min-w-0 flex-col">
    {!ready && (
      <div className="absolute inset-0 flex flex-col gap-5 px-5 py-6 sm:px-6">
        <Skeleton className="h-5 w-72" />
        <Skeleton className="h-9 w-56" />
        <Skeleton className="min-h-0 w-full flex-1" />
      </div>
    )}
    <section className={`flex min-w-0 flex-1 flex-col transition-opacity duration-500 ${ready ? "" : "invisible opacity-0"}`}>
      <div className="flex min-h-11 items-center justify-between gap-4 px-5 pt-4 sm:px-6">
        <h2 className="tabular text-[19px] font-medium leading-snug tracking-[-0.02em]">What selling {money(shares, 0)} {fund.code} costs this week</h2>
        {picked === null ? (
          <span className="tabular shrink-0 text-[13px] text-muted">{chosen === null ? `Now, ${time}` : time}</span>
        ) : (
          <button type="button" onClick={() => setPicked(null)} className="min-h-11 shrink-0 text-[13px] font-medium text-link hover:underline">Back to now</button>
        )}
      </div>

      <dl className="tabular flex flex-wrap gap-x-8 gap-y-2 px-5 pt-3 sm:px-6">
        <div>
          <dt className="flex items-center gap-2 text-[13px] text-muted"><span aria-hidden className="size-2 rounded-full bg-brand" />Sell with Ebb, paid right away</dt>
          <dd className="pt-0.5 text-[20px] font-medium leading-snug tracking-[-0.02em]">{money(q.out)} USDC</dd>
        </div>
        <div>
          <dt className="text-[13px] text-muted">The fund, paid in {daysText(q.waitDays)}</dt>
          <dd className="pt-0.5 text-[20px] font-medium leading-snug tracking-[-0.02em]">{money(q.gross)} USDC</dd>
        </div>
      </dl>

      <div className="flex flex-1 flex-col px-5 pb-5 pt-5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[12px] text-muted">
          <p>Cost as a share of the full price, fee included</p>
          <ul className="flex flex-wrap gap-x-3 gap-y-1">
            {[["bg-white/25", "Fund open"], ["bg-[#f08a24]/35", "Weekend"]].map(([tone, label]) => (
              <li key={label} className="flex items-center gap-1.5"><span aria-hidden className={`h-2 w-3 rounded-full ${tone}`} />{label}</li>
            ))}
          </ul>
        </div>

        <div className="relative mt-9 min-h-[150px] flex-1 rounded-[8px] has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-link">
          {ticks.map((t) => (
            <span key={t} aria-hidden className="absolute inset-x-0 flex -translate-y-1/2 items-center gap-2" style={{ top: `${y(t)}%` }}>
              <span className="flex-1 border-t border-dashed border-line" />
              <span className="tabular w-10 text-right text-[11px] leading-none text-muted">{pctText(t)}</span>
            </span>
          ))}
          <div className="absolute inset-y-0 left-0 right-12">
            {[0, 1, 2, 3, 4].map((d) => (
              <span key={d} aria-hidden className="absolute inset-y-0 rounded-[4px] bg-white/6" style={{ left: `${((d * 24 + 9) / 168) * 100}%`, width: `${(8 / 168) * 100}%` }} />
            ))}
            <span aria-hidden className="absolute inset-y-0 right-0 rounded-[8px] bg-[#f08a24]/8" style={{ left: `${((4 * 24 + 17) / 168) * 100}%` }} />
            <svg aria-hidden viewBox={`0 0 ${SLOTS} 100`} preserveAspectRatio="none" className="week-tide absolute inset-0 size-full overflow-visible">
              <defs>
                {/* Teal at the week's cheapest, orange at its dearest. */}
                <linearGradient id="cost-line" x1="0" y1={y(least)} x2="0" y2={y(Math.max(most, least + 1))} gradientUnits="userSpaceOnUse">
                  <stop offset="0" stopColor="#7d70ff" />
                  <stop offset="0.25" stopColor="#7d70ff" />
                  <stop offset="0.6" stopColor="#b58ae0" />
                  <stop offset="1" stopColor="#f08a24" />
                </linearGradient>
                <linearGradient id="cost-fill" x1="0" y1={y(least)} x2="0" y2={y(Math.max(most, least + 1))} gradientUnits="userSpaceOnUse">
                  <stop offset="0" stopColor="#7d70ff" stopOpacity="0.05" />
                  <stop offset="0.25" stopColor="#7d70ff" stopOpacity="0.12" />
                  <stop offset="0.6" stopColor="#b58ae0" stopOpacity="0.2" />
                  <stop offset="1" stopColor="#f08a24" stopOpacity="0.34" />
                </linearGradient>
              </defs>
              <path d={`${line}L${SLOTS} 100L0 100Z`} fill="url(#cost-fill)" />
              <path d={line} fill="none" stroke="url(#cost-line)" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
            {swells && Math.abs(slot - peak) > 80 && (
              <span aria-hidden className="pointer-events-none absolute w-0" style={{ left: `${(peak / SLOTS) * 100}%`, top: `${y(curve[peak])}%` }}>
                <span className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-[#f08a24]" />
                <span className="tabular absolute left-0 top-[-32px] -translate-x-1/3 whitespace-nowrap rounded-full bg-warn-soft px-2 py-0.5 text-[11px] font-medium text-warn">Highest {pctText(most)}</span>
              </span>
            )}
            <span aria-hidden className="pointer-events-none absolute inset-y-0 w-0" style={{ left }}>
              <span className="absolute bottom-0 border-l border-dashed border-link/50" style={{ top: height }} />
              <span className="absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-card bg-brand shadow-[0_0_0_4px_#7d70ff47]" style={{ top: height }} />
              <span className={`tabular absolute whitespace-nowrap rounded-[8px] bg-ink px-2.5 py-1 text-[12px] font-medium text-white ${side}`} style={{ top: `calc(${height} - 38px)` }}>
                {time}, {pctText(q.bps)}
              </span>
            </span>
            <input
              type="range"
              min={0}
              max={SLOTS - 1}
              value={picked ?? slot}
              onChange={(e) => setPicked(Number(e.target.value))}
              onPointerMove={follow}
              onPointerLeave={() => setHover(null)}
              aria-label="Moment of the week"
              aria-valuetext={`${time}, selling costs ${pctText(q.bps)}`}
              className="absolute inset-0 size-full cursor-crosshair touch-pan-y opacity-0"
            />
          </div>
        </div>
        <div aria-hidden className="mr-12 grid grid-cols-7 border-t border-line pt-2 text-center text-[12px] text-muted">
          {days.map((d, i) => (
            <span key={d} className={`mx-auto rounded-full px-1.5 py-0.5 sm:px-2 ${today === i ? "bg-link/14 font-medium text-link" : ""}`}>{d}</span>
          ))}
        </div>
      </div>
    </section>
    </div>
  );
}
