"use client";

import type { FundOrder } from "@ebb/sdk/orders";
import Link from "next/link";
import { useState } from "react";
import { ProofTabs } from "@/components/app/proof-tabs";
import { Action, Panel, Segmented, Skeleton } from "@/components/app/ui";
import { MIN_ORDER, money } from "@/lib/app/model";
import { client } from "@/lib/app/store";
import { useNow } from "@/lib/app/use-now";
import { links, market, replay } from "@/lib/site";
import { useLine } from "@/lib/use-line";

const mainnet = (tx: string) => `https://stellar.expert/explorer/public/tx/${tx}`;
const waiting = (since: number, now: number) => {
  const minutes = Math.max(1, Math.round((now - since) / 60_000));
  return minutes < 60 ? `${minutes} min` : minutes < 2_880 ? `${Math.round(minutes / 60)} h` : `${Math.round(minutes / 1_440)} days`;
};
const total = (orders: FundOrder[]) => orders.reduce((sum, o) => sum + (o.amount ?? 0), 0);
const SHOWN = 8;
/** What a new account holds, so nobody is sent to an amount they cannot sell. */
const MOST = 250_000;

/** One side of the closed door. The bars grow away from the middle, where both sides would meet. */
function Side({ title, orders, most, now, leaving }: { title: string; orders: FundOrder[]; most: number; now: number; leaving?: boolean }) {
  return (
    <section className="min-w-0">
      <div className={`flex flex-wrap items-baseline justify-between gap-x-4 border-b border-white/25 pb-3 ${leaving ? "" : "md:flex-row-reverse"}`}>
        <h2 className="text-[17px] font-medium">{title}</h2>
        <p className="tabular text-[15px] text-white/85">{orders.length > 0 && `${orders.length} waiting, $${money(total(orders), 0)}`}</p>
      </div>
      {orders.length === 0 ? (
        <p className="py-5 text-[15px] text-white/85">Nobody at this moment.</p>
      ) : (
        <ul>
          {orders.slice(0, SHOWN).map((o) => (
            <li key={o.id}>
              <a
                href={mainnet(o.tx)}
                target="_blank"
                rel="noreferrer"
                aria-label={`${o.amount === null ? "An order of an unknown amount" : `$${money(o.amount, 0)}`}, waiting for ${waiting(o.at, now)}. Open it on the public explorer`}
                className={`tabular group flex min-h-12 items-center gap-3 py-1.5 text-[15px] ${leaving ? "md:flex-row-reverse" : ""}`}
              >
                <span className="h-6 min-w-1 rounded-[6px] bg-aqua" style={{ width: `${Math.max(1, ((o.amount ?? 0) / most) * 58)}%` }} />
                <span className="font-medium underline decoration-white/40 underline-offset-4 group-hover:decoration-white">{o.amount === null ? "Unknown" : `$${money(o.amount, 0)}`}</span>
                <span className="text-white/85">{waiting(o.at, now)}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
      {orders.length > SHOWN && <p className="pt-1 text-[14px] text-white/85">and {orders.length - SHOWN} more</p>}
    </section>
  );
}

function Now() {
  const { line, failed, retry } = useLine();
  const now = useNow();
  const most = line ? Math.max(1, ...[...line.sellers, ...line.buyers].map((o) => o.amount ?? 0)) : 1;
  const ready = line && now !== null;
  const orders = line ? [...line.sellers, ...line.buyers] : [];
  const swap = line ? Math.min(MOST, Math.round(line.couldSwap)) : 0;

  return (
    <div className="grain relative isolate overflow-hidden rounded-[28px] bg-ultra text-white">
      <div className="relative flex flex-col gap-8 p-5 sm:p-8 lg:p-10">
        <header className="grid gap-x-12 gap-y-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-end">
          <div>
            <h1 className="display max-w-[14ch] text-[clamp(38px,4.8vw,62px)]">Who is waiting for BENJI right now</h1>
            {!failed || ready ? (
              <p aria-live="polite" className="tabular min-h-[30px] pt-4 text-[20px] font-medium tracking-[-0.02em]">
                {ready ? orders.length === 0 ? "Nobody is waiting on Stellar mainnet at this moment" : `${orders.length} ${orders.length === 1 ? "order" : "orders"} worth $${money(total(orders), 0)} on Stellar mainnet` : <Skeleton className="h-5 w-[300px]" />}
              </p>
            ) : null}
          </div>
          <p className="max-w-[52ch] text-[16px] leading-[1.5] text-white/85">
            BENJI is Franklin Templeton’s fund on Stellar. These are real orders on the main network, not ours. Each one waits for the fund, although there may be someone on the other side.
          </p>
        </header>

        {ready ? (
          <div className="grid gap-x-10 gap-y-8 md:grid-cols-2">
            <Side leaving title="Leaving the fund" orders={line.sellers} most={most} now={now} />
            <Side title="Joining the fund" orders={line.buyers} most={most} now={now} />
          </div>
        ) : (
          <div role={failed ? "alert" : "status"} className="flex min-h-[220px] flex-col items-start justify-center gap-4 border-t border-white/25 text-[16px]">
            <p>{failed ? "Stellar’s public records did not answer, so we can’t show the line. The 120 days below are still there." : "Reading the last five days of BENJI from Stellar’s public records. This can take ten seconds."}</p>
            {failed && <Action tone="paper" onClick={retry}>Try again</Action>}
          </div>
        )}

        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5 border-t border-white/25 pt-6">
          <div className="min-h-[92px]" aria-live="polite">
            {/* With nobody in line, the last few days say more than a zero. */}
            {ready && orders.length === 0 && line.recent.sellers > 0 && (
              <>
                <p className="tabular text-[clamp(40px,4.4vw,56px)] font-light leading-none tracking-[-0.04em]">{line.recent.met} of {line.recent.sellers}</p>
                <p className="max-w-[48ch] pt-2 text-[15px] text-white/85">sellers who had to wait in the last five days had a buyer waiting too.</p>
              </>
            )}
            {ready && orders.length > 0 && (
              <>
                <p className="tabular text-[clamp(40px,4.4vw,56px)] font-light leading-none tracking-[-0.04em]">${money(line.couldSwap, 0)}</p>
                <p className="max-w-[48ch] pt-2 text-[15px] text-white/85">
                  {line.couldSwap > 0 ? "could change hands this minute at the full price, if they could meet" : "could swap this minute, because one of the two sides is empty"}
                  {line.recent.sellers > 0 ? `. In the last five days, ${line.recent.met} of ${line.recent.sellers} waiting sellers had a buyer waiting too.` : "."}
                </p>
              </>
            )}
          </div>
          <Link href={`/exit?amount=${swap >= MIN_ORDER ? swap : 10_000}`} className="btn btn-brand inline-flex min-h-12 items-center justify-center rounded-[14px] bg-brand px-5 text-[15px] font-medium text-white hover:bg-brand-hover">
            {swap >= MIN_ORDER ? `Make this $${money(swap, 0)} swap on testnet` : "Make a swap on testnet"}
          </Link>
        </div>
        {ready && failed && <p role="status" className="text-[14px] text-white/85">The last update failed. This is how it looked {waiting(line.readAt, now)} ago.</p>}
      </div>
    </div>
  );
}

const marks = {
  full: "bg-brand",
  part: "border border-link bg-brand/25",
  none: "border border-[#7a7a7a]",
};

/** One mark for each seller who had to wait, by how much of the sale would have found a buyer. */
function Replay() {
  const [size, setSize] = useState<(typeof replay)[number]["size"]>("$10,000");
  const r = replay.find((x) => x.size === size)!;
  const kinds = [
    { kind: "full", count: r.full, label: "Sold completely" },
    { kind: "part", count: r.part, label: "Sold partly" },
    { kind: "none", count: r.sellers - r.full - r.part, label: "No buyer left" },
  ] as const;
  const list = kinds.flatMap((k) => Array.from({ length: k.count }, () => k.kind));

  return (
    <Panel className="sm:!p-8">
      <div className="grid items-start gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <h2 className="display max-w-[22ch] text-[clamp(28px,3vw,38px)]">In {market.days} days, {market.overlapped} of {market.sellers} waiting sellers had a buyer waiting too</h2>
          <p className="text-[15px] text-muted">What if they had met? Pick how large a sale may be.</p>
          <Segmented label="Largest sale" value={size} onChange={setSize} options={replay.map((x) => ({ value: x.size, label: x.size === "Any" ? "Any size" : `Up to ${x.size}` }))} />
          <div role="img" aria-label={`${r.sellers} sellers: ${kinds.map((k) => `${k.count} ${k.label.toLowerCase()}`).join(", ")}`} className="grid min-h-[146px] grid-cols-[repeat(14,minmax(0,1fr))] content-start gap-1.5">
            {list.map((kind, i) => (
              <span key={i} className={`h-4 rounded-[4px] transition-colors duration-300 ${marks[kind]}`} />
            ))}
          </div>
          <ul className="tabular flex flex-wrap gap-x-5 gap-y-1 text-[14px] text-muted">
            {kinds.map((k) => (
              <li key={k.kind} className="flex items-center gap-2"><span aria-hidden className={`size-3 rounded-[3px] ${marks[k.kind]}`} /> {k.label}: {k.count}</li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-4 text-[15px]">
          <dl aria-live="polite" className="tabular grid grid-cols-2 gap-5 border-b border-line pb-5">
            {[
              [`${r.value}%`, "of the money leaving would have found a buyer"],
              [`${r.hours} h`, "earlier for a typical seller who sold completely"],
            ].map(([figure, text]) => (
              <div key={text} className="flex flex-col-reverse justify-end gap-1.5">
                <dt className="text-[14px] leading-[1.45] text-muted">{text}</dt>
                <dd className="text-[clamp(30px,2.8vw,40px)] font-light leading-none tracking-[-0.04em]">{figure}</dd>
              </div>
            ))}
          </dl>
          <p>Small sales are where this works. Large ones still need trading firms, because one $25 million sale is 86% of all the money that waited.</p>
          <p className="text-muted">This is a replay of one fund up to 30 December 2026. It assumes that everyone waiting would have used Ebb, that the fund allowed it, and that buyers had their dollars ready.</p>
          <p className="border-t border-line pt-4 text-muted">
            The fund itself does not help them meet: “…neither the Fund nor its transfer agent will play any role in connecting transferors and transferees.”{" "}
            <a href={links.benjiProspectus} target="_blank" rel="noreferrer" className="relative text-link underline underline-offset-3 after:absolute after:-inset-y-3 after:inset-x-0">BENJI prospectus, 1 August 2026</a>
          </p>
          <a href={links.evidence} target="_blank" rel="noreferrer" className="flex min-h-11 items-center self-start text-link underline underline-offset-4">Run the replay yourself</a>
        </div>
      </div>
    </Panel>
  );
}

/** What Ebb does about it, in one row, with the contract that does it. */
const Meeting = () => (
  <Panel className="flex flex-wrap items-center justify-between gap-x-10 gap-y-5 sm:!p-8">
    <div>
      <h2 className="text-[22px] tracking-[-0.03em]">Ebb is the place where they meet</h2>
      <p className="max-w-[66ch] pt-1.5 text-[15px] leading-[1.55] text-muted">
        There is no pool to fill first. A buyer’s dollars stay in the buyer’s wallet until someone sells, and both sides change hands in one step. It runs on Stellar’s test network today, with our own copy of BENJI.
      </p>
    </div>
    <div className="flex flex-wrap gap-x-6">
      <Link href="/earn" className="flex min-h-11 items-center text-[15px] font-medium text-link hover:underline">Join the buyers</Link>
      <a href={client.contractUrl(client.at.contracts.book)} target="_blank" rel="noreferrer" className="flex min-h-11 items-center text-[15px] font-medium text-link hover:underline">Open the contract</a>
    </div>
  </Panel>
);

export default function LivePage() {
  return (
    <div className="flex w-full flex-col gap-5">
      <ProofTabs />
      <Now />
      <Replay />
      <Meeting />
    </div>
  );
}
