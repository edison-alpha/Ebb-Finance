"use client";

import { type Attempt, attempt, type EbbError } from "@ebb/sdk";
import story from "@ebb/sdk/story.json";
import { useEffect, useState } from "react";
import { Action, Hash, Notice, Page, Panel, Segmented } from "@/components/app/ui";
import { client, sayError } from "@/lib/app/store";
import { links, market } from "@/lib/site";

// Each one is a good sale with a single thing wrong.
const attacks: { kind: Attempt; title: string; body: string }[] = [
  { kind: "oldPrice", title: "Sell at an old price", body: "The fund’s price may be at most 2 hours late. This one is ten days old." },
  { kind: "notApproved", title: "Sell without permission", body: "The fund must approve both the seller and the buyer." },
  { kind: "expiredQuote", title: "Use a price that ran out", body: "Each price you see is good for 60 seconds." },
  { kind: "belowMinimum", title: "Pay the seller less than agreed", body: "You never get less than the amount you confirmed." },
  { kind: "tooMuch", title: "Sell more than buyers want", body: "A sale goes through in full or not at all." },
  { kind: "keepsMoney", title: "Leave money behind in Ebb", body: "We made a broken fund for this one. Ebb may not hold on to anything after a sale." },
];
const recorded: Partial<Record<string, string>> = Object.fromEntries(story.refused.map((r) => [r.kind, r.tx]));

const real = [
  ["Trading contract", "The program that swaps both sides in one step"],
  ["Price contract", "Checks the fund’s price before every sale"],
  ["Every sale and order", "A transaction on the public test network that anyone can look up"],
];
const standIn = [
  ["The LXF fund", "A made-up fund that we run ourselves. It pays at once, a real one takes about a business day"],
  ["USDC", "Our own test version. It is not Circle’s and it is worth nothing"],
  ["The fund’s price", "Always 1.00, signed by three test accounts of ours"],
  ["The first buyers", "The investors and trading firms in line are our own test accounts"],
  ["Approved people", "Anyone who opens an account is approved, with no identity check"],
];

const { contracts: at, tokens } = client.at;
const contracts = [
  ["ebb_book", "Buyers, sellers and trades", at.book],
  ["nav_guard", "The fund’s price and opening hours", at.guard],
  ["mock_issuer", "Stands in for the fund", at.issuer],
  ["LXF", "The made-up fund’s shares", tokens.lxf],
  ["USDC", "Our test dollars", tokens.usdc],
];

const intro = {
  rules: "Try to cheat, and see which rule stops you. Each button asks the live contract to run a bad sale. Nothing is signed.",
  market: `Is there really someone on the other side? We read ${market.days} days of orders in BENJI, Franklin Templeton’s fund on Stellar, up to 30 December 2026.`,
  real: "Ebb runs on Stellar’s public test network, with test money. Nothing has been audited.",
  contracts: "Contracts are the programs that run Ebb on Stellar. Open one to see everything it ever did.",
};

/** What the live contract answered: a refusal, or that it could not be asked. */
type Answer = { refusal: EbbError } | { failed: string };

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
  const [tried, setTried] = useState<Partial<Record<Attempt, Answer>>>({});
  const [asking, setAsking] = useState<Attempt | null>(null);

  const cheat = async (kind: Attempt) => {
    setAsking(kind);
    let answer: Answer;
    try {
      const refusal = await attempt(client, kind);
      answer = refusal.code ? { refusal } : { failed: refusal.message };
    } catch (e) {
      answer = { failed: sayError(e) };
    }
    setTried((t) => ({ ...t, [kind]: answer }));
    setAsking(null);
  };

  // Links from elsewhere can open one tab, as in /proof#market.
  useEffect(() => {
    const wanted = location.hash.slice(1);
    if (wanted in intro) setTab(wanted as keyof typeof intro);
  }, []);

  return (
    <Page title="Is it safe?" body="The rules that protect your money, the evidence behind the idea, and what is still only a test.">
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
              const answer = tried[a.kind];
              const stopped = !!answer && "refusal" in answer;
              const tx = recorded[a.kind];
              return (
                <li key={a.kind} className="flex flex-col gap-3 border-t border-line py-4">
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-[16px] font-medium">
                      {a.title}
                      <span className="block text-[14px] font-normal text-muted">{a.body}</span>
                    </span>
                    <Action tone="paper" disabled={stopped || !!asking} onClick={() => cheat(a.kind)} className="shrink-0 !min-h-11 !rounded-[13px] !px-4 !text-[14px]">
                      {asking === a.kind ? "Trying…" : stopped ? "Refused" : "Try it"}
                    </Action>
                  </div>
                  {answer &&
                    ("refusal" in answer ? (
                      <Notice tone="good">
                        <span className="tabular"><span className="font-medium">Stopped.</span> {answer.refusal.message} <span className="whitespace-nowrap">(Error {answer.refusal.code}, {answer.refusal.reason})</span></span>
                      </Notice>
                    ) : (
                      <Notice tone="bad">{answer.failed}</Notice>
                    ))}
                  {stopped && tx && (
                    <p className="flex flex-wrap items-center gap-x-2 px-1 text-[13px] text-muted">We also sent one for real, and the network refused it: <Hash value={tx} /></p>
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
            <List title="Really runs on the test network" rows={real} />
            <List title="Made up, or run by us" rows={standIn} />
          </div>
        )}

        {tab === "contracts" && (
          <div className="grid items-start gap-6 px-3 pb-2 lg:grid-cols-2 lg:gap-x-10">
            <ul className="divide-y divide-line">
              {contracts.map(([name, body, id]) => (
                <li key={name} className="flex items-center justify-between gap-4 py-4">
                  <span>
                    <span className="font-mono text-[15px]">{name}</span>
                    <span className="block text-[14px] text-muted">{body}</span>
                  </span>
                  <a href={client.contractUrl(id)} target="_blank" rel="noreferrer" aria-label={`Open ${name} on the public explorer`} className="inline-flex min-h-11 shrink-0 items-center font-mono text-[13px] text-brand underline underline-offset-3">{id.slice(0, 4)}…{id.slice(-4)}</a>
                </li>
              ))}
            </ul>
            <section>
              <h2 className="pt-4 text-[16px] font-medium">One full run you can look up</h2>
              <ol className="divide-y divide-line">
                {story.steps.map((s) => (
                  <li key={s.tx} className="flex items-center justify-between gap-4 py-3.5 text-[14px]">
                    <span>{s.title}</span>
                    <span className="shrink-0"><Hash value={s.tx} /></span>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        )}
      </Panel>
    </Page>
  );
}
