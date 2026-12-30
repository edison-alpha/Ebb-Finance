"use client";

import { type Attempt, attempt, baseTxUrl, codeHashes, type EbbError, lastReport } from "@ebb/sdk";
import story from "@ebb/sdk/story.json";
import { CheckIcon } from "@moebicon/pro/icons/check";
import { CopyIcon } from "@moebicon/pro/icons/copy";
import { type ReactNode, useEffect, useState } from "react";
import { Action, Badge, Hash, Panel } from "@/components/app/ui";
import { client, sayError, serverHealth } from "@/lib/app/store";
import { useNow } from "@/lib/app/use-now";
import { links, market } from "@/lib/site";

// One sale, line by line. Each line is a rule: the way it should be, and the way to spoil it.
const lines: { kind: Attempt; label: string; good: string; bad: string }[] = [
  { kind: "oldPrice", label: "Fund price", good: "From the last closing", bad: "Ten days old" },
  { kind: "notApproved", label: "Seller", good: "Approved by the fund", bad: "Never approved" },
  { kind: "expiredQuote", label: "Quote", good: "Good for 60 seconds", bad: "Ran out 15 seconds ago" },
  { kind: "belowMinimum", label: "Seller must get", good: "What the quote says", bad: "101 USDC for 100 BENJI" },
  { kind: "tooMuch", label: "Amount", good: "100 BENJI", bad: "5,000,000 BENJI" },
  { kind: "keepsMoney", label: "Left inside Ebb", good: "Nothing", bad: "Some of the shares" },
];
const recorded: Partial<Record<string, string>> = Object.fromEntries(story.refused.map((r) => [r.kind, r.tx]));
const { contracts: at, tokens, lab, funds, base } = client.at;
/** Our own test of a payout, 9,998.12 USDC: burned on Stellar, minted on Base. */
const payout = { stellar: "410c7ecc814e76b5524f3e1ac761cafae9da38556aa614652a95b86f60dfe6e9", base: "0x8d4f6f268c9b4fd8d138dac091a779b9e45137a0d3bfe5f2d41484f24b968d86" };

const short = (id: string) => `${id.slice(0, 4)}…${id.slice(-4)}`;
const age = (from: number, now: number) => {
  const minutes = Math.max(0, Math.round((now - from) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  return minutes < 2_880 ? `${Math.round(minutes / 60)} h` : `${Math.round(minutes / 1_440)} days`;
};

/** Something read from outside, once a minute. A failed read never hides an older answer. */
type Loaded<T> = { value?: T; failed?: boolean };
function useLoaded<T>(read: () => Promise<T>): Loaded<T> {
  const [loaded, setLoaded] = useState<Loaded<T>>({});
  useEffect(() => {
    let here = true;
    const load = () => read().then((value) => here && setLoaded({ value }), () => here && setLoaded((old) => ({ ...old, failed: true })));
    void load();
    const id = setInterval(load, 60_000);
    return () => {
      here = false;
      clearInterval(id);
    };
  }, [read]);
  return loaded;
}
const readCode = () => codeHashes(client, [at.book, at.guard, at.issuer, at.funds, lab.leakyFund, ...(base ? [base.desk] : [])]);
const readReport = () => lastReport(client);

/** What the live contract answered: a refusal, or that it could not be asked. */
type Answer = { refusal: EbbError } | { failed: string };

/** A sale the visitor spoils, one line at a time. */
function BadSale() {
  const [tried, setTried] = useState<Partial<Record<Attempt, Answer>>>({});
  const [picked, setPicked] = useState(0);
  const [asking, setAsking] = useState(false);
  const line = lines[picked];
  const refusalOf = (kind: Attempt) => {
    const answer = tried[kind];
    return answer && "refusal" in answer ? answer.refusal : null;
  };
  const answer = tried[line.kind];
  const refusal = refusalOf(line.kind);
  const held = lines.filter((l) => refusalOf(l.kind)).length;
  const next = lines.findIndex((l) => !refusalOf(l.kind));
  const tx = recorded[line.kind];

  const send = async () => {
    setAsking(true);
    let got: Answer;
    try {
      const refused = await attempt(client, line.kind);
      got = refused.code ? { refusal: refused } : { failed: refused.message };
    } catch (e) {
      got = { failed: sayError(e) };
    }
    setTried((t) => ({ ...t, [line.kind]: got }));
    setAsking(false);
  };
  const restart = () => {
    setTried({});
    setPicked(0);
  };

  return (
    <div className="grain relative isolate overflow-hidden rounded-[28px] bg-ultra text-white">
      <div className="relative grid gap-8 p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,540px)] lg:gap-10 lg:p-10">
        <header className="flex flex-col">
          <h1 className="display max-w-[9ch] text-[clamp(40px,4.8vw,62px)]">Try to break a sale</h1>
          <p className="max-w-[36ch] pt-4 text-[16px] leading-[1.5] text-white/85">Every line on this slip is a rule. Spoil one, and the live contract has to refuse the whole sale. No wallet needed.</p>
          <div className="mt-auto pt-6 lg:pt-10">
            <p aria-live="polite" className="tabular text-[clamp(40px,4.4vw,56px)] font-light leading-none tracking-[-0.04em]">{held} of {lines.length}</p>
            <p className="pt-2 text-[15px] text-white/85">{held === lines.length ? "rules held. You could not break it." : held ? "rules tried, and all of them held" : "rules tried so far"}</p>
          </div>
        </header>

        <div className="overflow-hidden rounded-[22px] bg-white text-text">
          <div className="flex items-baseline justify-between gap-4 px-5 pb-2 pt-5">
            <h2 className="text-[17px] font-medium">Sale slip</h2>
            <p className="text-[13px] text-muted">Pick a line to spoil</p>
          </div>
          <fieldset disabled={asking}>
            <legend className="sr-only">Which line to spoil</legend>
            {lines.map((l, i) => {
              const on = i === picked;
              const no = refusalOf(l.kind);
              return (
                <label key={l.kind} className={`grid min-h-[52px] cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 border-t border-line px-5 py-2 transition-colors sm:grid-cols-[136px_minmax(0,1fr)_auto] has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-brand ${on ? "bg-[#fff4e5]" : "hover:bg-paper"}`}>
                  <input type="radio" name="line" checked={on} onChange={() => setPicked(i)} className="sr-only" />
                  <span className="text-[13px] text-muted max-sm:col-span-2">{l.label}</span>
                  <span className="text-[15px] leading-snug">
                    {on ? <><s className="text-muted decoration-[#a3211b]">{l.good}</s> <span className="whitespace-nowrap font-medium text-[#a3211b]">{l.bad}</span></> : l.good}
                  </span>
                  <span className={`tabular flex items-center gap-1 text-[13px] font-medium text-[#06734f] ${no ? "" : "invisible"}`}><CheckIcon size={14} /> Held</span>
                </label>
              );
            })}
          </fieldset>
          <div className="flex min-h-[176px] flex-col justify-between gap-3 border-t border-line p-5">
            <div aria-live="polite" className="text-[14px]">
              {refusal ? (
                <>
                  <p className="text-[17px] font-medium text-[#a3211b]">Refused</p>
                  <p>{refusal.message}</p>
                  <p className="flex flex-wrap gap-x-2 pt-1 text-[13px] text-muted">
                    <span>Error {refusal.code}, {refusal.reason}.</span>
                    {tx && <span>We once sent it for real too: <Hash value={tx} /></span>}
                  </p>
                </>
              ) : answer && "failed" in answer ? (
                <p role="alert" className="text-[#a3211b]">{answer.failed}</p>
              ) : (
                <p className="text-muted">{asking ? "The contract on Stellar is checking your sale…" : "This asks the real contract on Stellar’s test network. Nothing is signed, and no money moves."}</p>
              )}
            </div>
            {!refusal ? (
              <Action disabled={asking} onClick={send} className="w-full">{asking ? "Checking…" : "Try this bad sale"}</Action>
            ) : next < 0 ? (
              <Action tone="paper" onClick={restart} className="w-full">Start over</Action>
            ) : (
              <Action tone="paper" onClick={() => setPicked(next)} className="w-full">Spoil another line</Action>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Copy({ value, name }: { value: string; name: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 1_500);
    return () => clearTimeout(id);
  }, [copied]);
  const copy = () => navigator.clipboard.writeText(value).then(() => setCopied(true), () => {});
  return (
    <button type="button" onClick={copy} aria-label={copied ? `${name} address copied` : `Copy the ${name} address`} className="-my-2.5 grid size-11 place-items-center rounded-[12px] hover:bg-paper">
      {copied ? <CheckIcon size={15} className="text-[#06734f]" /> : <CopyIcon size={15} />}
    </button>
  );
}

/** One thing Ebb is made of, with its address when it is a contract. */
function Piece({ name, id, hash, children }: { name: string; id?: string; hash?: string; children: ReactNode }) {
  return (
    <li className="flex flex-col border-t border-ink/15 pt-3">
      <h3 className="text-[16px] font-medium">{name}</h3>
      <p className="text-[14px] text-[#45435f]">{children}</p>
      {id && (
        <div className="mt-auto pt-2 font-mono text-[13px]">
          <span className="flex items-center gap-1">
            <a href={client.contractUrl(id)} target="_blank" rel="noreferrer" aria-label={`Open ${name} on the public explorer`} className="relative text-brand underline underline-offset-3 after:absolute after:-inset-x-1 after:-inset-y-3">{short(id)}</a>
            <Copy value={id} name={name} />
          </span>
          {hash && <span className="block text-[12px] text-[#45435f]">code {hash}</span>}
        </div>
      )}
    </li>
  );
}

function ServerState() {
  const { value, failed } = useLoaded(serverHealth);
  if (failed) return <Badge tone="warn">Our server is not answering</Badge>;
  if (!value) return <Badge tone="busy">Checking our server…</Badge>;
  return value.ok ? <Badge tone="good">Our server is up</Badge> : <Badge tone="warn">Our server has a problem</Badge>;
}

function PriceSigners() {
  const { value: report, failed } = useLoaded(readReport);
  const now = useNow();
  if (!report) return <>{failed ? "We could not read a valid price. Without one, the contract allows no sales." : "Reading the last price…"}</>;
  const signed = report.reporters.filter((r) => r.price !== null);
  return (
    <>
      Always {report.nav.toFixed(2)}. {report.tx ? `${signed.length} of ${report.reporters.length} test keys signed the one for BENJI` : "Signed by our test keys"}{now ? `, ${age(report.asOf, now)} ago` : ""}.
      {report.tx && <span className="block pt-3"><Hash value={report.tx} /></span>}
    </>
  );
}

/** What is real stands above the water. What we made up lies under it. */
function Waterline() {
  const { value: code, failed } = useLoaded(readCode);
  const hash = (id: string) => (code ? (code[id] ? short(code[id]) : undefined) : failed ? "not available" : "…");
  const list = "grid gap-x-8 gap-y-7 sm:grid-cols-2";
  return (
    <section id="contracts" className="scroll-mt-28 overflow-hidden rounded-card border border-line bg-white">
      <div className="px-5 pb-6 pt-6 sm:px-8 sm:pt-8">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-6">
          <h2 className="display text-[clamp(28px,3vw,38px)]">Above the water, it is real</h2>
          <ServerState />
        </div>
        <ul className={`${list} lg:grid-cols-4`}>
          <Piece name="ebb_book" id={at.book} hash={hash(at.book)}>The contract that lines up buyers and swaps both sides in one step.</Piece>
          <Piece name="nav_guard" id={at.guard} hash={hash(at.guard)}>The contract that checks a fund’s price before every sale. Each price source signs twice, and the second signature (ML-DSA-65) is made to withstand quantum computers.</Piece>
          {base && (
            <Piece name="payout_desk" id={base.desk} hash={hash(base.desk)}>
              The contract that sends USDC to Base through CCTP, Circle’s own bridge. See one payment{" "}
              <a href={client.txUrl(payout.stellar)} target="_blank" rel="noreferrer" className="relative text-brand underline underline-offset-3 after:absolute after:-inset-y-3 after:inset-x-0">leave Stellar</a> and{" "}
              <a href={baseTxUrl(payout.base)} target="_blank" rel="noreferrer" className="relative text-brand underline underline-offset-3 after:absolute after:-inset-y-3 after:inset-x-0">arrive on Base</a>.
            </Piece>
          )}
          <Piece name="Every sale and order">
            A public transaction that anyone can open. Here is one:
            <span className="block pt-3"><Hash value={story.steps[1].tx} /></span>
          </Piece>
        </ul>
      </div>
      <svg aria-hidden viewBox="0 0 1200 40" preserveAspectRatio="none" className="block h-7 w-full text-[#d9f3f9] sm:h-10">
        <path d="M0 22C100 4 200 4 300 20S500 38 600 22 800 4 900 20 1100 38 1200 22V40H0Z" fill="currentColor" />
      </svg>
      <div className="-mt-px bg-[#d9f3f9] px-5 pb-7 pt-4 sm:px-8 sm:pb-9">
        <h2 className="display pb-6 text-[clamp(28px,3vw,38px)]">Under it, we made it up</h2>
        <ul className={`${list} lg:grid-cols-3`}>
          <Piece name="mock_issuer" id={at.issuer} hash={hash(at.issuer)}>Plays the company behind our BENJI. It pays at once, a real one takes about a business day.</Piece>
          <Piece name="mock_funds" id={at.funds} hash={hash(at.funds)}>Plays the companies behind the other five funds.</Piece>
          <Piece name="The six funds">
            Our own copies of real funds, at a fixed price of 1 USDC. The real issuers have no part in them:
            <span className="flex flex-wrap gap-x-4 pt-1">
              {funds.map((f) => (
                <a key={f.code} href={client.contractUrl(f.token)} target="_blank" rel="noreferrer" aria-label={`Open ${f.code} on the public explorer`} className="inline-flex min-h-11 items-center font-mono text-[13px] text-brand underline underline-offset-3">{f.code}</a>
              ))}
            </span>
          </Piece>
          <Piece name="USDC" id={tokens.usdc}>Our own test dollars, not Circle’s. Worth nothing. For Base, payout_desk swaps them one for one for Circle’s test USDC.</Piece>
          <Piece name="leaky_fund" id={lab.leakyFund} hash={hash(lab.leakyFund)}>Broken on purpose, for the last line of the slip above.</Piece>
          <Piece name="The funds’ prices"><PriceSigners /></Piece>
          <Piece name="The first buyers">The investors and trading firms in line are our own test accounts.</Piece>
          <Piece name="The approval">Everyone who opens an account gets it, with no identity check.</Piece>
          <Piece name="An audit">There has been none yet. Do not trust this with real money.</Piece>
        </ul>
      </div>
    </section>
  );
}

const tides = [
  { title: "The tide goes out", body: "Someone needs cash, so they sell.", steps: story.steps.slice(0, 4), from: 1 },
  { title: "The tide comes back in", body: "They want to invest again, so they place a buy order. It is filled once someone else sells.", steps: story.steps.slice(4), from: 5 },
];

/** One account's whole story, out and back, in transactions anyone can open. */
const FullRun = () => (
  <Panel className="sm:!p-8">
    <h2 className="display text-[clamp(28px,3vw,38px)]">One seller, out and back again</h2>
    <p className="pt-2 text-[15px] text-muted">We ran this on 30 December 2026. Open any step to see it on the public record.</p>
    <div className="grid gap-x-12 gap-y-8 pt-7 lg:grid-cols-2">
      {tides.map((t) => (
        <section key={t.title}>
          <h3 className="text-[17px] font-medium">{t.title}</h3>
          <p className="pb-4 text-[14px] text-muted">{t.body}</p>
          <ol start={t.from}>
            {t.steps.map((s, i) => (
              <li key={s.tx} className="grid grid-cols-[28px_minmax(0,1fr)] gap-x-3 border-t border-line py-3 text-[15px] sm:grid-cols-[28px_minmax(0,1fr)_auto]">
                <span aria-hidden className="tabular text-muted">{t.from + i}</span>
                <span>{s.title}</span>
                <span className="max-sm:col-start-2 max-sm:pt-1"><Hash value={s.tx} /></span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  </Panel>
);

/** 98 waiting sellers, one mark each. The filled ones had a buyer waiting too. */
const Sellers = () => (
  <div role="img" aria-label={`${market.overlapped} of ${market.sellers} waiting sellers had a buyer waiting at the same moment`} className="grid grid-cols-[repeat(14,minmax(0,1fr))] gap-1.5">
    {Array.from({ length: market.sellers }, (_, i) => (
      <span key={i} className={`h-4 rounded-[4px] ${i < market.overlapped ? "bg-brand" : "border border-[#8a88a8]"}`} />
    ))}
  </div>
);

const Market = () => (
  <section id="market" className="grid scroll-mt-28 items-start gap-x-12 gap-y-8 px-1 pb-4 pt-6 sm:px-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
    <div className="flex flex-col gap-5">
      <h2 className="display max-w-[20ch] text-[clamp(28px,3vw,38px)]">{market.overlapped} of {market.sellers} sellers had a buyer waiting at the same time</h2>
      <Sellers />
      <p className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-muted">
        <span className="flex items-center gap-2"><span aria-hidden className="size-3 rounded-[3px] bg-brand" /> A buyer was waiting too</span>
        <span className="flex items-center gap-2"><span aria-hidden className="size-3 rounded-[3px] border border-[#8a88a8]" /> No buyer at that time</span>
      </p>
    </div>
    <div className="flex flex-col gap-4 text-[15px]">
      <p>These are real orders: {market.days} days of BENJI, Franklin Templeton’s fund on Stellar, up to 30 December 2026.</p>
      <p>{market.smallFilled} of {market.small} sales up to $10,000 could have sold completely, at full price.</p>
      <p className="text-muted">Large sellers still need trading firms: only 1% of all the money waiting had a match, because one $25 million sale outweighs the rest. It is one fund and a replay of the past, and some buyers may have paid from a bank account.</p>
      <p className="border-t border-line pt-4 text-muted">
        The fund itself does not help them meet: “…neither the Fund nor its transfer agent will play any role in connecting transferors and transferees.”{" "}
        <a href={links.benjiProspectus} target="_blank" rel="noreferrer" className="relative text-brand underline underline-offset-3 after:absolute after:-inset-y-3 after:inset-x-0">BENJI prospectus, 1 August 2026</a>
      </p>
    </div>
  </section>
);

export default function ProofPage() {
  return (
    <div className="flex w-full flex-col gap-5">
      <BadSale />
      <Waterline />
      <FullRun />
      <Market />
    </div>
  );
}
