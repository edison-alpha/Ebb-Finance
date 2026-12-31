"use client";

import { priceSources } from "@ebb/sdk/funds";
import { ArrowLeftIcon } from "@moebicon/pro/icons/arrow-left";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect } from "react";
import { Book } from "@/components/app/book";
import { Detail, Facts, PriceChart } from "@/components/app/real-price";
import { Page, Skeleton } from "@/components/app/ui";
import { Week } from "@/components/app/week";
import { FundToken } from "@/components/icons/brand";
import { fundTakes, moment, money, priceText, waitDays, when } from "@/lib/app/model";
import { client, useEbb } from "@/lib/app/store";
import { useNow } from "@/lib/app/use-now";

const card = "rounded-card border border-line bg-card";
const title = "text-[19px] font-medium leading-snug tracking-[-0.02em]";
const button = "btn flex min-h-12 flex-1 items-center justify-center rounded-[14px] px-6 text-[15px] font-medium";

/** Everything about one fund: its price and where that comes from, the real fund's chart and figures, and who buys it here. */
export default function FundPage() {
  const ebb = useEbb();
  const now = useNow();
  const wanted = String(useParams().code).toLowerCase();
  const fund = ebb.funds.find((f) => f.code.toLowerCase() === wanted);
  const here = ebb.fund.code === fund?.code;
  const { ready, pick } = ebb;
  // The rest of the app follows, so Sell and Buy open with this fund.
  useEffect(() => {
    if (ready && fund && !here) pick(fund.code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, wanted]);

  const back = (
    <Link href="/funds" className="-mb-2 flex min-h-11 items-center gap-1.5 self-start text-[15px] text-muted hover:text-link">
      <ArrowLeftIcon size={17} /> All funds
    </Link>
  );
  if (!fund) return <Page back={back} title="Fund not found" body="Ebb does not trade a fund with this name. Pick one from the list of all funds.">{null}</Page>;

  const { code, name, token } = fund;
  const price = ebb.priceOf(code);
  const nav = ebb.navOf(code);
  const source = priceSources[code];
  const shares = Math.round(10_000 / nav);
  return (
    <div className="flex w-full flex-col gap-5">
      {back}
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5 pb-2">
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <FundToken code={code} size={44} />
            <h1 className="leading-tight">
              <span className="block text-[22px] font-medium tracking-[-0.02em]">{code}</span>
              <span className="block text-[14px] text-muted">{name}</span>
            </h1>
          </div>
          <p className="tabular text-[clamp(44px,6vw,68px)] font-light leading-none tracking-[-0.05em]">{ebb.loaded ? priceText(nav) : <Skeleton className="h-[0.7em] w-[3.6em]" />}</p>
          <p className="text-[14px] text-muted">Full price of one share, in US dollars. Every sale on Ebb starts from it.</p>
        </div>
        <div className="flex w-full gap-2 sm:w-auto sm:min-w-[300px]">
          <Link href={`/exit?amount=${shares}`} className={`${button} btn-brand bg-brand text-white hover:bg-brand-hover`}>Sell {code}</Link>
          <Link href="/earn" className={`${button} btn-raised bg-raised hover:bg-[#404040]`}>Buy {code}</Link>
        </div>
      </header>

      <section aria-label={`The real ${code}`} className={`${card} grid *:min-w-0 lg:grid-cols-[minmax(0,1fr)_360px]`}>
        <PriceChart code={code} />
        <div className="border-line px-5 pb-4 pt-5 max-lg:border-t sm:px-6 lg:border-l">
          <h2 className={title}>About the real {code}</h2>
          <Facts code={code} name={name} all />
        </div>
      </section>

      <section aria-label={`${code} on Ebb`} className={`${card} grid *:min-w-0 lg:grid-cols-[minmax(0,1fr)_360px]`}>
        {here ? <Week shares={shares} /> : <div className="flex min-h-[380px] flex-col gap-4 px-5 py-5 sm:px-6"><Skeleton className="h-5 w-[260px]" /><Skeleton className="h-10 w-[200px]" /><Skeleton className="w-full flex-1" /></div>}
        <div className="border-line max-lg:border-t lg:border-l">
          <h2 className={`${title} px-5 pt-5 sm:px-6`}>Who is buying {code}</h2>
          <div className="px-5 py-4 sm:px-6">{here ? <Book wait={now === null ? 1 : waitDays(now)} /> : <div className="flex flex-col gap-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-[52px] w-full" />)}</div>}</div>
        </div>
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section className={`${card} px-5 pb-4 pt-5 sm:px-6`}>
          <h2 className={title}>Where the full price comes from</h2>
          <dl className="pt-2">
            <Detail label="Source"><a href={source.url} target="_blank" rel="noreferrer" className="text-link hover:underline">{source.name}</a></Detail>
            {source.check && <Detail label="Checked against">{source.check}</Detail>}
            <Detail label="Price of">{price ? when(price.asOf) : <Skeleton />}</Detail>
            <Detail label="Counts until">{price ? when(price.validUntil) : <Skeleton />}</Detail>
          </dl>
          <p className="pt-3 text-[13px] text-muted">Our server signs it with three test keys, and the contract refuses a price that is late or jumps by more than 2%. The market price above can differ a little: it is what people paid each other. <Link href="/proof" className="text-link hover:underline">See the proof</Link></p>
        </section>
        <section className={`${card} px-5 pb-4 pt-5 sm:px-6`}>
          <h2 className={title}>{code} on Ebb’s testnet</h2>
          <dl className="pt-2">
            <Detail label="You hold">{!ebb.connected ? "Not connected" : ebb.counted && ebb.loaded ? `${money(ebb.sharesOf(code))} ${code}` : <Skeleton />}</Detail>
            {ebb.counted && ebb.loaded && <Detail label="Worth">${money(ebb.sharesOf(code) * nav)}</Detail>}
            <Detail label="The fund pays">{now === null ? <Skeleton /> : `Orders of ${moment(fundTakes(now))}`}</Detail>
            <Detail label="Test token"><a href={client.contractUrl(token)} target="_blank" rel="noreferrer" className="font-mono text-[13px] text-link hover:underline">{token.slice(0, 6)}…{token.slice(-6)}</a></Detail>
          </dl>
          <p className="pt-3 text-[13px] text-muted">Our own copy of the fund, for trying it out. {name} has no part in it.</p>
        </section>
      </div>
    </div>
  );
}
