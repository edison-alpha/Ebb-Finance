"use client";

import { type Attempt, arrivalUrl, attempt, attempts, codeHashes, type EbbError, lastReport, type NetworkId, networks, type PassedOver, payoutReserve, tryPastFrozen } from "@ebb/sdk";
import story from "@ebb/sdk/story.json";
import { CheckIcon } from "@moebicon/pro/icons/check";
import { CopyIcon } from "@moebicon/pro/icons/copy";
import { type ReactNode, useEffect, useState } from "react";
import { Action, Badge, Hash, Panel } from "@/components/app/ui";
import { ChainIcon } from "@/components/icons/brand";
import { ProofTabs } from "@/components/app/proof-tabs";
import { LoanProof } from "@/components/app/lend";
import { Robot, useRuns } from "@/components/app/robot";
import { TideRim } from "@/components/motion/tide-edge";
import { client, sayError, serverHealth } from "@/lib/app/store";
import { money, priceText } from "@/lib/app/model";
import { useNow } from "@/lib/app/use-now";
import { links } from "@/lib/site";

// One sale, line by line. Each line is a rule: the way it should be, and the way to spoil it.
type Kind = Attempt | "frozenBuyer";
const lines: { kind: Kind; label: string; good: string; bad: string }[] = [
  { kind: "oldPrice", label: "Fund price", good: "From the last closing", bad: "Ten days old" },
  { kind: "notApproved", label: "Seller", good: "Approved by the fund", bad: "Never approved" },
  { kind: "expiredQuote", label: "Quote", good: "Good for 60 seconds", bad: "Ran out 15 seconds ago" },
  { kind: "belowMinimum", label: "Seller must get", good: "What the quote says", bad: "101 USDC for 100 BENJI" },
  { kind: "tooMuch", label: "Amount", good: "100 BENJI", bad: "5,000,000 BENJI" },
  { kind: "keepsMoney", label: "Left inside Ebb", good: "Nothing", bad: "Some of the shares" },
  // The only one that must not stop the sale.
  { kind: "frozenBuyer", label: "Buyer", good: "Not frozen by the fund", bad: "Frozen by the fund" },
];
const recorded: Partial<Record<string, string>> = Object.fromEntries(story.refused.map((r) => [r.kind, r.tx]));
const { contracts: at, tokens, lab, funds, payout, lend } = client.at;
/** Our own test on 31 December 2026: six sales of 500 shares, each paid out on another network. */
const arrivals: [NetworkId, string][] = [
  ["base", "0x53bbb94250f65322eb67e5179d68a58fc1f40db43481b43dcb1a447de732307c"],
  ["ethereum", "0xcc0283e90b01cc6a6de00ea64f54a6c0606b2943d791e5ae94d088f2b6edd04e"],
  ["arbitrum", "0xd3833518275bd6d913c032b6745dd56a96fa9916f67973a5624d5265fbd7bae7"],
  ["optimism", "0xd1ef276698960ae6edc76ed71ad2706f30891fb98a12cbc060a3c8cd2fa9b0d2"],
  ["polygon", "0x4c2d92716c45a32aefcf4efe1a7534663a425189e74732706f89a20f9f0e2051"],
  ["avalanche", "0x7293186da022389811df8dd8858bcf0b9f66642dfc911d9a40948d6a403c8ceb"],
];

/** One order of our own on 31 December 2026, paid in two parts. */
const split = [
  { who: "A buyer in line", shares: 4_000, usdc: 3_999.6, tx: "701fbf5058814089065e20b615ae4ad01710c4cfaafc2daf918ebb93946c0958" },
  { who: "The fund, 75 seconds later", shares: 1_000, usdc: 1_000, tx: "f94764ec62be3df70124af0357eb412b2d164c5fc2778697a6dc5916ca765b13" },
];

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
const readCode = () => codeHashes(client, [at.book, at.guard, at.issuer, at.funds, lab.leakyFund, ...(payout ? [payout.desk] : []), ...(lend ? [lend] : [])]);
/** A fund whose price moves, so there is something to see. */
const shown = client.in("USTRY");
const readReport = () => lastReport(shown);
const readReserve = () => payoutReserve(client);

/** What the live contract answered: a refusal, a sale past a frozen buyer, or that it could not be asked. */
type Answer = { refusal: EbbError } | { sold: PassedOver } | { failed: string };

/** A sale the visitor spoils, one line at a time. */
function BadSale() {
  const [tried, setTried] = useState<Partial<Record<Kind, Answer>>>({});
  const runs = useRuns();
  const [picked, setPicked] = useState(0);
  const [asking, setAsking] = useState(false);
  const line = lines[picked];
  const heldUp = (kind: Kind) => {
    const answer = tried[kind];
    return !!answer && !("failed" in answer);
  };
  const answer = tried[line.kind];
  const refusal = answer && "refusal" in answer ? answer.refusal : null;
  const sold = answer && "sold" in answer ? answer.sold : null;
  const held = lines.filter((l) => heldUp(l.kind)).length;
  const next = lines.findIndex((l) => !heldUp(l.kind));
  const tx = recorded[line.kind];
  const byRobot = Array.isArray(runs) ? runs.flatMap((r) => r.steps).find((s) => s.passedOver && s.tx)?.tx : undefined;

  const send = async () => {
    setAsking(true);
    let got: Answer;
    try {
      if (line.kind === "frozenBuyer") got = { sold: await tryPastFrozen(client) };
      else {
        const refused = await attempt(client, line.kind);
        // Another rule can stop the sale first. That says nothing about this one.
        got = refused.code === attempts[line.kind] ? { refusal: refused } : { failed: refused.code ? `The contract refused this sale, but for another reason (${refused.reason}). This rule cannot be tried right now.` : refused.message };
      }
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
          <p className="max-w-[36ch] pt-4 text-[16px] leading-[1.5] text-white/85">Every line on this slip is a rule. Spoil one, and the live contract has to refuse the sale, or find another buyer. No wallet needed.</p>
          <div className="mt-auto pt-6 lg:pt-10">
            <p aria-live="polite" className="tabular text-[clamp(40px,4.4vw,56px)] font-light leading-none tracking-[-0.04em]">{held} of {lines.length}</p>
            <p className="pt-2 text-[15px] text-white/85">{held === lines.length ? "rules held. You could not break it." : held ? "rules tried, and all of them held" : "rules tried so far"}</p>
          </div>
        </header>

        <div className="overflow-hidden rounded-[22px] bg-card text-text">
          <div className="flex items-baseline justify-between gap-4 px-5 pb-2 pt-5">
            <h2 className="text-[17px] font-medium">Sale slip</h2>
            <p className="text-[13px] text-muted">Pick a line to spoil</p>
          </div>
          <fieldset disabled={asking}>
            <legend className="sr-only">Which line to spoil</legend>
            {lines.map((l, i) => {
              const on = i === picked;
              const no = heldUp(l.kind);
              return (
                <label key={l.kind} className={`grid min-h-[52px] cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 border-t border-line px-5 py-2 transition-colors sm:grid-cols-[136px_minmax(0,1fr)_auto] has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-link ${on ? "bg-warn-soft" : "hover:bg-paper"}`}>
                  <input type="radio" name="line" checked={on} onChange={() => setPicked(i)} className="sr-only" />
                  <span className="text-[13px] text-muted max-sm:col-span-2">{l.label}</span>
                  <span className="text-[15px] leading-snug">
                    {on ? <><s className="text-muted decoration-bad">{l.good}</s> <span className="whitespace-nowrap font-medium text-bad">{l.bad}</span></> : l.good}
                  </span>
                  <span className={`tabular flex items-center gap-1 text-[13px] font-medium text-good ${no ? "" : "invisible"}`}><CheckIcon size={14} /> Held</span>
                </label>
              );
            })}
          </fieldset>
          <div className="flex min-h-[176px] flex-col justify-between gap-3 border-t border-line p-5">
            <div aria-live="polite" className="text-[14px]">
              {refusal ? (
                <>
                  <p className="text-[17px] font-medium text-bad">Refused</p>
                  <p>{refusal.message}</p>
                  <p className="flex flex-wrap gap-x-2 pt-1 text-[13px] text-muted">
                    <span>Error {refusal.code}, {refusal.reason}.</span>
                    {tx && <span>We once sent it for real too: <Hash value={tx} /></span>}
                  </p>
                </>
              ) : sold ? (
                <>
                  <p className="text-[17px] font-medium text-good">Still sold</p>
                  <p>The fund froze one buyer. Ebb passed over them and sold to the next one. Nobody’s money was stuck, because Ebb holds nothing.</p>
                  <p className="pt-1 text-[13px] text-muted">{byRobot ? "The robot sold past them for real too: " : "We once sold past them for real too: "}<Hash value={byRobot ?? story.passedOver} /></p>
                </>
              ) : answer && "failed" in answer ? (
                <p role="alert" className="text-bad">{answer.failed}</p>
              ) : (
                <p className="text-muted">{asking ? "The contract on Stellar is checking your sale…" : "This asks the real contract on Stellar’s test network. Nothing is signed, and no money moves."}</p>
              )}
            </div>
            {!refusal && !sold ? (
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
      {copied ? <CheckIcon size={15} className="text-good" /> : <CopyIcon size={15} />}
    </button>
  );
}

/** One thing Ebb is made of, with its address when it is a contract. */
function Piece({ name, id, hash, wide, children }: { name: string; id?: string; hash?: string; /** Takes two columns, for a long list. */ wide?: boolean; children: ReactNode }) {
  return (
    <li className={`flex flex-col border-t border-white/15 pt-3 ${wide ? "sm:col-span-2" : ""}`}>
      <h3 className="text-[16px] font-medium">{name}</h3>
      <p className="text-[14px] text-muted">{children}</p>
      {id && (
        <div className="mt-auto pt-2 font-mono text-[13px]">
          <span className="flex items-center gap-1">
            <a href={client.contractUrl(id)} target="_blank" rel="noreferrer" aria-label={`Open ${name} on the public explorer`} className="relative text-link underline underline-offset-3 after:absolute after:-inset-x-1 after:-inset-y-3">{short(id)}</a>
            <Copy value={id} name={name} />
          </span>
          {hash && <span className="block text-[12px] text-muted">code {hash}</span>}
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
      The figures are real, the signers are not: these are test keys of our own, not independent sources. {report.tx ? `${signed.length} of ${report.reporters.length} signed` : "They signed"} {shown.fund.code} at {priceText(report.nav)}{now ? `, the price of ${age(report.asOf, now)} ago` : ""}.
      {report.tx && <span className="block pt-3"><Hash value={report.tx} /></span>}
    </>
  );
}

/** What is left for payouts on other networks, read from the token itself. */
function Reserve() {
  const { value, failed } = useLoaded(readReserve);
  return (
    <span className="tabular block pt-2">
      {value === undefined ? (failed ? "We could not read its reserve." : "Reading its reserve…") : <>Its reserve holds <span className="font-medium text-text">{money(value, 0)} USDC</span> right now.</>}
    </span>
  );
}

/** What is real stands above the water. What we made up lies under it. */
function Waterline() {
  const { value: code, failed } = useLoaded(readCode);
  const hash = (id: string) => (code ? (code[id] ? short(code[id]) : undefined) : failed ? "not available" : "…");
  const list = "grid gap-x-8 gap-y-7 sm:grid-cols-2";
  return (
    <section id="contracts" className="scroll-mt-28 overflow-hidden rounded-card border border-line bg-card">
      <div className="px-5 pb-6 pt-6 sm:px-8 sm:pt-8">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-6">
          <h2 className="display text-[clamp(28px,3vw,38px)]">Above the water, it is real</h2>
          <ServerState />
        </div>
        <ul className={`${list} lg:grid-cols-4`}>
          <Piece name="ebb_book" id={at.book} hash={hash(at.book)}>The contract that lines up buyers and swaps both sides in one step.</Piece>
          <Piece name="nav_guard" id={at.guard} hash={hash(at.guard)}>The contract that checks a fund’s price before every sale. Each price source signs twice, and the second signature (ML-DSA-65) is made to withstand quantum computers.</Piece>
          {payout && (
            <Piece name="payout_desk" id={payout.desk} hash={hash(payout.desk)}>
              The contract that sells and pays out on another network in one step, through CCTP, Circle’s own bridge.
              <Reserve />
              <span className="block pt-2">See our tests arrive:</span>
              <span className="flex flex-wrap gap-x-4 pt-1">
                {arrivals.map(([network, hash]) => (
                  <a key={network} href={arrivalUrl(network, hash)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-[14px] text-link underline underline-offset-3"><ChainIcon name={network} size={16} />{networks[network].name}</a>
                ))}
              </span>
            </Piece>
          )}
          <Piece name="Every sale and order">
            A public transaction that anyone can open. Here is one:
            <span className="block pt-3"><Hash value={story.steps[1].tx} /></span>
          </Piece>
        </ul>
      </div>
      {/* The waterline between what is real and what we made up. */}
      <div className="relative h-11 overflow-hidden sm:h-16">
        <TideRim calm color="var(--color-paper)" className="h-full" />
      </div>
      <div className="-mt-px bg-paper px-5 pb-7 pt-4 sm:px-8 sm:pb-9">
        <h2 className="display pb-6 text-[clamp(28px,3vw,38px)]">Under it, we made it up</h2>
        <ul className={`${list} lg:grid-cols-3`}>
          <Piece name="mock_issuer" id={at.issuer} hash={hash(at.issuer)}>Plays the company behind our BENJI. It pays at once and at any hour. A real one takes about a business day, and it would have to let Ebb hand shares back.</Piece>
          <Piece name="mock_funds" id={at.funds} hash={hash(at.funds)}>Plays the companies behind the other {funds.length - 1} funds.</Piece>
          <Piece name="USDC" id={tokens.usdc}>Our own test dollars, not Circle’s. Worth nothing. For other networks, payout_desk swaps them one for one for Circle’s test USDC.</Piece>
          <Piece wide name={`The ${funds.length} funds`}>
            Our own copies of real funds, at the real price of a share. The real issuers have no part in them:
            <span className="flex flex-wrap gap-x-4 pt-1">
              {funds.map((f) => (
                <a key={f.code} href={client.contractUrl(f.token)} target="_blank" rel="noreferrer" aria-label={`Open ${f.code} on the public explorer`} className="inline-flex min-h-11 items-center font-mono text-[13px] text-link underline underline-offset-3">{f.code}</a>
              ))}
            </span>
          </Piece>
          <Piece name="The funds’ prices"><PriceSigners /></Piece>
          <Piece name="leaky_fund" id={lab.leakyFund} hash={hash(lab.leakyFund)}>Broken on purpose, for the sixth line of the slip above.</Piece>
          {lab.frozen && <Piece name="The fund that froze a buyer" id={lab.frozen.fund}>For the last line of the slip. Its first buyer is a test account that we froze on purpose. The funds on the other pages can freeze a wallet, but do not take shares back from one yet.</Piece>}
          {lend && <Piece name="lend_demo (DEMO)" id={lend} hash={hash(lend)}>A small lending market of our own, to show how a lender could use Ebb. The USDC it lends and its interest rate are made up.</Piece>}
          <Piece name="The first buyers">The investors and trading firms in line are our own test accounts.</Piece>
          <Piece name="The approval">Everyone who opens an account gets it, with no identity check.</Piece>
          <Piece name="An audit">There has been none yet. Do not trust this with real money.</Piece>
        </ul>
      </div>
    </section>
  );
}

/** Where the second and the third part of the run begin. How many steps come before depends on who was in line. */
const [back, alone] = ["They place an order to buy", "They offer 5,000 to buyers"].map((title) => story.steps.findIndex((s) => s.title.startsWith(title)));
const tides = [
  { title: "The tide goes out", body: "Someone needs cash, so they sell.", steps: story.steps.slice(0, back), from: 1 },
  { title: "The tide comes back in", body: "They want to invest again, so they place a buy order. It is filled once someone else sells.", steps: story.steps.slice(back, alone), from: back + 1 },
  { title: "Nobody comes at all", body: "They sell again, and this time no buyer turns up. At the set time the fund pays, without another signature.", steps: story.steps.slice(alone), from: alone + 1 },
];

const ranOn = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" }).format(new Date(story.at));
/** One account's whole story, out and back, in transactions anyone can open. */
const FullRun = () => (
  <Panel className="sm:!p-8">
    <h2 className="display text-[clamp(28px,3vw,38px)]">One seller, out and back again</h2>
    <p className="pt-2 text-[15px] text-muted">We ran this on {ranOn}. Open any step to see it on the public record.</p>
    <div className="grid gap-x-12 gap-y-8 pt-7 lg:grid-cols-2 lg:[&>:last-child]:col-span-2">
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

/** What happens when there are not enough buyers, in two transactions. */
const TwoPayers = () => (
  <Panel className="sm:!p-8">
    <h2 className="display text-[clamp(28px,3vw,38px)]">One order, two payers</h2>
    <p className="max-w-[66ch] pt-2 text-[15px] text-muted">On 31 December 2026 a test seller offered 5,000 BENJI at the full price. A buyer took what they could, and the fund paid for the rest.</p>
    <ol className="pt-6">
      {split.map((p) => (
        <li key={p.tx} className="grid gap-x-6 gap-y-1 border-t border-line py-3 text-[15px] sm:grid-cols-[minmax(0,1fr)_130px_150px_auto] sm:items-baseline">
          <span>{p.who}</span>
          <span className="tabular text-muted sm:text-right">{money(p.shares, 0)} shares</span>
          <span className="tabular font-medium sm:text-right">{money(p.usdc)} USDC</span>
          <Hash value={p.tx} />
        </li>
      ))}
    </ol>
    <p className="tabular border-t border-line pt-3 text-[15px]">The seller received <span className="font-medium">{money(split[0].usdc + split[1].usdc)} USDC</span>. Ebb’s fee of 0.40 USDC came out of the buyer’s part only.</p>
    <p className="max-w-[66ch] pt-3 text-[14px] text-muted">Our test fund pays at once. A real one would take about a business day, would have to approve Ebb first, and could refuse. Until it pays, the shares stay with the seller.</p>
  </Panel>
);

/** The two questions a fund manager would ask first. */
const RealFund = () => (
  <Panel className="sm:!p-8">
    <h2 id="real-fund" className="display scroll-mt-28 text-[clamp(28px,3vw,38px)]">With a real fund</h2>
    <p className="max-w-[66ch] pt-2 text-[15px] text-muted">This part is a design, not something we have today. No issuer has agreed to it yet.</p>
    <div className="grid gap-x-12 gap-y-7 pt-6 text-[15px] leading-[1.55] lg:grid-cols-2">
      <section>
        <h3 className="pb-2 text-[17px] font-medium">Who pays when no buyer comes?</h3>
        <p>The fund itself, through its normal redemption. The issuer or its transfer agent would have to approve Ebb’s contract as a holder that may hand shares back for the seller. The time in the app would then follow the fund’s own schedule, usually the next business day. Our test fund pays at once.</p>
        <p className="pt-3 text-muted">
          Finding the other side is left to others. The prospectus says: “…neither the Fund nor its transfer agent will play any role in connecting transferors and transferees.”{" "}
          <a href={links.benjiProspectus} target="_blank" rel="noreferrer" className="relative text-link underline underline-offset-3 after:absolute after:-inset-y-3 after:inset-x-0">BENJI prospectus, 1 August 2026</a>
        </p>
      </section>
      <section>
        <h3 className="pb-2 text-[17px] font-medium">Who fills the reserve for other networks?</h3>
        <p>Nobody, because there would be none. Buyers would pay in Circle’s own USDC, so the money from the sale is what gets burned and sent on. The reserve exists only on testnet, where buyers pay in our own test dollars and Circle’s bridge does not take those.</p>
      </section>
    </div>
  </Panel>
);

export default function ProofPage() {
  return (
    <div className="flex w-full flex-col gap-5">
      <ProofTabs />
      <BadSale />
      <Robot />
      <TwoPayers />
      {lend && <LoanProof />}
      <Waterline />
      <RealFund />
      <FullRun />
    </div>
  );
}
