"use client";

import { demoLines } from "@ebb/sdk/funds";
import { ChevronRightIcon } from "@moebicon/pro/icons/chevron-right";
import Link from "next/link";
import { useState } from "react";
import { Pill } from "@/components/app/moves";
import { FundToken } from "@/components/icons/brand";
import { Skeleton } from "@/components/app/ui";
import { money, priceText, quote, saleCost } from "@/lib/app/model";
import { useEbb } from "@/lib/app/store";
import { PriceHover } from "@/components/app/price-hover";

/** How many cards stand there before somebody asks for all. */
const FIRST = 9;
const short = (n: number) => new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);

/** Every fund with what a sale costs now. Picking one sets the rest of the page, and the fund to trade. */
export function FundCards({ value, now }: { value: number; now: number | null }) {
  const ebb = useEbb();
  const [all, setAll] = useState(false);
  const shown = ebb.funds.filter(({ code }, i) => all || i < FIRST || code === ebb.fund.code);
  const waiting = (code: string) => ebb.bidsOf(code).reduce((sum, b) => sum + b.usdc, 0);
  const total = ebb.funds.reduce((sum, { code }) => sum + waiting(code), 0);
  return (
    <section aria-label="Funds" className="flex flex-col gap-4 pt-4">
      <div>
        <h2 className="text-[24px] leading-snug tracking-[-0.03em]">Pick a fund</h2>
        <p className="tabular text-[14px] text-muted">What it costs to turn ${money(value, 0)} of shares into cash right now.{ebb.loaded && ` Buyers stand ready with $${short(total)} across ${ebb.funds.length} funds.`}</p>
      </div>
      <ul className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3">
        {shown.map(({ code, name }) => {
          const ready = now !== null && ebb.loaded && !!ebb.priceOf(code);
          const bids = ebb.bidsOf(code);
          const q = ready ? quote(value / ebb.navOf(code), bids, now, ebb.navOf(code)) : null;
          const on = code === ebb.fund.code;
          return (
            <li key={code} className="relative">
              <PriceHover code={code} below className="size-full">
              <button
                type="button"
                aria-pressed={on}
                onClick={() => ebb.pick(code)}
                className="tabular relative isolate flex size-full flex-col gap-4 rounded-[20px] border border-line bg-card p-4 text-left transition-colors hover:bg-paper sm:p-5"
              >
                {on && <Pill id="fund" radius={20} className="!-inset-px border border-link bg-link/12" />}
                <span className="flex w-full items-center gap-3">
                  <span aria-hidden className="shrink-0"><FundToken code={code} size={38} /></span>
                  <span className="min-w-0 leading-tight max-sm:pr-4 sm:pr-20">
                    <span className="block text-[16px] font-medium">{code}</span>
                    <span className="block truncate text-[13px] text-muted">{name}</span>
                  </span>
                </span>
                <span className="text-[13px] leading-tight text-muted">{ready ? `$${short(waiting(code))} ready to buy` : <Skeleton className="h-3 w-[110px]" />}</span>
                <span className="mt-auto flex w-full flex-wrap items-end justify-between gap-x-3 gap-y-1">
                  {q && q.short > 0 ? (
                    <span className="text-[15px]">Not enough buyers</span>
                  ) : (
                    <span className="text-[26px] leading-none tracking-[-0.035em]"><span className="pr-1.5 text-[13px] tracking-normal text-muted">Costs</span>{q ? `$${money(saleCost(q))}` : <Skeleton className="h-[0.75em] w-[2.6em]" />}</span>
                  )}
                  <span className="text-[13px] leading-tight text-muted">{!ebb.connected ? demoLines[code].owns : ebb.counted ? `You hold $${money(ebb.sharesOf(code) * ebb.navOf(code), 0)}` : <Skeleton className="h-3 w-[96px]" />}</span>
                </span>
              </button>
              </PriceHover>
              {/* Beside the button, not in it: it goes somewhere else. */}
              <Link href={`/fund/${code}`} aria-label={`${code}: price and details`} className="tabular absolute right-2.5 top-3 flex min-h-11 items-center gap-0.5 rounded-[12px] px-2 text-[15px] transition-colors hover:bg-raised max-sm:right-1 max-sm:top-2 sm:top-4">
                <span className="max-sm:hidden">{ebb.priceOf(code) ? priceText(ebb.navOf(code)) : <Skeleton className="h-3.5 w-14" />}</span><ChevronRightIcon size={16} className="text-muted" />
              </Link>
            </li>
          );
        })}
      </ul>
      {ebb.funds.length > FIRST && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="btn btn-raised min-h-12 self-center rounded-[14px] bg-raised px-6 text-[15px] font-medium hover:bg-[#404040]">{all ? "Show fewer" : `Show all ${ebb.funds.length} funds`}</button>
      )}
      <p className="text-[13px] text-muted">Ebb’s testnet versions of real funds, at the real price of a share. Their issuers are not involved.</p>
    </section>
  );
}
