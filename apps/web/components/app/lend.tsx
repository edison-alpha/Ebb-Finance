"use client";

import { borrow, borrowLimit, type Depth, depth, type Ebb, EbbError, isHealthy, keySigner, type LendTerms, lendTerms, type Liquidation, liquidate, type Loan, loanOf, newSecret, owedAt, repay } from "@ebb/sdk";
import story from "@ebb/sdk/story.json";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { useRuns } from "@/components/app/robot";
import { Action, Badge, Hash, Panel, Segmented, Skeleton } from "@/components/app/ui";
import { money, pctText } from "@/lib/app/model";
import { client, sayError } from "@/lib/app/store";
import { useNow } from "@/lib/app/use-now";
import { links } from "@/lib/site";

const SHARES = 100;
/** Borrowing almost all of the limit leaves about a minute of interest before the loan is bad. */
const PART = 0.99;
const READ_EVERY = 15_000;
const LOAN_EVERY = 4_000;
/** The demo account and its open loan, kept in this browser. A new market starts empty. */
const KEPT = `ebb-lend-v1-${client.at.lend?.slice(0, 12)}`;
const sizes = ["10000", "50000", "250000"] as const;

type Kept = { secret?: string; loan?: string; tx?: string };
const load = (): Kept => {
  try {
    return JSON.parse(localStorage.getItem(KEPT) ?? "null") ?? {};
  } catch {
    return {};
  }
};

const whole = (n: number) => money(n, Number.isInteger(Math.round(n * 100) / 100) ? 0 : 2);

/** Shares per kind of buyer, and what trading firms ask off the full price on average, in basis points. The contract answers in USDC. */
function split(d: Depth) {
  const people = d.atNav / d.nav;
  const firms = d.sellable - people;
  return { people, firms, left: d.shares - d.sellable, off: firms > 0.005 ? Math.max(0, (1 - d.discounted / (firms * d.nav)) * 10_000) : 0 };
}

/** What the contract says some shares would fetch at this moment. */
function ExitDepth({ terms }: { terms?: LendTerms }) {
  const [size, setSize] = useState<(typeof sizes)[number]>("10000");
  const [read, setRead] = useState<{ size: string; depth?: Depth; failed?: boolean }>({ size: "" });
  const most = terms?.maxDiscountBps;
  useEffect(() => {
    if (most === undefined) return;
    let here = true;
    const ask = () => {
      if (document.visibilityState !== "visible") return;
      depth(client, Number(size), most).then(
        (d) => here && setRead({ size, depth: d }),
        () => here && setRead((old) => (old.size === size ? { ...old, failed: true } : { size, failed: true })),
      );
    };
    ask();
    const id = setInterval(ask, READ_EVERY);
    return () => {
      here = false;
      clearInterval(id);
    };
  }, [size, most]);
  const d = read.size === size ? read.depth : undefined;
  const s = d && split(d);
  const parts = s ? [
    { of: s.people, color: "bg-mint", text: "to people who want in, at full price" },
    { of: s.firms, color: "bg-brand", text: `to trading firms, ${pctText(s.off)} off` },
    { of: s.left, color: "bg-raised", text: "with no buyer right now" },
  ].filter((p) => p.of >= 0.01) : [];

  return (
    <section className="flex flex-col">
      <h3 className="text-[17px] font-medium">What the shares would fetch now</h3>
      <p className="pb-4 text-[14px] text-muted">A lender can ask this before it lends. Read from the contract every 15 seconds.</p>
      <Segmented label="How many BENJI" value={size} onChange={setSize} options={sizes.map((value) => ({ value, label: money(Number(value), 0) }))} />
      <div className="pt-5" aria-live="polite">
        {d ? (
          <>
            <p className="text-[17px] leading-snug">Selling {money(d.shares, 0)} BENJI right now:</p>
            <div aria-hidden className="mt-3 flex h-3 gap-0.5 overflow-hidden rounded-full">
              {parts.map((p) => <span key={p.text} className={p.color} style={{ flex: `${p.of} 0 4px` }} />)}
            </div>
            <ul className="pt-3">
              {parts.map((p) => (
                <li key={p.text} className="grid grid-cols-[10px_84px_minmax(0,1fr)] items-baseline gap-x-2.5 py-1.5 text-[15px]">
                  <span aria-hidden className={`size-2.5 rounded-full ${p.color}`} />
                  <span className="tabular font-medium">{whole(p.of)}</span>
                  <span className="text-muted">{p.text}</span>
                </li>
              ))}
            </ul>
            <p className="pt-2 text-[14px] text-muted">Nothing more than {(most! / 100).toLocaleString("en-US")}% off counts here. Orders are promises: a buyer can still cancel.{read.failed && " We could not read it again just now, so this is the last answer."}</p>
          </>
        ) : read.failed && read.size === size ? (
          <p role="alert" className="text-[15px] text-bad">We could not read it from the contract. We keep trying.</p>
        ) : (
          <Skeleton className="h-[150px] w-full" />
        )}
      </div>
      <a href={`${links.docs}#how-lenders-use-this`} target="_blank" rel="noreferrer" className="mt-auto inline-flex min-h-11 items-center self-start pt-3 text-[14px] font-medium text-link hover:underline">How lenders use this</a>
    </section>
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
  return `Sold ${whole(l.shares)} BENJI through Ebb. ${buyers} ${debt} ${money(l.toOwner)} USDC went back to the borrower. Bad debt: ${l.badDebt > 0 ? `${money(l.badDebt)} USDC` : "0"}.`;
}

type Ended = { text: string; tx?: string; good: boolean };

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
    finish({ text: outcome(sent.value), tx: sent.hash, good: sent.value.badDebt === 0 });
  });
  const payBack = () => run("Paying it back…", async () => {
    // It still grows until the network settles this. What is left over comes back at once.
    const sent = await repay(client, me(), id!, owedAt(loan!, terms!, Date.now()) * 1.05);
    finish({ text: `You paid ${money(sent.value)} USDC, and the ${SHARES} BENJI are yours again.`, tx: sent.hash, good: true });
  });

  const debt = loan && terms && now ? owedAt(loan, terms, now) : undefined;
  const room = debt !== undefined && limit ? limit - debt : undefined;
  const seconds = room !== undefined && loan && terms ? Math.ceil((room / (loan.debt * terms.rate)) * 60) : 0;

  let body: ReactNode;
  if (!terms || !kept || (limit === undefined && !ended)) body = <Skeleton className="h-[210px] w-full" />;
  else if (ended) {
    body = (
      <>
        <div role="status">
          <Badge tone={ended.good ? "good" : "warn"}>{ended.good ? "Loan closed" : "Closed with bad debt"}</Badge>
          <p className="pt-3 text-[16px] leading-[1.55]">{ended.text}</p>
          {ended.tx && <p className="pt-3 text-[14px] text-muted">On the public record: <Hash value={ended.tx} /></p>}
        </div>
        <Action tone="paper" onClick={() => setEnded(undefined)} className="mt-auto w-full">Try another loan</Action>
      </>
    );
  } else if (loan && debt !== undefined) {
    body = (
      <>
        <div>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="text-[14px] text-muted">Debt</p>
            <Badge tone={healthy ? "good" : "warn"}>{healthy ? "Within its limit" : "Over its limit"}</Badge>
          </div>
          <p className="tabular text-[clamp(34px,4vw,46px)] font-light leading-tight tracking-[-0.04em]">{money(debt, 3)} <span className="text-[18px] tracking-normal text-muted">USDC</span></p>
          <p className="text-[13px] text-muted">DEMO rate, {(terms.rate * 100).toLocaleString("en-US")}% a minute</p>
          <p className="pt-4 text-[15px]">
            {healthy
              ? <>The limit is <span className="tabular">{money(limit!)}</span> USDC. {seconds > 0 ? <>The debt passes it in about <span className="tabular whitespace-nowrap">{seconds} seconds</span>.</> : "The debt has just passed it. The contract is about to say so."}</>
              : <>The debt is over the limit of <span className="tabular">{money(limit!)}</span> USDC. Anybody may now have the {SHARES} BENJI sold.</>}
          </p>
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
    <section className="flex flex-col rounded-[22px] bg-paper p-5 sm:p-6">
      <h3 className="text-[17px] font-medium">Try it</h3>
      <p className="pb-4 text-[14px] text-muted">With a test account that this page makes for you. No wallet needed.</p>
      <div className="flex min-h-[280px] flex-1 flex-col gap-5">{body}</div>
      {/* It keeps its line, so the buttons above it do not move. */}
      <p role="status" className={`min-h-6 pt-3 text-[14px] ${error ? "text-bad" : "text-muted"}`}>{busy ?? error}</p>
    </section>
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
            <span className="tabular">{whole(l.shares)} BENJI sold, {l.shares - l.atNav < 0.005 ? "all" : whole(l.atNav)} of them at full price. {money(l.repaid)} USDC repaid. Bad debt: {l.badDebt > 0 ? money(l.badDebt) : "0"}.</span>
            <Hash value={tx} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** How a lender would use Ebb, on a demo market of our own. */
export function Lend() {
  const [terms, setTerms] = useState<LendTerms>();
  useEffect(() => {
    let here = true;
    let timer: ReturnType<typeof setTimeout>;
    const read = () => lendTerms(client as Ebb).then((t) => here && setTerms(t), () => here && (timer = setTimeout(read, 5_000)));
    void read();
    return () => {
      here = false;
      clearTimeout(timer);
    };
  }, []);
  return (
    <Panel className="sm:!p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 id="lend" className="display scroll-mt-28 text-[clamp(28px,3vw,38px)]">Lend against it</h2>
        <Badge tone="busy">Demo market, test money</Badge>
      </div>
      <p className="max-w-[66ch] pt-2 text-[15px] text-muted">A lender takes fund shares as security. When the loan goes bad, on a Sunday too, it sells them through Ebb to people who want in, and gets its money back.</p>
      <div className="grid gap-8 py-7 lg:grid-cols-2 lg:gap-12">
        <ExitDepth terms={terms} />
        <TryIt terms={terms} />
      </div>
      <Earlier />
    </Panel>
  );
}
