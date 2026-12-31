"use client";

import Link from "next/link";
import { FundToken } from "@/components/icons/brand";
import { money } from "@/lib/app/model";
import { links } from "@/lib/site";
import { isAre, people, useLine } from "@/lib/use-line";

/** One line about the real fund: who is waiting for it at this moment. */
export function LiveStrip({ className = "" }: { className?: string }) {
  const { line, failed } = useLine();
  const empty = line && line.sellers.length + line.buyers.length === 0;
  const both = line && line.sellers.length > 0 && line.buyers.length > 0;
  return (
    <section aria-label="Waiting for the real BENJI fund" className={`flex flex-wrap items-center gap-x-4 gap-y-3 rounded-card border border-line bg-card p-5 sm:px-6 ${className}`}>
      <FundToken code="BENJI" size={40} />
      <div className="min-w-0 flex-1 basis-[240px]" aria-live="polite">
        <p className="text-[16px] font-medium leading-snug">
          {empty
            ? line.recent.sellers > 0
              ? `In the last five days, ${line.recent.met} of ${line.recent.sellers} people who had to wait to leave BENJI had a buyer waiting too.`
              : "The fund has just paid everyone who was waiting for BENJI."
            : line
            ? `Right now ${people(line.sellers.length)} ${isAre(line.sellers.length)} waiting to leave BENJI, and ${line.buyers.length} to join.`
            : failed
              ? "We can’t read the real BENJI orders at the moment."
              : "Reading the real BENJI orders…"}
        </p>
        <p className="tabular pt-0.5 text-[14px] text-muted">
          {both && line.couldSwap > 0 ? `They could swap $${money(line.couldSwap, 0)} today. The fund does not introduce them.` : empty ? "Real orders on Stellar’s main network, not ours. The line is empty right now." : "Real orders on Stellar’s main network, not ours."}
        </p>
      </div>
      <Link href={links.live} className="flex min-h-11 shrink-0 items-center text-[14px] font-medium text-link hover:underline">
        See who is waiting
      </Link>
    </section>
  );
}
