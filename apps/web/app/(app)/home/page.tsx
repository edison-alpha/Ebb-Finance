"use client";

import { BankIcon } from "@moebicon/pro/icons/bank";
import { ChevronRightIcon } from "@moebicon/pro/icons/chevron-right";
import Link from "next/link";
import { useState } from "react";
import { ActivityRows, useActivity } from "@/components/app/activity";
import { Banner } from "@/components/app/banner";
import { Book } from "@/components/app/book";
import { FundCards } from "@/components/app/funds";
import { LiveStrip } from "@/components/app/live-strip";
import { PayoutDialog } from "@/components/app/payout";
import { RealPriceCard } from "@/components/app/real-price";
import { Week } from "@/components/app/week";
import { quote } from "@/lib/app/model";
import { useEbb } from "@/lib/app/store";
import { useNow } from "@/lib/app/use-now";
import { links } from "@/lib/site";

/** What every price on this page is for, in USDC. */
const VALUE = 10_000;
const card = "rounded-card border border-line bg-card";
const title = "text-[19px] font-medium leading-snug tracking-[-0.02em]";
const button = "btn flex min-h-12 items-center justify-center rounded-[14px] px-3 text-[15px] font-medium";

export default function HomePage() {
  const ebb = useEbb();
  const now = useNow();
  const recent = useActivity().slice(0, 4);
  const [trip, setTrip] = useState<string | null>(null);
  const { code } = ebb.fund;
  const shares = Math.round(VALUE / ebb.nav);
  const q = now === null || !ebb.loaded ? null : quote(shares, ebb.bids, now, ebb.nav);

  return (
    <>
      <Banner shares={shares} q={q} now={now} />

      <FundCards value={VALUE} now={now} />

      {/* The picked fund: its week, who buys it, and both sides of the trade. */}
      <section aria-label={`${code} now`} className={`${card} grid *:min-w-0 lg:grid-cols-[minmax(0,1fr)_360px]`}>
        <Week shares={shares} />
        <div className="flex flex-col border-line max-lg:border-t lg:border-l">
          <h2 className={`${title} px-5 pt-5 sm:px-6`}>Who is buying {code}</h2>
          <div className="flex-1 px-5 py-4 sm:px-6"><Book wait={q?.waitDays ?? 1} /></div>
          <div className="grid grid-cols-2 gap-2 p-4 pt-1 sm:px-6 sm:pb-6">
            <Link href={`/exit?amount=${shares}`} className={`${button} btn-brand bg-brand text-white hover:bg-brand-hover`}>Sell {code}</Link>
            <Link href="/earn" className={`${button} btn-raised bg-raised hover:bg-[#404040]`}>Buy {code}</Link>
          </div>
        </div>
      </section>

      <RealPriceCard />

      <LiveStrip />

      <Link href={links.lend} className={`${card} group flex min-h-[72px] items-center gap-4 px-5 py-4 sm:px-6`}>
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-raised"><BankIcon size={20} /></span>
        <span className="min-w-0 flex-1 text-[16px] font-medium leading-snug">Lenders: see how a loan against fund shares is repaid in full</span>
        <ChevronRightIcon size={18} className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
      </Link>

      {recent.length > 0 && (
        <section className={card}>
          <div className="flex min-h-11 items-center justify-between gap-4 px-5 pt-4 sm:px-6">
            <h2 className={title}>Recent activity</h2>
            <Link href="/claims" className="flex min-h-11 shrink-0 items-center text-[14px] font-medium text-link hover:underline">View all</Link>
          </div>
          <div className="grid gap-x-6 px-3 pb-4 pt-1 sm:px-4 md:grid-cols-2"><ActivityRows items={recent} onTrip={setTrip} /></div>
        </section>
      )}
      <PayoutDialog tx={trip ?? undefined} open={!!trip} onClose={() => setTrip(null)} />
    </>
  );
}
