"use client";

import { borrow, borrowLimit, EbbError, isHealthy, keySigner, type LendTerms, lendTerms, type Liquidation, liquidate, type Loan, loanOf, newSecret, owedAt, repay } from "@ebb/sdk";
import story from "@ebb/sdk/story.json";
import { CheckIcon } from "@moebicon/pro/icons/check";
import { motion } from "motion/react";
import Link from "next/link";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { ease } from "@/components/app/moves";
import { useRuns } from "@/components/app/robot";
import { Action, Badge, Hash, Panel, Skeleton } from "@/components/app/ui";
import { EbbMark, FundToken } from "@/components/icons/brand";
import { money } from "@/lib/app/model";
import { client, sayError } from "@/lib/app/store";
import { useNow } from "@/lib/app/use-now";
import { useIssuerClock } from "@/lib/issuer-clock";
import { links } from "@/lib/site";

const SHARES = 100;
/** Borrowing almost all of the limit leaves about a minute of interest before the loan is bad. */
const PART = 0.99;
const READ_EVERY = 15_000;
const LOAN_EVERY = 4_000;
/** The demo account and its open loan, kept in this browser. A new market starts empty. */
const KEPT = `ebb-lend-v1-${client.at.lend?.slice(0, 12)}`;

type Kept = { secret?: string; loan?: string; tx?: string };
const load = (): Kept => {
  try {
    return JSON.parse(localStorage.getItem(KEPT) ?? "null") ?? {};
  } catch {
    return {};
  }
};

const whole = (n: number) => money(n, Number.isInteger(Math.round(n * 100) / 100) ? 0 : 2);

/** The terms of the demo market. They never change, so one good answer is enough. */
function useTerms() {
  const [terms, setTerms] = useState<LendTerms>();
  useEffect(() => {
    let here = true;
    let timer: ReturnType<typeof setTimeout>;
    const read = () => lendTerms(client).then((t) => here && setTerms(t), () => here && (timer = setTimeout(read, 5_000)));
    void read();
    return () => {
      here = false;
      clearTimeout(timer);
    };
  }, []);
  return terms;
}

/** Runs empty while the debt climbs to its limit, and glows once it is over. */
function Countdown({ part, seconds, bad }: { /** What is left, 0 to 1. */ part: number; seconds: number; bad: boolean }) {
  const around = 2 * Math.PI * 52;
  return (
    <div className="relative grid size-[148px] shrink-0 place-items-center">
      <svg aria-hidden viewBox="0 0 120 120" className={`absolute inset-0 -rotate-90 ${bad ? "signal-soft" : ""}`}>
        <circle cx="60" cy="60" r="52" fill="none" stroke="var(--color-raised)" strokeWidth="9" />
        <circle cx="60" cy="60" r="52" fill="none" stroke={bad ? "var(--color-warn)" : "#6b59ff"} strokeWidth="9" strokeLinecap="round" strokeDasharray={around} strokeDashoffset={bad ? 0 : around * (1 - part)} className="transition-[stroke-dashoffset] duration-1000 ease-linear motion-reduce:transition-none" />
      </svg>
      <p className="text-center leading-tight">
        {bad ? <span className="text-[17px] font-medium text-warn">Over the<br />limit</span> : <><span className="tabular block text-[40px] font-light leading-none tracking-[-0.04em]">{seconds}</span><span className="text-[13px] text-muted">{seconds === 1 ? "second" : "seconds"} left</span></>}
      </p>
    </div>
  );
}

/** Where the money of a liquidation went, to scale. */
function Flow({ l }: { l: Liquidation }) {
  const parts = [
    { name: "Debt repaid", usdc: l.repaid, color: "bg-[#6b59ff]" },
    { name: "Back to the borrower", usdc: l.toOwner, color: "bg-[#0fae79]" },
  ];
  return (
    <div className="pb-4">
      <div aria-hidden className="flex items-center gap-3">
        <motion.span initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.4, ease }}><FundToken code="BENJI" size={44} /></motion.span>
        <span className="dash-flow h-[3px] flex-1 rounded-full" />
        <motion.span initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.4, ease, delay: 0.15 }} className="grid size-14 place-items-center rounded-full bg-brand text-white"><EbbMark size={28} /></motion.span>
        <span className="dash-flow h-[3px] flex-1 rounded-full" />
        <motion.span initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.4, ease, delay: 0.3 }}><img src="/icons/usdc.svg" alt="" width={44} height={44} /></motion.span>
      </div>
      <div aria-hidden className="flex gap-1 pt-5">
        {parts.map((p, i) => <motion.span key={p.name} initial={{ width: 0 }} animate={{ width: `${(p.usdc / (l.repaid + l.toOwner)) * 100}%` }} transition={{ duration: 0.9, ease, delay: 0.45 + i * 0.25 }} className={`h-3.5 rounded-full ${p.color}`} />)}
      </div>
      <dl className="flex justify-between gap-4 pt-3">
        {parts.map((p) => (
          <div key={p.name} className="last:text-right">
            <dt className="flex items-center gap-2 text-[13px] text-muted"><span aria-hidden className={`size-2 rounded-full ${p.color}`} />{p.name}</dt>
            <dd className="tabular text-[24px] font-light tracking-[-0.03em]">{money(p.usdc)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** What the same lender could do with a bad loan if there were no Ebb. */
function WithoutEbb() {
  const clock = useIssuerClock();
  if (!clock) return null;
  return (
    <p className="pt-3 text-[15px] leading-[1.5] text-muted">
      {clock.open
        ? `Without Ebb, this lender could only go to the fund, which closes at ${clock.at}. After that the lender would wait until it opens again, and the debt would keep growing.`
        : `Without Ebb, this lender would wait until the fund opens on ${clock.at}, and the debt would keep growing.`}
    </p>
  );
}

/** What a liquidation did, in one paragraph. A share of BENJI is always worth $1, so its USDC count as shares. */
function outcome(l: Liquidation) {
  const firms = l.shares - l.atNav;
  const buyers = [
    l.atNav > 0 && `${firms > 0.005 ? whole(l.atNav) : "All of them"} went to people who wanted in, at full price.`,
    firms > 0.005 && `${whole(firms)} went to trading firms, for a little less.`,
  ].filter(Boolean).join(" ");
  const debt = l.badDebt > 0 ? `${money(l.repaid)} of the ${money(l.owed)} USDC debt is repaid.` : `The debt of ${money(l.owed)} USDC is repaid in full.`;
  return `Sold ${whole(l.shares)} BENJI shares through Ebb. ${buyers} ${debt} ${money(l.toOwner)} USDC went back to the borrower. Bad debt: ${l.badDebt > 0 ? `${money(l.badDebt)} USDC` : "0"}.`;
}

type Ended = { text: string; tx?: string; good: boolean; l?: Liquidation };

const stages = [
  { title: "Leave shares, take USDC", body: "The market asks Ebb what the shares would fetch, and never lends more than that." },
  { title: "The debt passes its limit", body: "Interest runs. Here it runs very fast, so you only wait about a minute." },
  { title: "Ebb sells the shares", body: "All of them in one transaction, to the people in line. The lender is repaid, and the rest goes back to the borrower." },
];

/** A loan of the visitor's own, from a test account that this page makes. */
function TryIt({ terms }: { terms?: LendTerms }) {
  const [kept, setKept] = useState<Kept | null>(null);
  const [limit, setLimit] = useState<number>();
  const [loan, setLoan] = useState<Loan>();
  const [healthy, setHealthy] = useState(true);
  const [ended, setEnded] = useState<Ended>();
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const now = useNow(1_000);
  const id = kept?.loan;

  useEffect(() => setKept(load()), []);
  const keep = (next: Kept) => {
    setKept(next);
    try {
      localStorage.setItem(KEPT, JSON.stringify(next));
    } catch {
      // Private windows may refuse to store. The loan then lasts for this visit.
    }
  };

  const look = useCallback(async () => {
    const [most, open, good] = await Promise.all([borrowLimit(client, SHARES), id ? loanOf(client, id) : undefined, id ? isHealthy(client, id).catch((e) => {
      if (e instanceof EbbError && e.code === 704) return true;
      throw e;
    }) : true]);
    return { most, open, good };
  }, [id]);
  const waiting = busy !== undefined || !!ended;
  useEffect(() => {
    if (!kept || waiting) return;
    let here = true;
    const read = () => document.visibilityState === "visible" && void look().then(({ most, open, good }) => {
      if (!here) return;
      setLimit(most);
      if (open) {
        setLoan(open);
        setHealthy(good);
      } else if (id) {
        // Anybody may liquidate a bad loan, so it can end without this visitor.
        setLoan(undefined);
        setEnded({ text: "This loan has ended. Someone else may have had it liquidated: anybody can.", good: true });
      }
    }, () => {});
    read();
    const timer = setInterval(read, id ? LOAN_EVERY : READ_EVERY);
    return () => {
      here = false;
      clearInterval(timer);
    };
  }, [kept, waiting, look, id]);

  const run = async (what: string, job: () => Promise<void>) => {
    setBusy(what);
    setError(undefined);
    try {
      await job();
    } catch (e) {
      setError(sayError(e));
    } finally {
      setBusy(undefined);
    }
  };
  const me = () => keySigner(kept!.secret!, client.at.network.passphrase);
  const open = () => run("Making a test account…", async () => {
    const secret = kept?.secret ?? newSecret();
    keep({ secret });
    const signer = keySigner(secret, client.at.network.passphrase);
    const has = await client.holdings(signer.address).catch(() => null);
    if ((has?.shares.BENJI ?? 0) < SHARES) await client.openAccount(signer);
    setBusy("Borrowing on Stellar…");
    const amount = Math.floor((await borrowLimit(client, SHARES)) * PART * 100) / 100;
    const sent = await borrow(client, signer, SHARES, amount);
    // Until the network is read again, this is all there is to know.
    setLoan({ id: sent.value, owner: signer.address, shares: SHARES, debt: amount, openedAt: sent.at });
    setHealthy(true);
    keep({ secret, loan: sent.value, tx: sent.hash });
  });
  const finish = (end: Ended) => {
    setEnded(end);
    setLoan(undefined);
    keep({ secret: kept!.secret });
  };
  const sell = () => run("Selling the shares through Ebb…", async () => {
    const sent = await liquidate(client, me(), id!);
    finish({ text: outcome(sent.value), tx: sent.hash, good: sent.value.badDebt === 0, l: sent.value });
  });
  const payBack = () => run("Paying it back…", async () => {
    // It still grows until the network settles this. What is left over comes back at once.
    const sent = await repay(client, me(), id!, owedAt(loan!, terms!, Date.now()) * 1.05);
    finish({ text: `You paid ${money(sent.value)} USDC, and the ${SHARES} BENJI shares are yours again.`, tx: sent.hash, good: true });
  });

  const debt = loan && terms && now ? owedAt(loan, terms, now) : undefined;
  const room = debt !== undefined && limit ? limit - debt : undefined;
  const seconds = room !== undefined && loan && terms ? Math.ceil((room / (loan.debt * terms.rate)) * 60) : 0;

  // The ring starts full when the loan does.
  const part = room !== undefined && loan && limit ? Math.min(1, Math.max(0, room / Math.max(0.01, limit - loan.debt))) : 0;
  const stage = ended ? 3 : !loan ? 0 : healthy ? 1 : 2;

  let body: ReactNode;
  if (!terms || !kept || (limit === undefined && !ended)) body = <Skeleton className="h-[210px] w-full" />;
  else if (ended) {
    body = (
      <>
        <div role="status">
          <Badge tone={ended.good ? "good" : "warn"}>{ended.good ? "Loan closed" : "Closed with bad debt"}</Badge>
          {ended.l && <div className="pt-5"><Flow l={ended.l} /></div>}
          <p className={`text-[15px] leading-[1.55] ${ended.l ? "border-t border-line pt-4 text-muted" : "pt-3"}`}>{ended.text}</p>
          {ended.l && <WithoutEbb />}
          {ended.tx && <p className="pt-3 text-[14px] text-muted">On the public record: <Hash value={ended.tx} /></p>}
        </div>
        <Action tone="paper" onClick={() => setEnded(undefined)} className="mt-auto w-full">Try another loan</Action>
      </>
    );
  } else if (loan && debt !== undefined) {
    body = (
      <>
        <div>
          <Badge tone={healthy ? "good" : "warn"}>{healthy ? "Within its limit" : "Over its limit"}</Badge>
          <div className="flex flex-wrap items-center gap-x-7 gap-y-4 py-5">
            <Countdown part={part} seconds={Math.max(0, seconds)} bad={!healthy} />
            <div className="min-w-[170px] flex-1">
              <p className="text-[14px] text-muted">Debt</p>
              <p className="tabular whitespace-nowrap text-[clamp(32px,3.6vw,44px)] font-light leading-tight tracking-[-0.04em]">{money(debt, 3)} <span className="text-[17px] tracking-normal text-muted">USDC</span></p>
              <p className="tabular pt-1 text-[14px] text-muted">Limit {money(limit!)} USDC<br />DEMO rate, {(terms.rate * 100).toLocaleString("en-US")}% a minute</p>
            </div>
          </div>
          <p className="text-[15px]">
            {healthy ? "Nobody can touch the shares while the debt is within its limit." : <>Now anybody may have the {SHARES} BENJI shares sold. Go on, be the lender.</>}
          </p>
          {!healthy && <WithoutEbb />}
          {kept.tx && <p className="pt-2 text-[14px] text-muted">The loan on the public record: <Hash value={kept.tx} /></p>}
        </div>
        <div className="mt-auto grid grid-cols-2 gap-2">
          <Action disabled={healthy || !!busy} onClick={sell}>Liquidate it</Action>
          <Action tone="paper" disabled={!!busy} onClick={payBack}>Repay it</Action>
        </div>
      </>
    );
  } else {
    body = (
      <>
        <div>
          <div className="flex items-center gap-3 pb-5"><FundToken code="BENJI" size={44} /><p className="text-[17px] font-medium leading-snug">{SHARES} BENJI shares <span className="block text-[14px] font-normal text-muted">Your security for the loan</span></p></div>
          <p className="text-[14px] text-muted">You can borrow up to</p>
          <p className="tabular text-[clamp(34px,4vw,46px)] font-light leading-tight tracking-[-0.04em]">{money(limit!)} <span className="text-[18px] tracking-normal text-muted">USDC</span></p>
          <p className="pt-1 text-[15px]">{terms.ltv * 100}% of the full price, and no more than Ebb can sell the shares for right now.</p>
          <p className="pt-3 text-[14px] text-muted">You borrow almost all of it. At the DEMO rate of {(terms.rate * 100).toLocaleString("en-US")}% a minute, the loan goes bad in about a minute.</p>
        </div>
        <Action disabled={!!busy || !limit || !!id} onClick={open} className="mt-auto w-full">{limit === 0 ? "Nobody is buying right now" : `Borrow against ${SHARES} BENJI`}</Action>
      </>
    );
  }

  return (
    <div className="grid gap-8 pt-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,500px)] lg:gap-12">
      <ol className="flex flex-col">
        {stages.map((s, i) => {
          const done = stage > i;
          const on = stage === i;
          return (
            <li key={s.title} aria-current={on ? "step" : undefined} className="relative grid grid-cols-[44px_minmax(0,1fr)] gap-x-4 pb-7 last:pb-0">
              {i < stages.length - 1 && <span aria-hidden className="absolute bottom-0 left-[21px] top-[44px] w-0.5 overflow-hidden rounded-full bg-line"><span className={`block w-full bg-[#6b59ff] transition-[height] duration-700 ease-[var(--ease-ebb)] ${done ? "h-full" : "h-0"}`} /></span>}
              <span aria-hidden className={`tabular grid size-11 place-items-center rounded-full text-[16px] font-medium transition-colors duration-500 ${done ? "bg-mint-soft text-good" : on ? "bg-brand text-white" : "bg-paper text-muted"}`}>{done ? <CheckIcon size={18} /> : i + 1}</span>
              <div className="pt-2">
                <h3 className={`text-[18px] font-medium leading-snug transition-colors duration-500 ${done || on ? "" : "text-muted"}`}>{s.title}</h3>
                <p className="max-w-[46ch] pt-1 text-[15px] leading-[1.5] text-muted">{s.body}</p>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-col rounded-[24px] bg-paper p-5 sm:p-6">
        <div className="flex min-h-[340px] flex-1 flex-col gap-5">{body}</div>
        {/* It keeps its line, so the buttons above it do not move. */}
        <p role="status" className={`min-h-9 pt-3 text-[14px] ${error ? "text-bad" : "text-muted"}`}>{busy ?? error}</p>
      </div>
    </div>
  );
}

const day = (at: number) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(at);

/** The last bad loans the robot had liquidated. Before its first one, the one we ran ourselves. */
function Earlier() {
  const runs = useRuns();
  if (runs === null) return <Skeleton className="h-[120px] w-full" />;
  const byRobot = (runs === "none" ? [] : runs).flatMap((r) => r.steps.flatMap((s) => (s.liquidation && s.tx ? [{ at: r.at, tx: s.tx, l: s.liquidation }] : []))).slice(0, 3);
  const list = byRobot.length ? byRobot : [{ at: story.loan.at, tx: story.loan.tx, l: story.loan.liquidation as Liquidation }];
  return (
    <section className="border-t border-line pt-6">
      <h3 className="text-[17px] font-medium">{byRobot.length ? "The robot’s last loans" : "A loan we ran ourselves"}</h3>
      <ul className="pt-3">
        {list.map(({ at, tx, l }) => (
          <li key={tx} className="grid gap-x-6 gap-y-1 border-t border-line py-3 text-[15px] sm:grid-cols-[130px_minmax(0,1fr)_auto]">
            <span className="tabular text-muted">{day(at)}</span>
            <span className="tabular">{whole(l.shares)} BENJI shares sold, {l.shares - l.atNav < 0.005 ? "all" : whole(l.atNav)} of them at full price. {money(l.repaid)} USDC repaid. Bad debt: {l.badDebt > 0 ? money(l.badDebt) : "0"}.</span>
            <Hash value={tx} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** One small loan on our demo market, for the visitor to break. */
export function LoanDemo() {
  const terms = useTerms();
  return (
    <Panel className="sm:!p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 id="demo" className="display scroll-mt-28 text-[clamp(28px,3vw,38px)]">Let a loan go bad</h2>
        <Badge tone="busy">Demo market, test money</Badge>
      </div>
      <p className="max-w-[62ch] pt-2 text-[15px] text-muted">Ebb does not lend. This small market is ours, only to show what a lender can do with Ebb. The page makes a test account for you, so you need no wallet.</p>
      <p className="max-w-[62ch] pt-2 text-[15px]"><span className="font-medium">You play both sides: first the borrower, then the lender.</span>{terms && ` This demo uses BENJI, but the same contract takes every fund in the app. It accepts at most ${terms.maxDiscountBps / 100}% off.`}</p>
      <TryIt terms={terms} />
    </Panel>
  );
}

const lawsOf = (terms?: LendTerms) => [
  { title: "Only a bad loan", body: "While the debt is within its limit, the contract refuses to sell. After that, anybody may ask for the sale." },
  { title: "All or nothing", body: "Either every share is sold in one transaction, or nothing changes and the loan stays open." },
  { title: "Never far below the price", body: `Buyers who ask for more than ${terms ? `${terms.maxDiscountBps / 100}%` : "the market’s limit"} off do not count.` },
  { title: "The rest goes back", body: "What is left after the debt goes to the borrower in the same transaction." },
];

/** On the Proof page: the rules a liquidation keeps to, and the last ones that happened. */
export function LoanProof() {
  const terms = useTerms();
  return (
    <Panel className="sm:!p-8">
      <h2 id="lend" className="display scroll-mt-28 text-[clamp(28px,3vw,38px)]">When a loan goes bad</h2>
      <p className="max-w-[66ch] pt-2 text-[15px] text-muted">
        Our demo market sells the shares through Ebb, by four rules.{" "}
        <a href={links.lendTests} target="_blank" rel="noreferrer" className="relative text-link underline underline-offset-3 after:absolute after:-inset-y-3 after:inset-x-0">See the tests</a>{" "}or{" "}
        <Link href={links.lend} className="relative text-link underline underline-offset-3 after:absolute after:-inset-y-3 after:inset-x-0">try a loan yourself</Link>
      </p>
      <ul className="grid gap-x-8 gap-y-6 py-7 sm:grid-cols-2 lg:grid-cols-4">
        {lawsOf(terms).map((l) => (
          <li key={l.title} className="border-t border-line pt-3">
            <h3 className="text-[16px] font-medium">{l.title}</h3>
            <p className="pt-1 text-[14px] leading-[1.5] text-muted">{l.body}</p>
          </li>
        ))}
      </ul>
      <Earlier />
    </Panel>
  );
}
