"use client";

import { demoLines } from "@ebb/sdk/funds";
import { Pill } from "@/components/app/moves";
import { FundToken } from "@/components/icons/brand";
import { Skeleton } from "@/components/app/ui";
import { money, quote, saleCost } from "@/lib/app/model";
import { useEbb } from "@/lib/app/store";
import { usd } from "@/components/app/real-price";
import type { RealPrices } from "@/lib/prices";

/** Every fund with what a sale costs now. Picking one sets the rest of the page, and the fund to trade. */
export function FundCards({ shares, now, real }: { shares: number; now: number | null; real: RealPrices | null }) {
  const ebb = useEbb();
  const ready = now !== null && ebb.loaded;
  return (
    <section aria-label="Funds" className="flex flex-col gap-4 pt-4">
      <div>
        <h2 className="text-[24px] leading-snug tracking-[-0.03em]">Pick a fund</h2>
        <p className="tabular text-[14px] text-muted">What it costs to turn ${money(shares, 0)} of shares into cash right now.</p>
      </div>
      <ul className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3">
        {ebb.funds.map(({ code, name }) => {
          const bids = ebb.bidsOf(code);
          const q = ready ? quote(shares, bids, now) : null;
          const on = code === ebb.fund.code;
          const price = real?.funds[code]?.points.at(-1)?.[1];
          return (
            <li key={code}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => ebb.pick(code)}
                className="tabular relative isolate flex size-full flex-col gap-4 rounded-[20px] border border-line bg-card p-4 text-left transition-colors hover:bg-paper sm:p-5"
              >
                {on && <Pill id="fund" radius={20} className="!-inset-px border border-link bg-link/12" />}
                <span className="flex w-full items-center gap-3">
                  <span aria-hidden className="shrink-0"><FundToken code={code} size={38} /></span>
                  <span className="min-w-0 leading-tight">
                    <span className="block text-[16px] font-medium">{code}</span>
                    <span className="block truncate text-[13px] text-muted">{name}</span>
                  </span>
                  {price !== undefined && <span className="ml-auto shrink-0 text-right leading-tight max-sm:hidden"><span className="block text-[15px]">{usd(price)}</span><span className="block text-[13px] text-muted">real price</span></span>}
                </span>
                <span className="mt-auto flex w-full flex-wrap items-end justify-between gap-x-3 gap-y-1">
                  {q && q.short > 0 ? (
                    <span className="text-[15px]">Not enough buyers</span>
                  ) : (
                    <span className="text-[26px] leading-none tracking-[-0.035em]"><span className="pr-1.5 text-[13px] tracking-normal text-muted">Costs</span>{q ? `$${money(saleCost(q))}` : <Skeleton className="h-[0.75em] w-[2.6em]" />}</span>
                  )}
                  <span className="text-[13px] leading-tight text-muted">{!ebb.connected ? demoLines[code].owns : ebb.counted ? `You hold ${money(ebb.sharesOf(code), 0)}` : <Skeleton className="h-3 w-[96px]" />}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="text-[13px] text-muted">Ebb’s testnet versions of real funds, set at 1 USDC a share. Their issuers are not involved.</p>
    </section>
  );
}
