"use client";

import { useEffect, useState } from "react";
import { Action, Notice, Page, Panel, Segmented } from "@/components/app/ui";
import { type Attempt, goodAttempt, refusal } from "@/lib/app/guard";
import { links, market } from "@/lib/site";

// Each one is a good exit with a single thing wrong.
const attacks: { title: string; body: string; change: Partial<Attempt> }[] = [
  { title: "Sell at an old price", body: "The fund’s price may be at most 2 hours late.", change: { navHoursLate: 5 } },
  { title: "Sell without permission", body: "The fund must approve both the seller and the buyer.", change: { sellerAllowed: false } },
  { title: "Use a price that ran out", body: "Each price you see is good for 60 seconds.", change: { quoteAge: 75 } },
  { title: "Pay the seller less than agreed", body: "You never get less than the amount you confirmed.", change: { payout: 9_950 } },
  { title: "Sell more than buyers want", body: "A sale goes through in full or not at all.", change: { shares: 400_000 } },
  { title: "Keep a customer’s money", body: "Ebb may not hold on to anything after a sale.", change: { ebbAfter: 12 } },
];

const real = [
  ["Trading contract", "The program that swaps both sides in one step"],
  ["Price contract", "Checks the fund’s price before every sale"],
  ["USDC", "The test version made by Circle"],
];
const standIn = [
  ["The LXF fund", "A made-up fund that we run ourselves"],
  ["The fund’s price", "Sent by three test accounts, no real fund behind them"],
  ["Approved people", "A test list instead of real identity checks"],
];

const contracts = [
  ["ebb_book", "Buyers, sellers and trades"],
  ["nav_guard", "The fund’s price and opening hours"],
  ["mock_issuer", "Stands in for the fund"],
];

const intro = {
  rules: "Try to cheat, and see which rule stops you. For now the rules run in your browser.",
  market: `Is there really someone on the other side? We read ${market.days} days of orders in BENJI, Franklin Templeton’s fund on Stellar, up to 30 December 2026.`,
  real: "Today the whole app is a simulation in your browser. This is the plan for the public test network. Nothing has been audited.",
  contracts: "Contracts are the programs that will run Ebb on Stellar. Their addresses appear here once they are on the test network. None is there yet.",
};

const List = ({ title, rows }: { title: string; rows: string[][] }) => (
  <section className="px-3">
    <h2 className="pb-1 text-[16px] font-medium">{title}</h2>
    <dl className="divide-y divide-line">
      {rows.map(([name, body]) => (
        <div key={name} className="flex flex-col py-3 sm:flex-row sm:gap-6">
          <dt className="text-[15px] sm:w-52 sm:shrink-0">{name}</dt>
          <dd className="text-[14px] text-muted">{body}</dd>
        </div>
      ))}
    </dl>
  </section>
);

/** 98 waiting sellers, one mark each. The filled ones had a buyer waiting too. */
const Sellers = () => (
  <div role="img" aria-label={`${market.overlapped} of ${market.sellers} waiting sellers had a buyer waiting at the same moment`} className="grid grid-cols-[repeat(14,minmax(0,1fr))] gap-1.5 sm:gap-2">
    {Array.from({ length: market.sellers }, (_, i) => (
      <span key={i} className={`h-4 rounded-[4px] sm:h-5 ${i < market.overlapped ? "bg-brand" : "border border-[#8a88a8]"}`} />
    ))}
  </div>
);

export default function ProofPage() {
  const [tab, setTab] = useState<keyof typeof intro>("rules");
  const [tried, setTried] = useState<string[]>([]);

  // Links from elsewhere can open one tab, as in /proof#market.
  useEffect(() => {
    const wanted = location.hash.slice(1);
    if (wanted in intro) setTab(wanted as keyof typeof intro);
  }, []);

  return (
    <Page title="Is it safe?" body="The rules that protect your money, the evidence behind the idea, and what is still a simulation.">
      <Panel className="flex flex-col gap-4 !p-3 sm:!p-4">
        <Segmented
          label="Proof section"
          value={tab}
          onChange={setTab}
          options={[{ value: "rules", label: "Rules" }, { value: "market", label: "Evidence" }, { value: "real", label: "Real or test" }, { value: "contracts", label: "Contracts" }]}
        />
        <p className="px-3 text-[15px] text-muted">{intro[tab]}</p>

        {tab === "rules" && (
          <ul className="grid gap-x-10 px-3 lg:grid-cols-2">
            {attacks.map((a) => {
              const stop = tried.includes(a.title) ? refusal({ ...goodAttempt, ...a.change }) : null;
              return (
                <li key={a.title} className="flex flex-col gap-3 border-t border-line py-4">
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-[16px] font-medium">
                      {a.title}
                      <span className="block text-[14px] font-normal text-muted">{a.body}</span>
                    </span>
                    <Action tone="paper" disabled={!!stop} onClick={() => setTried((t) => [...t, a.title])} className="shrink-0 !min-h-11 !rounded-[13px] !px-4 !text-[14px]">
                      {stop ? "Refused" : "Try it"}
                    </Action>
                  </div>
                  {stop && (
                    <Notice tone="good">
                      <span className="tabular"><span className="font-medium">Stopped.</span> {stop.why} <span className="whitespace-nowrap">(Error {stop.code}, {stop.name})</span></span>
                    </Notice>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {tab === "market" && (
          <div className="grid items-start gap-6 px-3 pb-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-x-10 [&>:last-child]:col-span-full [&>:last-child]:px-0">
            <section className="flex flex-col gap-4">
              <h2 className="text-[22px] leading-snug tracking-[-0.02em]">
                {market.overlapped} of {market.sellers} waiting sellers had a buyer waiting at the same moment.
              </h2>
              <Sellers />
              <p className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-muted">
                <span className="flex items-center gap-2"><span aria-hidden className="size-3 rounded-[3px] bg-brand" /> A buyer was waiting too</span>
                <span className="flex items-center gap-2"><span aria-hidden className="size-3 rounded-[3px] border border-[#8a88a8]" /> No buyer at that time</span>
              </p>
            </section>
            <blockquote className="rounded-[20px] bg-paper p-5">
              <p className="text-[16px] leading-relaxed">“…neither the Fund nor its transfer agent will play any role in connecting transferors and transferees.”</p>
              <footer className="pt-2 text-[13px] text-muted">
                <a href={links.benjiProspectus} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center underline hover:text-brand">BENJI prospectus, 1 August 2026</a>
              </footer>
            </blockquote>
            <List
              title="What this does and does not show"
              rows={[
                ["Small sales", `${market.smallFilled} of ${market.small} waiting sales up to $10,000 could have sold completely, at full price.`],
                ["Large sales", "Only 1% of all the money waiting had a match. One $25 million sale outweighs the rest, so large sellers still need trading firms."],
                ["Limits", "This is one fund, and a replay of the past. Some of those buyers may have paid from a bank account, not with USDC."],
              ]}
            />
          </div>
        )}

        {tab === "real" && (
          <div className="grid items-start gap-6 pb-2 lg:grid-cols-2">
            <List title="Will really run on the test network" rows={real} />
            <List title="Will stay made up" rows={standIn} />
          </div>
        )}

        {tab === "contracts" && (
          <ul className="divide-y divide-line px-3">
            {contracts.map(([name, body]) => (
              <li key={name} className="flex items-center justify-between gap-4 py-4">
                <span>
                  <span className="font-mono text-[15px]">{name}</span>
                  <span className="block text-[14px] text-muted">{body}</span>
                </span>
                <span className="shrink-0 text-[13px] text-[#8a4b08]">Not deployed</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </Page>
  );
}
