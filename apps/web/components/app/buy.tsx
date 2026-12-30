"use client";

import Link from "next/link";
import { useState } from "react";
import { Book, Orders } from "@/components/app/book";
import { OpenAccount } from "@/components/app/open-account";
import { FundPicker, UsdcOn } from "@/components/app/token";
import { Flip, OpenFor, OutBox, TradeCard, type Trading, Way } from "@/components/app/trade-side";
import { Action, AmountField, More, Notice, Panel, Segmented } from "@/components/app/ui";
import { day, MIN_ORDER, money, openButton, pctText, type Trade, waitDays } from "@/lib/app/model";
import { useAct, useEbb, waitingFor } from "@/lib/app/store";
import { useNow } from "@/lib/app/use-now";
import { NAV } from "@/lib/site";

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
          All redeemed. <Link href="/claims" className="relative text-brand underline underline-offset-3 after:absolute after:-inset-x-1 after:-inset-y-3">See them in Activity</Link>
        </p>
      ) : (
        <>
          <p className="pt-1 text-[14px] text-muted">Keep them and earn what the fund earns, or redeem them: the fund itself takes them back and pays you the full price. Our test fund pays at once. A real one takes about a business day.</p>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 pt-5">
            <p className="tabular">
              <span className="block text-[28px] leading-tight tracking-[-0.03em]">{money(shares)} {code}</span>
              <span className="text-[14px] text-muted">
                Paid {money(paid)} USDC{several ? `, in ${open.length} purchases` : ` on ${day(open[0].createdAt)}`}
                {more >= 0.01 && `, worth ${money(more)} more at full price`}
              </span>
            </p>
            {button("all", shares, several ? "Redeem all" : "Redeem at the fund")}
          </div>
          {gone(shares) && <p className="pt-3 text-[14px] text-muted">You have sold some of these since.{several && " Open the list to redeem the ones you still hold."}</p>}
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
                      {button(t.id, t.shares, "Redeem")}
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

/** The buying side of the Trade page. */
export function Buy({ t }: { t: Trading }) {
  const ebb = useEbb();
  const { code } = ebb.fund;
  const now = useNow();
  const [mode, setMode] = useState<"nav" | "tide">("nav");
  const [base, setBase] = useState<"1" | "3" | "5">("1");
  const { text, setText, days } = t;
  const [done, setDone] = useState("");
  const act = useAct();
  const trading = ebb.connected && !ebb.empty && !ebb.opening;

  const wait = now === null ? 1 : waitDays(now);
  const bps = mode === "nav" ? 0 : Number(base);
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
      const { shares, usdc, waiting } = await ebb.placeBid(amount, bps, 0, days);
      const bought = shares > 0 ? `You bought ${money(shares)} ${code} for ${money(usdc)} USDC. ` : "";
      setText("");
      setDone(bought + (waiting > 0 ? `Your order for ${money(waiting)} USDC is open. The money has not left your wallet.` : ""));
    });

  return (
    <TradeCard
      t={t}
      below={
        <>
          <Orders wait={wait} />
          {bought.length > 0 && <Bought key={code} trades={bought} />}
        </>
      }
    >
      <div className="flex flex-col gap-1.5">
        <AmountField id="usdc" label="You spend" value={text} onChange={change} invalid={!!error} token={<UsdcOn chain="stellar" />} balance={ebb.connected ? ebb.usdc : undefined} />
        <Flip t={t} />
        <OutBox label="You get once someone sells" amount={gets} dim={gets === "0"} token={<FundPicker />} />
      </div>

      {error && <Notice tone="bad">{error}</Notice>}

      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="sr-only">Your price</legend>
        <Way name="price" checked={mode === "nav"} onPick={() => { setMode("nav"); setDone(""); }} title="Pay full price" body="Your order goes first" />
        <Way name="price" checked={mode === "tide"} onPick={() => { setMode("tide"); setDone(""); }} title="Ask for a discount" body={mode === "tide" ? `${pctText(bps)} off, goes later` : "Your order goes later"} />
      </fieldset>
      {mode === "tide" && <Segmented label="Discount you ask for" value={base} onChange={setBase} options={[{ value: "1", label: "0.01%" }, { value: "3", label: "0.03%" }, { value: "5", label: "0.05%" }]} />}

      <div className="px-1">
        <More label={`Who is buying ${code}`}>
          <p className="pb-4 text-[14px] text-muted">The next seller sells to the top of this list first. Your order joins it.</p>
          <Book wait={wait} />
        </More>
      </div>

      {trading ? (
        <Action className="!min-h-[54px] !text-[16px]" aria-busy={act.busy} disabled={act.busy || !amount || !!error} onClick={submit}>
          {act.busy ? waitingFor(ebb.wallet) : !amount ? "Enter an amount" : "Place buy order"}
        </Action>
      ) : (
        <OpenAccount to=" to buy" className={openButton} />
      )}
      {act.error ? (
        <Notice tone="bad">{act.error}</Notice>
      ) : done ? (
        <Notice tone="good">{done}</Notice>
      ) : (
        <p className="pb-1 text-center text-[13px] text-muted">
          {trading ? <>Your order <OpenFor t={t} />. You pay only when someone sells.</> : "Opens in a few seconds, no wallet needed."}
        </p>
      )}
    </TradeCard>
  );
}
