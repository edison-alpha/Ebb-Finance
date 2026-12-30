"use client";

import { useState } from "react";
import { Book, Ebbing, Orders } from "@/components/app/book";
import { Action, AmountField, Choice, Notice, Page, Panel, Quick, Segmented, TokenTag } from "@/components/app/ui";
import { ChainIcon } from "@/components/icons/brand";
import { bidBps, day, money, pctText, type Trade, waitDays } from "@/lib/app/model";
import { useDemo } from "@/lib/app/store";
import { useNow } from "@/lib/app/use-now";
import { NAV } from "@/lib/site";

/** Shares the visitor bought, and what the issuer pays for them. */
function Bought({ trades }: { trades: Trade[] }) {
  const demo = useDemo();
  return (
    <Panel>
      <h2 className="text-[17px] font-medium">Shares you bought</h2>
      <p className="pt-1 text-[14px] text-muted">Keep them and earn what the fund earns, or cash them in at the fund for the full price.</p>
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
              <Action tone="paper" disabled={t.shares > demo.lxf} onClick={() => demo.redeem(t.id)} className="shrink-0 !min-h-11 !rounded-[13px] !px-4 !text-[14px]">Cash in (demo)</Action>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export default function BuyPage() {
  const demo = useDemo();
  const now = useNow();
  const [mode, setMode] = useState<"nav" | "tide">("nav");
  const [base, setBase] = useState<"1" | "3" | "5">("1");
  const [rate, setRate] = useState<"0" | "300" | "500">("300");
  const [text, setText] = useState("");
  const [done, setDone] = useState("");

  const wait = now === null ? 1 : waitDays(now);
  const bid = mode === "nav" ? { base: 0, rate: 0 } : { base: Number(base), rate: Number(rate) };
  const bps = bidBps(bid, wait);
  const amount = Number(text) || 0;
  const error = demo.connected && amount > demo.usdc ? `You hold ${money(demo.usdc)} USDC. Enter that or less.` : null;
  const bought = demo.connected ? demo.trades.filter((t) => t.side === "buy") : [];

  const change = (raw: string) => {
    setText(raw);
    setDone("");
  };
  const submit = () => {
    if (!demo.connected) return demo.connect();
    demo.placeBid(amount, bid.base, bid.rate);
    setText("");
    setDone(`You are in line with ${money(amount)} USDC. It has not left your wallet.`);
  };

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
            demo.connected && (
              <>
                <span className="tabular">Balance {money(demo.usdc)}</span>
                <Quick onClick={() => change(String(Math.floor(demo.usdc * 100) / 100))}>Max</Quick>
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

        <Action className="!min-h-[54px] !text-[16px]" disabled={!demo.ready || (demo.connected && (!amount || !!error))} onClick={submit}>
          {!demo.connected ? "Open demo account to buy" : !amount ? "Enter an amount" : "Get in line to buy"}
        </Action>
        {done ? (
          <Notice tone="good">{done}</Notice>
        ) : (
          <p className="text-center text-[13px] text-muted">{demo.connected ? "Your USDC stays in your wallet until someone sells to you. After that, the shares and their risk are yours." : "Test money only. No wallet and no sign-up."}</p>
        )}
      </Panel>

      <Orders side="buy" wait={wait} />
      {bought.length > 0 && <Bought trades={bought} />}
    </Page>
  );
}
