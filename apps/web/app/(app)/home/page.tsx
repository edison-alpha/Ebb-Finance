"use client";

import Link from "next/link";
import { useState } from "react";
import { Banner } from "@/components/app/banner";
import { Book } from "@/components/app/book";
import { FundList, FundPicker } from "@/components/app/funds";
import { OpenAccount } from "@/components/app/open-account";
import { AmountField, amountSize, Pair, Quick, TokenTag, TradePill } from "@/components/app/ui";
import { Week } from "@/components/app/week";
import { ChainIcon } from "@/components/icons/brand";
import { day, money, pctText, type Quote, quote, receiptName } from "@/lib/app/model";
import { useEbb } from "@/lib/app/store";
import { useNow } from "@/lib/app/use-now";

// Cards 24, everything set 10 inside them 14.
const card = "rounded-card border border-line bg-white";
const title = "text-[19px] font-medium leading-snug tracking-[-0.02em]";
const primary = "btn btn-brand inline-flex min-h-12 items-center justify-center rounded-[14px] bg-brand px-5 text-[15px] font-medium text-white hover:bg-ultra disabled:opacity-45";

function CardHead({ text, href, action }: { text: string; href: string; action: string }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-4 px-5 pt-4 sm:px-6">
      <h2 className={title}>{text}</h2>
      <Link href={href} className="flex min-h-11 shrink-0 items-center text-[14px] font-medium text-brand hover:underline">{action}</Link>
    </div>
  );
}

/** The sale itself, beside the chart on a wide window and first on a phone. */
function QuickSale({ text, setText, shares, q }: { text: string; setText: (raw: string) => void; shares: number; q: Quote | null }) {
  const ebb = useEbb();
  const error = ebb.connected && !ebb.empty && shares > ebb.shares ? `You hold ${money(ebb.shares, 0)} ${ebb.fund.code}.` : null;
  const out = !q ? "…" : shares && !error ? money(q.out) : "0";
  const note =
    error ??
    (!q || !shares
      ? "Enter an amount to see the price."
      : q.short > 0
        ? `Buyers want ${money(q.gross - q.short, 0)} ${ebb.fund.code} right now.`
        : `Costs you ${money(q.gross - q.out)} USDC (${pctText(q.bps)}), all included.`);

  return (
    <section aria-label="Quick sale" className={`${card} flex flex-col`}>
      <div className="flex min-h-11 items-center px-5 pt-4 sm:px-6"><h2 className={title}>Quick sale</h2></div>
      <div className="flex flex-1 flex-col gap-2 p-2.5 [&>div]:!rounded-[14px]">
        <AmountField
          id="quick"
          label="You sell"
          value={text}
          onChange={setText}
          invalid={!!error}
          token={<FundPicker />}
          foot={
            ebb.connected && (
              <>
                <span className="tabular">Balance {money(ebb.shares, 0)}</span>
                <Quick onClick={() => setText(String(Math.floor(ebb.shares)))}>Max</Quick>
              </>
            )
          }
        />
        <div className="bg-paper p-4 sm:p-5" aria-live="polite">
          <p className="text-[14px] text-muted">You receive</p>
          <div className="mt-1 flex items-center justify-between gap-3">
            <span className={`tabular min-w-0 truncate ${amountSize(out)} tracking-[-0.035em]`}>{out}</span>
            <TokenTag><ChainIcon name="usdc" size={24} /> USDC</TokenTag>
          </div>
        </div>
        <p role={error ? "alert" : undefined} className={`tabular mt-auto px-3 py-1.5 text-[14px] ${error ? "text-[#a3211b]" : "text-muted"}`}>{note}</p>
        {ebb.connected && !ebb.empty && !ebb.opening ? (
          <Link href={`/exit?amount=${shares}`} className={primary}>Review sale</Link>
        ) : (
          <OpenAccount className={primary} />
        )}
      </div>
    </section>
  );
}

export default function HomePage() {
  const ebb = useEbb();
  const now = useNow();
  const [text, setText] = useState("10000");
  const shares = Number(text) || 0;
  const shown = shares || 10_000;
  const q = now === null || !ebb.loaded ? null : quote(shown, ebb.bids, now);

  return (
    <>
      <Banner amount={shown} q={q} />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="grid min-w-0 xl:col-start-2 xl:row-start-1">
          <QuickSale text={text} setText={setText} shares={shares} q={q} />
        </div>
        <div className="grid min-w-0 xl:col-start-1 xl:row-start-1">
          <Week shares={shown} />
        </div>

        <div className="min-w-0 xl:col-span-2 xl:row-start-2"><FundList shares={shown} now={now} /></div>

        <section className={`${card} min-w-0 overflow-hidden xl:col-start-1 xl:row-start-3`}>
          <CardHead text="Recent activity" href="/claims" action="View all" />
          {ebb.trades.length === 0 ? (
            <p className="p-5 text-[14px] text-muted sm:px-6">Nothing has moved yet. Your first sale or purchase shows up here.</p>
          ) : (
            <table className="tabular mt-2 w-full text-left text-[15px]">
              <thead className="bg-paper text-[13px] text-muted">
                <tr>
                  <th scope="col" className="px-5 py-2.5 font-normal sm:px-6">Receipt</th>
                  <th scope="col" className="px-3 py-2.5 font-normal max-sm:hidden">Date</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-normal max-sm:pr-5">You received</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-normal max-sm:hidden">Below full price</th>
                  <th scope="col" className="px-5 py-2.5 text-right font-normal max-sm:hidden sm:px-6">Type</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {ebb.trades.slice(0, 5).map((t) => (
                  <tr key={t.id} className="hover:bg-paper">
                    <td className="px-5 py-2 sm:px-6">
                      <Link href={`/claims/${t.id}`} className="flex min-h-11 items-center gap-3 font-medium text-brand hover:underline"><Pair trade={t} />{receiptName(t.id)}</Link>
                    </td>
                    <td className="px-3 text-muted max-sm:hidden">{ebb.ready ? day(t.createdAt) : "…"}</td>
                    <td className="px-3 text-right max-sm:pr-5">{t.side === "sell" ? `${money(t.usdc)} USDC` : `${money(t.shares)} ${t.fund}`}</td>
                    <td className="px-3 text-right text-muted max-sm:hidden">{pctText(t.bps)}</td>
                    <td className="px-5 text-right max-sm:hidden sm:px-6"><TradePill trade={t} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className={`${card} xl:col-start-2 xl:row-start-3`}>
          <CardHead text={`Who is buying ${ebb.fund.code}`} href="/earn" action="Join them" />
          <div className="px-5 pb-6 pt-3 sm:px-6"><Book wait={q?.waitDays ?? 1} /></div>
        </section>
      </div>
    </>
  );
}
