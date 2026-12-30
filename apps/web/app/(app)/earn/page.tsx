"use client";

import { useState } from "react";
import { Book, Ebbing, Orders } from "@/components/app/book";
import { OpenAccount } from "@/components/app/open-account";
import { Action, AmountField, Choice, Notice, Page, Panel, Quick, Segmented, TokenTag } from "@/components/app/ui";
import { ChainIcon } from "@/components/icons/brand";
import { bidBps, day, MIN_ORDER, money, openButton, pctText, type Trade, waitDays } from "@/lib/app/model";
import { useAct, useEbb, waitingFor } from "@/lib/app/store";
import { useNow } from "@/lib/app/use-now";
import { NAV } from "@/lib/site";

/** Shares the visitor bought, and what the issuer pays for them. */
function Bought({ trades }: { trades: Trade[] }) {
  const ebb = useEbb();
  const act = useAct();
  const [doing, setDoing] = useState("");
  return (
    <Panel>
      <h2 className="text-[17px] font-medium">Shares you bought</h2>
      <p className="pt-1 text-[14px] text-muted">Keep them and earn what the fund earns, or cash them in at the fund for the full price. Our stand-in fund pays at once. A real one takes about a business day.</p>
      <ul className="divide-y divide-line">
        {trades.map((t) => (
          <li key={t.id} className="flex items-center justify-between gap-3 py-4 last:pb-0">
            <span className="tabular text-[15px]">
              <span className="font-medium">{money(t.shares)} LXF</span>
              <span className="block text-[14px] text-muted">
                Paid {money(t.usdc)} on {day(t.createdAt)}
                {t.shares * NAV - t.usdc >= 0.01 && `, worth ${money(t.shares * NAV - t.usdc)} more at full price`}
              </span>
            </span>
            {t.redeemed ? (
              <span className="shrink-0 text-[14px] text-[#06734f]">Cashed in</span>
            ) : (
              <Action tone="paper" disabled={act.busy || t.shares > ebb.lxf} onClick={() => { setDoing(t.id); void act.run(() => ebb.redeem(t)); }} className="shrink-0 !min-h-11 !rounded-[13px] !px-4 !text-[14px]">{act.busy && doing === t.id ? waitingFor(ebb.wallet) : "Cash in"}</Action>
            )}
          </li>
        ))}
      </ul>
      {act.error && <Notice tone="bad">{act.error}</Notice>}
    </Panel>
  );
}

export default function BuyPage() {
  const ebb = useEbb();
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
  const bought = ebb.connected ? ebb.trades.filter((t) => t.side === "buy") : [];

  const change = (raw: string) => {
    setText(raw);
    setDone("");
    act.clear();
  };
  const submit = () =>
    act.run(async () => {
      const { shares, usdc, waiting } = await ebb.placeBid(amount, bid.base, bid.rate);
      const bought = shares > 0 ? `You bought ${money(shares)} LXF for ${money(usdc)} USDC. ` : "";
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
            <h2 className="text-[17px] font-medium">The line right now</h2>
            <p className="pt-1 text-[14px] text-muted">The next seller sells to the top of this list first.</p>
          </div>
          <Book wait={wait} />
        </Panel>
      }
    >
      <Panel className="flex flex-col gap-4">
        <AmountField
          id="usdc"
          label="You want to spend"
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

        {amount > 0 && !error && (
          <p className="tabular flex justify-between gap-3 px-1 text-[15px]">
            <span className="text-muted">You would get</span>
            <span className="font-medium">{money(amount / NAV / (1 - bps / 10_000))} LXF</span>
          </p>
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
          <p className="text-center text-[13px] text-muted">{trading ? "Your USDC stays in your wallet until someone sells to you. After that, the shares and their risk are yours." : "Test money only, on the Stellar test network."}</p>
        )}
      </Panel>

      <Orders side="buy" wait={wait} />
      {bought.length > 0 && <Bought trades={bought} />}
    </Page>
  );
}
