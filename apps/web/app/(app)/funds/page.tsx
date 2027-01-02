"use client";

import { demoLines } from "@ebb/sdk/funds";
import { ChevronRightIcon } from "@moebicon/pro/icons/chevron-right";
import { FilterIcon } from "@moebicon/pro/icons/filter";
import { SearchIcon } from "@moebicon/pro/icons/search";
import Link from "next/link";
import { useState } from "react";
import { DropPick } from "@/components/app/drop-pick";
import { drawn, linePath, moves, short, span } from "@/components/app/real-price";
import { Figures, Page, Skeleton } from "@/components/app/ui";
import { FundToken } from "@/components/icons/brand";
import { money, pctText, priceText } from "@/lib/app/model";
import { useEbb } from "@/lib/app/store";
import { usePrices } from "@/lib/use-prices";

type Sort = "ours" | "yield" | "buyers" | "held";
const sorts: { value: Sort; label: string }[] = [
  { value: "ours", label: "Ebb’s order" },
  { value: "yield", label: "Highest yield" },
  { value: "buyers", label: "Most money ready" },
  { value: "held", label: "What you hold" },
];

const columns = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 md:grid-cols-[minmax(0,1.7fr)_90px_minmax(150px,1fr)_84px_110px_20px] lg:grid-cols-[minmax(0,2fr)_110px_minmax(190px,1fr)_100px_120px_120px_20px]";

/** Every fund on Ebb in one list. Each row opens the fund's own page. */
export default function FundsPage() {
  const ebb = useEbb();
  const { prices, failed } = usePrices();
  const [sort, setSort] = useState<Sort>("ours");
  const [text, setText] = useState("");

  const waiting = (code: string) => ebb.bidsOf(code).reduce((sum, b) => sum + b.usdc, 0);
  const held = (code: string) => ebb.sharesOf(code) * ebb.navOf(code);
  const rank: Record<Sort, (code: string) => number> = { ours: () => 0, yield: (code) => prices?.funds[code]?.yieldBps ?? -1, buyers: waiting, held };
  const want = text.trim().toLowerCase();
  const found = ebb.funds
    .filter(({ code, name, token }) => `${code} ${name} ${demoLines[code].owns} ${token}`.toLowerCase().includes(want))
    .sort((a, b) => rank[sort](b.code) - rank[sort](a.code));
  const wait = <Skeleton className="h-3 w-14" />;

  return (
    <Page title="Funds" body="Every tokenized fund you can sell or buy on Ebb. Open one for its price, its chart and who is buying it.">
      <Figures
        items={[
          ["Funds", ebb.funds.length],
          ["Fund managers", new Set(ebb.funds.map((f) => f.name)).size],
          ["Ready to buy", ebb.loaded ? `$${short(ebb.funds.reduce((sum, f) => sum + waiting(f.code), 0))}` : <Skeleton key="ready" className="h-[0.8em] w-[4em]" />],
        ]}
      />

      <section aria-label="All funds" className="flex flex-col gap-4 pt-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <DropPick label="Sort by" icon={<FilterIcon size={18} />} value={sort} options={ebb.connected ? sorts : sorts.filter((s) => s.value !== "held")} onPick={setSort} />
          <label className="flex min-h-11 items-center gap-2.5 rounded-full bg-card ring-inset focus-within:ring-2 focus-within:ring-link px-3.5 transition-colors max-sm:w-full sm:ml-auto sm:w-[280px]">
            <SearchIcon size={18} className="shrink-0 text-muted" />
            <span className="sr-only">Search funds</span>
            <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search funds" autoComplete="off" spellCheck={false} className="w-full min-w-0 bg-transparent text-[16px] outline-none placeholder:text-muted sm:text-[14px] [&::-webkit-search-cancel-button]:hidden" />
          </label>
        </div>

        <div>
          <div aria-hidden className={`${columns} rounded-[20px] bg-card px-5 py-3 text-[13px] text-muted max-md:hidden`}>
            <span>Fund</span><span className="text-right">Full price</span><span>Real fund’s price</span><span className="text-right">Pays a year</span><span className="text-right">Ready to buy</span><span className="text-right max-lg:hidden">You hold</span>
          </div>
          {found.length ? (
            <ul className="pt-1.5">
              {found.map(({ code, name }) => {
                const real = prices?.funds[code];
                const line = real && real.from !== "fixed" ? drawn(real) : null;
                const unread = !real && (failed || !!prices);
                const buyers = ebb.loaded ? `$${short(waiting(code))}` : wait;
                const quiet = (says: string) => <span className="text-[13px] text-muted">{says}</span>;
                return (
                  <li key={code}>
                    <Link href={`/fund/${code.toLowerCase()}`} className={`tabular ${columns} min-h-[72px] rounded-[20px] px-4 py-2.5 text-[15px] transition-colors hover:bg-card focus-visible:!-outline-offset-2 sm:px-5`}>
                      <span className="flex min-w-0 items-center gap-3">
                        <span aria-hidden className="shrink-0"><FundToken code={code} size={38} /></span>
                        <span className="min-w-0">
                          <span className="block font-medium">{code}</span>
                          <span className="block truncate text-[13px] text-muted">{name}<span className="max-lg:hidden">, {demoLines[code].owns}</span></span>
                        </span>
                      </span>
                      <span className="text-right">
                        <span className="block font-medium">{ebb.priceOf(code) ? priceText(ebb.navOf(code)) : wait}</span>
                        <span className="block text-[13px] text-muted md:hidden">{buyers} ready</span>
                      </span>
                      <span className="flex min-w-0 items-center gap-3 max-md:hidden">
                        <span aria-hidden className="h-7 w-14 shrink-0">
                          {real && (
                            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="size-full overflow-visible">
                              <path d={linePath((line ?? real).points).line} fill="none" className="stroke-link" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                            </svg>
                          )}
                        </span>
                        <span className="min-w-0 text-[13px] leading-tight text-muted">
                          {line ? <><span className="block whitespace-nowrap text-[14px] text-text">{moves(line.points)}</span>in {span(line.points, 365)}{real!.currency && `, in ${line.currency}`}</> : real ? "Always $1" : unread ? "Not known" : wait}
                        </span>
                      </span>
                      <span className="text-right max-md:hidden">{real?.yieldBps !== undefined ? pctText(Math.round(real.yieldBps)) : real || unread ? quiet("Not known") : wait}</span>
                      <span className="text-right max-md:hidden">{buyers}</span>
                      <span className="text-right max-lg:hidden">{!ebb.connected ? quiet("Not connected") : ebb.counted && ebb.priceOf(code) ? `$${money(held(code), 0)}` : wait}</span>
                      <ChevronRightIcon aria-hidden size={18} className="justify-self-end text-muted max-md:hidden" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div role="status" className="flex flex-col items-center gap-2 px-5 py-10 text-center">
              <p className="text-muted">No fund here matches “{text.trim()}”.</p>
              <button type="button" onClick={() => setText("")} className="min-h-11 text-link underline underline-offset-3">Show every fund</button>
            </div>
          )}
        </div>
        <p className="text-[13px] text-muted">Ebb’s testnet versions of real funds, at the real price of a share. Their issuers are not involved. The full price is in US dollars. Where a fund is kept in another currency, its own price is shown in the currency named beside it, and the yearly rate is what it pays in its own.</p>
      </section>
    </Page>
  );
}
