"use client";

import { ArrowDownIcon } from "@moebicon/pro/icons/arrow-down";
import Link from "next/link";
import { useState } from "react";
import { Book, Ebbing, Orders } from "@/components/app/book";
import { FundPicker } from "@/components/app/funds";
import { OpenAccount } from "@/components/app/open-account";
import { Action, AmountField, amountSize, Choice, More, Notice, Page, Panel, Quick, Segmented, TokenTag } from "@/components/app/ui";
import { ChainIcon } from "@/components/icons/brand";
import { bidBps, day, MIN_ORDER, money, openButton, pctText, type Trade, waitDays } from "@/lib/app/model";
import { useAct, useEbb, waitingFor } from "@/lib/app/store";
import { useNow } from "@/lib/app/use-now";
import { NAV } from "@/lib/site";
import { demoLines } from "@ebb/sdk/funds";

/** Shares of this fund the visitor bought and still holds: one total, since every share is the same. */
function Bought({ trades }: { trades: Trade[] }) {
  const ebb = useEbb();
  const { code } = ebb.fund;
  const act = useAct();
  const [doing, setDoing] = useState("");
  const open = trades.filter((t) => !t.redeemed);
  const shares = open.reduce((n, t) => n + t.shares, 0);
  const paid = open.reduce((n, t) => n + t.usdc, 0);
  const more = shares * NAV - paid;
  const several = open.length > 1;
  const gone = (amount: number) => amount > ebb.shares + 1e-6;
  const button = (id: string, amount: number, label: string) => (
    <Action tone="paper" disabled={act.busy || gone(amount)} onClick={() => { setDoing(id); void act.run(() => ebb.redeem(code, amount)); }} className="shrink-0 !min-h-11 !rounded-[13px] !px-4 !text-[14px]">
      {act.busy && doing === id ? waitingFor(ebb.wallet) : label}
    </Action>
  );
  return (
    <Panel>
      <h2 className="text-[17px] font-medium">{code} you bought</h2>
      {open.length === 0 ? (
        <p className="pt-1 text-[14px] text-muted">
          All cashed in. <Link href="/claims" className="relative text-brand underline underline-offset-3 after:absolute after:-inset-x-1 after:-inset-y-3">See them in Activity</Link>
        </p>
      ) : (
        <>
          <p className="pt-1 text-[14px] text-muted">Keep them and earn what the fund earns, or cash them in at the fund for the full price. Our stand-in fund pays at once. A real one takes about a business day.</p>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 pt-5">
            <p className="tabular">
              <span className="block text-[28px] leading-tight tracking-[-0.03em]">{money(shares)} {code}</span>
              <span className="text-[14px] text-muted">
                Paid {money(paid)} USDC{several ? `, in ${open.length} purchases` : ` on ${day(open[0].createdAt)}`}
                {more >= 0.01 && `, worth ${money(more)} more at full price`}
              </span>
            </p>
            {button("all", shares, several ? "Cash in all" : "Cash in")}
          </div>
          {gone(shares) && <p className="pt-3 text-[14px] text-muted">You have sold some of these since.{several && " Open the list to cash in the ones you still hold."}</p>}
          {several && (
            <div className="mt-4 border-t border-line pt-1.5">
              {/* The list reaches into the card's margin, so its scrollbar sits beside the buttons. */}
              <div className="-mr-3 [&_summary]:pr-3">
              <More label="Show each purchase">
                <ul tabIndex={0} aria-label="Your purchases" data-lenis-prevent className="scroller max-h-[296px] divide-y divide-line overflow-y-auto overscroll-contain pr-0.5">
                  {open.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-3 py-2.5">
                      <span className="tabular text-[14px]">
                        <span className="font-medium">{money(t.shares)} {code}</span>
                        <span className="block text-[13px] text-muted">Paid {money(t.usdc)} on {day(t.createdAt)}</span>
                      </span>
                      {button(t.id, t.shares, "Cash in")}
                    </li>
                  ))}
                </ul>
              </More>
              </div>
            </div>
          )}
        </>
      )}
      {act.error && <div className="pt-4"><Notice tone="bad">{act.error}</Notice></div>}
    </Panel>
  );
}

export default function BuyPage() {
  const ebb = useEbb();
  const { code, name } = ebb.fund;
  const now = useNow();
  const [mode, setMode] = useState<"nav" | "tide">("nav");
  const [base, setBase] = useState<"1" | "3" | "5">("1");
  const [rate, setRate] = useState<"0" | "300" | "500">("300");
  const [text, setText] = useState("");
  const [done, setDone] = useState("");
  const act = useAct();
  const trading = ebb.connected && !ebb.empty && !ebb.opening;

  const wait = now === null ? 1 : waitDays(now);
  const bid = mode === "nav" ? { base: 0, rate: 0 } : { base: Number(base), rate: Number(rate) };
  const bps = bidBps(bid, wait);
  const amount = Number(text) || 0;
  const error = !trading ? null : amount > ebb.usdc ? `You hold ${money(ebb.usdc)} USDC. Enter that or less.` : amount > 0 && amount < MIN_ORDER ? `The smallest order is ${MIN_ORDER} USDC.` : null;
  const gets = amount > 0 && !error ? money(amount / NAV / (1 - bps / 10_000)) : "0";
  const bought = ebb.connected ? ebb.trades.filter((t) => t.side === "buy" && t.fund === code) : [];

  const change = (raw: string) => {
    setText(raw);
    setDone("");
    act.clear();
  };
  const submit = () =>
    act.run(async () => {
      const { shares, usdc, waiting } = await ebb.placeBid(amount, bid.base, bid.rate);
      const bought = shares > 0 ? `You bought ${money(shares)} ${code} for ${money(usdc)} USDC. ` : "";
      setText("");
      setDone(bought + (waiting > 0 ? `You are in line with ${money(waiting)} USDC. It has not left your wallet.` : ""));
    });

  return (
    <Page
      title="Buy fund shares"
      body="Get in line, and buy from the next person who sells. No need to wait for the fund to open."
      aside={
        <Panel className="flex flex-col gap-5">
          <div>
            <h2 className="text-[17px] font-medium">The line for {code} right now</h2>
            <p className="pt-1 text-[14px] text-muted">The next seller sells to the top of this list first.</p>
          </div>
          <Book wait={wait} />
        </Panel>
      }
    >
      <Panel className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
        <AmountField
          id="usdc"
          label="You spend"
          value={text}
          onChange={change}
          invalid={!!error}
          token={<TokenTag><ChainIcon name="usdc" size={26} /> USDC</TokenTag>}
          foot={
            ebb.connected && (
              <>
                <span className="tabular">Balance {money(ebb.usdc)}</span>
                <Quick onClick={() => change(String(Math.floor(ebb.usdc * 100) / 100))}>Max</Quick>
              </>
            )
          }
        />
          <span aria-hidden className="relative z-10 -my-6 grid size-11 place-items-center self-center rounded-[15px] border-4 border-white bg-brand text-white">
            <ArrowDownIcon size={17} strokeWidth={2.4} />
          </span>
          <div className="rounded-[20px] bg-paper p-4 sm:p-5">
            <p className="text-[14px] text-muted">You get, once someone sells</p>
            <div className="mt-1 flex items-center justify-between gap-3">
              <span aria-live="polite" className={`tabular min-w-0 truncate ${amountSize(gets)} tracking-[-0.035em] ${gets === "0" ? "text-muted/50" : ""}`}>{gets}</span>
              <FundPicker />
            </div>
            <p className="tabular pt-1 text-[14px] text-muted">{name}: {demoLines[code].owns}</p>
          </div>
        </div>
        {error && <Notice tone="bad">{error}</Notice>}

        <fieldset className="flex flex-col gap-1">
          <legend className="sr-only">Your price</legend>
          <Choice name="price" checked={mode === "nav"} onPick={() => { setMode("nav"); setDone(""); }} title="Pay full price" body="You go first in line" />
          <Choice name="price" checked={mode === "tide"} onPick={() => { setMode("tide"); setDone(""); }} title="Ask for a discount" body="You go after the full-price buyers" value={mode === "tide" ? `${pctText(bps)} off` : undefined} />
        </fieldset>

        {mode === "tide" && (
          <div className="flex flex-col gap-4 rounded-[20px] border border-line p-4">
            <div className="flex flex-col gap-2">
              <span className="text-[14px] text-muted">Discount you always want</span>
              <Segmented label="Discount you always want" value={base} onChange={setBase} options={[{ value: "1", label: "0.01%" }, { value: "3", label: "0.03%" }, { value: "5", label: "0.05%" }]} />
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-[14px] text-muted">Extra for waiting until the fund pays</span>
              <Segmented label="Extra for waiting" value={rate} onChange={setRate} options={[{ value: "0", label: "None" }, { value: "300", label: "3% a year" }, { value: "500", label: "5% a year" }]} />
            </div>
            <Ebbing now={bps} atOpening={bidBps(bid, 1)} />
          </div>
        )}

        {trading ? (
          <Action className="!min-h-[54px] !text-[16px]" aria-busy={act.busy} disabled={act.busy || !amount || !!error} onClick={submit}>
            {act.busy ? waitingFor(ebb.wallet) : !amount ? "Enter an amount" : "Get in line to buy"}
          </Action>
        ) : (
          <OpenAccount to=" to buy" className={openButton} />
        )}
        {act.error ? (
          <Notice tone="bad">{act.error}</Notice>
        ) : done ? (
          <Notice tone="good">{done}</Notice>
        ) : (
          <p className="text-center text-[13px] text-muted">{trading ? "Your USDC stays in your wallet until someone sells to you. After that, the shares and their risk are yours." : "Opens in a few seconds, no wallet needed."}</p>
        )}
      </Panel>

      <Orders side="buy" wait={wait} />
      {bought.length > 0 && <Bought key={code} trades={bought} />}
    </Page>
  );
}
