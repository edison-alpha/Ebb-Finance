"use client";

import { CheckIcon } from "@moebicon/pro/icons/check";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Book, Ebbing, Fills, orderDays, Orders } from "@/components/app/book";
import { OpenAccount } from "@/components/app/open-account";
import { BaseDialog, BaseRow } from "@/components/app/send-to-base";
import { type Chain, FundPicker, PayoutPicker, UsdcOn } from "@/components/app/token";
import { Flip, OpenFor, OutBox, TradeCard, type Trading, Way } from "@/components/app/trade-side";
import { Action, AmountField, Dialog, Hash, More, Notice, Row } from "@/components/app/ui";
import { EbbError, type LiveQuote } from "@ebb/sdk";
import { day, discountBps, FEE_BPS, MIN_ORDER, money, openButton, pctText, quote, quoteAt, QUOTE_SECONDS, type Trade } from "@/lib/app/model";
import { useAct, useEbb, waitingFor } from "@/lib/app/store";

/** The contract stops a quote after 60 seconds. Settling takes a few of them. */
const CONFIRM_SECONDS = 50;

type Review = { mode: "now"; q: LiveQuote } | { mode: "queue"; shares: number };
type Receipt = { trade: Trade | null; waiting: number };

/** The selling side of the Trade page. */
export function Sell({ t }: { t: Trading }) {
  const ebb = useEbb();
  const { code } = ebb.fund;
  const { text, setText, slip, days } = t;
  const [mode, setMode] = useState<"now" | "queue">("now");
  const [now, setNow] = useState<number | null>(null);
  const [left, setLeft] = useState(QUOTE_SECONDS);
  const [review, setReview] = useState<Review | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [toBase, setToBase] = useState(false);
  /** Where the money of a sale should end up. An order that waits is always paid on Stellar. */
  const [payTo, setPayTo] = useState<Chain>("stellar");
  const act = useAct();
  const trading = ebb.connected && !ebb.empty && !ebb.opening;

  // A quote is good for a minute, then a fresh one is taken.
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setLeft((s) => s - 1), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (left > 0 || review) return;
    setNow(Date.now());
    setLeft(QUOTE_SECONDS);
  }, [left, review]);

  const shares = Number(text) || 0;
  const q = now === null || !ebb.loaded ? null : quote(shares, ebb.bids, now);
  const opening = q && quoteAt(shares, ebb.bids, 1);
  const error = !trading
    ? null
    : shares > ebb.shares
      ? ebb.shares
        ? `You hold ${money(ebb.shares, 0)} ${code}. Enter that or less.`
        : `You have no ${code} left to sell.`
      : mode === "queue" && shares > 0 && shares < MIN_ORDER
        ? `The smallest order is ${MIN_ORDER} ${code}.`
        : null;
  const valid = shares > 0 && !error;
  const queued = shares * (1 - FEE_BPS / 10_000);
  const depth = q ? Math.floor(q.gross - q.short) : 0;
  const short = valid && !!q && q.short > 0;
  const blocked = short && mode === "now";
  const receiveText = !q ? "…" : valid ? money(mode === "now" ? q.out : queued) : "0";
  const metNow = q ? Math.min(shares, ebb.bids.reduce((sum, b) => sum + (b.base || b.rate ? 0 : b.usdc), 0)) : 0;
  const expired = review?.mode === "now" && left <= 0;

  const least = (r: LiveQuote) => r.out * (1 - Number(slip) / 100);
  /** From here on the figures are the contract's own. */
  const askPrice = (amount: number) =>
    act.run(async () => {
      const live = await ebb.quote(amount);
      if (live.short > 0) {
        setReview(null);
        throw new EbbError(`Buyers want ${money(live.gross - live.short, 0)} ${code} right now. Sell that much, or wait for full price.`, "short", 303);
      }
      setReview({ mode: "now", q: live });
      setLeft(CONFIRM_SECONDS);
    });
  const sign = (r: Review) =>
    act.run(async () => {
      setReceipt(r.mode === "now" ? { trade: await ebb.exit(r.q, least(r.q)), waiting: 0 } : await ebb.queueSell(r.shares, days));
      setToBase(r.mode === "now" && payTo === "base");
      setReview(null);
      setText("");
    });

  const buyers =
    q && valid && q.fills.length > 0 ? (
      <More label="Who buys your shares" value={`${q.fills.length} ${q.fills.length === 1 ? "buyer" : "buyers"}`}>
        <p className="pb-4 text-[14px] text-muted">People who want the fund go first and pay full price. Trading firms take the rest at a small discount. The numbers are what each one costs you, in USDC.</p>
        <Fills fills={q.fills} fee={q.fee} filled={q.gross - q.short} />
        <div className="tabular flex justify-between border-t border-line py-4 text-[15px] font-medium">
          <span>Total cost</span>
          <span>{money(q.gross - q.short - q.out)} USDC ({pctText(q.bps)})</span>
        </div>
        <p className="tabular pb-3 text-[14px] text-muted">
          Not in a hurry? The fund itself pays the full {money(shares)} USDC around {day(now! + q.waitDays * 86_400_000)}.
          {!short && ` That is ${money(q.gross - q.out)} more than selling now.`}
        </p>
        <Ebbing now={discountBps(q)} atOpening={discountBps(opening!)} />
      </More>
    ) : (
      // Without an amount there is no sale to show, but the line is there all the same.
      <More label={`Who is buying ${code}`}>
        <Book wait={q?.waitDays ?? 1} />
      </More>
    );

  return (
    <TradeCard t={t} below={<Orders wait={q?.waitDays ?? 1} />}>
      <div className="flex flex-col gap-1.5">
        <AmountField
          id="amount"
          label="You sell"
          value={text}
          onChange={(raw) => { setText(raw); act.clear(); }}
          invalid={!!error}
          token={<FundPicker />}
          balance={ebb.connected ? ebb.shares : undefined}
          digits={0}
        />
        <Flip t={t} />
        <OutBox
          label={blocked ? `You receive for the first ${money(depth, 0)} ${code}` : mode === "now" ? "You receive" : "You receive once a buyer comes"}
          corner={q && valid && !short ? `Costs ${money(mode === "now" ? q.gross - q.out : shares - queued)} USDC` : undefined}
          amount={receiveText}
          dim={!valid}
          token={mode === "now" ? <PayoutPicker to={payTo} onPick={setPayTo} /> : <UsdcOn chain="stellar" />}
        >
          {mode === "now" && payTo === "base" && <p className="pt-2 text-[14px] text-muted">The sale pays you on Stellar. Then you confirm sending it to Base, minus Circle’s small fee.</p>}
        </OutBox>
      </div>

      {error && <Notice tone="bad">{error}</Notice>}

      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="sr-only">How to sell</legend>
        <Way name="mode" checked={mode === "now"} onPick={() => { setMode("now"); act.clear(); }} title="Sell now" body={q && valid ? (short ? "Not enough buyers" : `Costs ${pctText(q.bps)}`) : "Paid right away"} />
        <Way name="mode" checked={mode === "queue"} onPick={() => { setMode("queue"); act.clear(); }} title="Wait for full price" body={`Costs ${pctText(FEE_BPS)}`} />
      </fieldset>

      {blocked && (
        <div className="flex flex-col gap-3 rounded-[16px] bg-[#fff4e5] p-4 text-[15px] text-[#6d3b06]">
          <p>
            <span className="font-medium">Buyers want {money(depth, 0)} {code} right now.</span> Sell that much, or wait for more buyers.
          </p>
          <div className="flex flex-wrap gap-2">
            {depth > 0 && <Action tone="paper" onClick={() => setText(String(depth))}>Sell {money(depth, 0)} {code}</Action>}
            <Action tone="paper" onClick={() => setMode("queue")}>Wait for buyers</Action>
          </div>
        </div>
      )}

      <div className="px-1">{buyers}</div>

      {act.error && !review && !receipt && <Notice tone="bad">{act.error}</Notice>}
      {trading ? (
        <Action
          className="!min-h-[54px] !text-[16px]"
          aria-busy={act.busy}
          disabled={act.busy || !q || !valid || blocked}
          onClick={() => (mode === "now" ? askPrice(shares) : setReview({ mode, shares }))}
        >
          {act.busy ? "Asking for the price…" : !shares ? "Enter an amount" : mode === "now" ? "Review sale" : "Review order"}
        </Action>
      ) : (
        <OpenAccount to=" to sell" className={openButton} />
      )}
      <p className="pb-1 text-center text-[13px] text-muted">
        {!trading ? (
          "Opens in a few seconds, no wallet needed."
        ) : mode === "now" ? (
          "Someone else buys your shares, even while the fund is closed."
        ) : (
          <>Your order <OpenFor t={t} />. The shares stay in your wallet.</>
        )}
      </p>

      <Dialog open={!!review} onClose={() => setReview(null)} title={review?.mode === "queue" ? "Review order" : "Review sale"}>
        {review?.mode === "now" && (
          <>
            <div>
              <p className="text-[14px] text-muted">You receive</p>
              <p className="tabular text-[36px] leading-tight tracking-[-0.035em]">{money(review.q.out)} USDC</p>
            </div>
            <dl>
              <Row label="You sell">{money(review.q.shares)} {code}</Row>
              <Row label="Sold at full price">{money(review.q.crossed)} {code}</Row>
              <Row label="Sold to trading firms">{money(review.q.gross - review.q.crossed)} {code}</Row>
              <Row label="Total cost">{money(review.q.gross - review.q.out)} USDC ({pctText(review.q.bps)})</Row>
              <Row label="Never less than">{money(least(review.q))} USDC</Row>
              {payTo === "base" && <Row label="After the sale">Send it to Base</Row>}
            </dl>
            {act.error && <Notice tone="bad">{act.error}</Notice>}
            {!act.busy && (expired || act.error) ? (
              <Action tone="paper" className="!min-h-[54px]" onClick={() => askPrice(review.q.shares)}>
                {expired ? "This price is too old. Get a new one" : "Get a new price"}
              </Action>
            ) : (
              <Action className="!min-h-[54px] !text-[16px]" aria-busy={act.busy} disabled={act.busy} onClick={() => sign(review)}>{act.busy ? waitingFor(ebb.wallet) : "Confirm sale"}</Action>
            )}
            <p className="tabular text-center text-[13px] text-muted">{act.busy ? "This takes about five seconds." : expired ? "Nothing was sold." : `This price is yours for ${left} s. It is a sale, not a loan.`}</p>
          </>
        )}
        {review?.mode === "queue" && (
          <>
            <dl>
              <Row label="Sells right now" strong>{money(metNow)} {code}</Row>
              <Row label="Waits for a buyer">{money(review.shares - metNow)} {code}</Row>
              <Row label="Price">Full price, minus {pctText(FEE_BPS)} fee</Row>
              <Row label="Stays open for">{orderDays(days)}</Row>
            </dl>
            <p className="text-[14px] text-muted">A buyer is not guaranteed. Waiting shares stay in your wallet, so you can cancel or go to the fund at any time.</p>
            {act.error && <Notice tone="bad">{act.error}</Notice>}
            <Action className="!min-h-[54px] !text-[16px]" aria-busy={act.busy} disabled={act.busy} onClick={() => sign(review)}>{act.busy ? waitingFor(ebb.wallet) : "Place sell order"}</Action>
          </>
        )}
      </Dialog>

      {/* Makes room for the window to Base, and comes back after it. */}
      <Dialog open={!!receipt && !toBase} onClose={() => !toBase && setReceipt(null)} title={receipt?.trade ? (receipt.waiting ? "Partly sold" : "Sold") : "Your order is open"}>
        {receipt && (
          <>
            {receipt.trade && (
              <div className="flex flex-col items-center gap-3 py-1 text-center">
                <span className="grid size-14 place-items-center rounded-full bg-mint text-white"><CheckIcon size={28} strokeWidth={2.6} animate /></span>
                <p className="tabular text-[36px] leading-tight tracking-[-0.035em]">{money(receipt.trade.usdc)} USDC</p>
                <p className="text-[15px] text-muted">In your wallet. Nothing to repay.</p>
              </div>
            )}
            {receipt.waiting > 0 && (
              <p className="tabular rounded-[16px] bg-paper p-4 text-[15px]">
                {money(receipt.waiting)} {code} waits for a full-price buyer. It is still in your wallet.
              </p>
            )}
            {receipt.trade && <BaseRow trade={receipt.trade} onOpen={() => setToBase(true)} />}
            <Action className="!min-h-[54px] !text-[16px]" onClick={() => setReceipt(null)}>Done</Action>
            {receipt.trade && (
              <div className="flex items-center justify-between gap-4 text-[14px]">
                <Link href={`/claims/${receipt.trade.id}`} className="inline-flex min-h-11 items-center text-brand underline">See the receipt</Link>
                <Hash value={receipt.trade.tx} />
              </div>
            )}
          </>
        )}
      </Dialog>
      {receipt?.trade && <BaseDialog trade={receipt.trade} justSold={payTo === "base"} open={toBase} onClose={() => setToBase(false)} />}
    </TradeCard>
  );
}
