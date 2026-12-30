"use client";

import { ArrowDownIcon } from "@moebicon/pro/icons/arrow-down";
import { CheckIcon } from "@moebicon/pro/icons/check";
import { TicketIcon } from "@moebicon/pro/icons/ticket";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Book, Ebbing, Fills, Orders } from "@/components/app/book";
import { FundPicker } from "@/components/app/funds";
import { OpenAccount } from "@/components/app/open-account";
import { Action, AmountField, amountSize, Choice, Dialog, Hash, More, Notice, Page, Panel, Quick, Row, Segmented, TokenTag } from "@/components/app/ui";
import { ChainIcon } from "@/components/icons/brand";
import { EbbError, type LiveQuote } from "@ebb/sdk";
import { day, discountBps, FEE_BPS, MIN_ORDER, money, openButton, pctText, quote, quoteAt, QUOTE_SECONDS, type Trade } from "@/lib/app/model";
import { useAct, useEbb, waitingFor } from "@/lib/app/store";

/** The contract stops a quote after 60 seconds. Settling takes a few of them. */
const CONFIRM_SECONDS = 50;

type Review = { mode: "now"; q: LiveQuote } | { mode: "queue"; shares: number };
type Receipt = { trade: Trade | null; waiting: number };

export default function ExitPage() {
  const ebb = useEbb();
  const { code } = ebb.fund;
  const [text, setText] = useState("10000");
  const [mode, setMode] = useState<"now" | "queue">("now");
  const [slip, setSlip] = useState<"0.05" | "0.1" | "0.5">("0.1");
  const [now, setNow] = useState<number | null>(null);
  const [left, setLeft] = useState(QUOTE_SECONDS);
  const [review, setReview] = useState<Review | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [ticket, setTicket] = useState<string | null>(null);
  const act = useAct();
  const trading = ebb.connected && !ebb.empty && !ebb.opening;

  // A quote is good for a minute, then a fresh one is taken.
  useEffect(() => {
    setNow(Date.now());
    // Home hands over the amount typed there.
    const amount = new URLSearchParams(location.search).get("amount");
    if (amount && /^\d{1,9}(\.\d{1,2})?$/.test(amount)) setText(Number(amount) ? amount : "");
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

  const portion = (share: number) => setText(String(Math.floor(ebb.shares * share)));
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
      setReceipt(r.mode === "now" ? { trade: await ebb.exit(r.q, least(r.q)), waiting: 0 } : await ebb.queueSell(r.shares));
      setReview(null);
      setTicket(null);
      setText("");
    });
  const takeTicket = (usdc: number) =>
    act.run(async () => {
      const { shares: bought, waiting } = await ebb.placeBid(usdc, 0, 0, true);
      setTicket(waiting > 0 ? `You are in line to buy back with ${money(waiting)} USDC at full price.` : `You bought back ${money(bought)} ${code} at full price.`);
    });

  const aside = q && valid ? (
    <>
      <Panel className="flex flex-col gap-4">
        <div>
          <h2 className="tabular text-[17px] font-medium">Who buys your {money(shares, shares % 1 ? 2 : 0)} {code}</h2>
          <p className="pt-1 text-[14px] text-muted">People who want the fund go first and pay full price. Trading firms take the rest at a small discount.</p>
        </div>
        {q.fills.length ? (
          <>
            <Fills fills={q.fills} fee={q.fee} filled={q.gross - q.short} />
            <div className="tabular flex justify-between border-t border-line pt-4 text-[15px] font-medium">
              <span>Total cost</span>
              <span>{money(q.gross - q.short - q.out)} USDC ({pctText(q.bps)})</span>
            </div>
          </>
        ) : (
          <p className="text-[14px] text-muted">Nobody is buying right now. You can still wait for a full-price buyer.</p>
        )}
      </Panel>
      {q.fills.length > 0 && (
        <Panel className="flex flex-col gap-4">
          <div>
            <h2 className="text-[17px] font-medium">Not in a hurry?</h2>
            <p className="tabular pt-1 text-[14px] text-muted">
              The fund itself pays the full {money(shares)} USDC around {day(now! + q.waitDays * 86_400_000)}.
              {!short && ` That is ${money(q.gross - q.out)} more than selling now.`}
            </p>
          </div>
          <Ebbing now={discountBps(q)} atOpening={discountBps(opening!)} />
        </Panel>
      )}
    </>
  ) : (
    // Without an amount there is no sale to show, but the line is there all the same.
    <>
      <Panel className="flex flex-col gap-5">
        <div>
          <h2 className="text-[17px] font-medium">Who would buy your {code}</h2>
          <p className="pt-1 text-[14px] text-muted">{error && shares > ebb.shares && ebb.shares ? `Enter ${money(ebb.shares, 0)} or less to see what each of them takes.` : "Enter an amount to see what each of them takes."}</p>
        </div>
        <Book wait={q?.waitDays ?? 1} />
      </Panel>
      <Panel>
        <h2 className="text-[17px] font-medium">Not in a hurry?</h2>
        <p className="tabular pt-1 text-[14px] text-muted">The fund itself pays full price{q ? ` around ${day(now! + q.waitDays * 86_400_000)}` : ""}. You can always go there instead.</p>
      </Panel>
    </>
  );

  return (
    <Page title="Sell fund shares" body="Get USDC, digital dollars, even while the fund is closed." aside={aside}>
      <Panel className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <AmountField
            id="amount"
            label="You sell"
            value={text}
            onChange={(raw) => { setText(raw); act.clear(); }}
            invalid={!!error}
            token={<FundPicker />}
            foot={
              ebb.connected && (
                <>
                  <span className="tabular">Balance {money(ebb.shares, 0)}</span>
                  <span className="flex gap-1.5">
                    <Quick onClick={() => portion(0.5)}>Half</Quick>
                    <Quick onClick={() => portion(1)}>Max</Quick>
                  </span>
                </>
              )
            }
          />
          <span aria-hidden className="relative z-10 -my-6 grid size-11 place-items-center self-center rounded-[15px] border-4 border-white bg-brand text-white">
            <ArrowDownIcon size={17} strokeWidth={2.4} />
          </span>
          <div className="rounded-[20px] bg-paper p-4 sm:p-5" aria-live="polite">
            <p className="text-[14px] text-muted">{blocked ? `You receive for the first ${money(depth, 0)} ${code}` : mode === "now" ? "You receive" : "You receive once a buyer comes"}</p>
            <div className="mt-1 flex items-center justify-between gap-3">
              <span className={`tabular min-w-0 truncate ${amountSize(receiveText)} tracking-[-0.035em] ${valid ? "" : "text-muted/50"}`}>{receiveText}</span>
              <TokenTag><ChainIcon name="usdc" size={26} /> USDC</TokenTag>
            </div>
          </div>
        </div>

        {error && <Notice tone="bad">{error}</Notice>}

        <fieldset className="flex flex-col gap-1">
          <legend className="sr-only">How to sell</legend>
          <Choice
            name="mode"
            checked={mode === "now"}
            onPick={() => { setMode("now"); act.clear(); }}
            title="Sell now"
            body="The money arrives right away"
            value={q && valid ? (short ? "Not enough" : `Costs ${money(q.gross - q.out)}`) : undefined}
            note={q && valid ? (short ? "buyers" : pctText(q.bps)) : undefined}
          />
          <Choice
            name="mode"
            checked={mode === "queue"}
            onPick={() => { setMode("queue"); act.clear(); }}
            title="Wait for full price"
            body={q && valid && metNow > 0 ? (metNow < shares ? `${money(metNow, 0)} ${code} sells now, the rest waits` : "All of it sells now") : "Sells when a buyer comes"}
            value={q && valid ? `Costs ${money(shares - queued)}` : undefined}
            note={q && valid ? pctText(FEE_BPS) : undefined}
          />
        </fieldset>

        {blocked && (
          <div className="flex flex-col gap-3 rounded-[20px] bg-[#fff4e5] p-4 text-[15px] text-[#6d3b06] sm:p-5">
            <p>
              <span className="font-medium">Buyers want {money(depth, 0)} {code} right now.</span> Sell that much, or wait for more buyers.
            </p>
            <div className="flex flex-wrap gap-2">
              {depth > 0 && <Action tone="paper" onClick={() => setText(String(depth))}>Sell {money(depth, 0)} {code}</Action>}
              <Action tone="paper" onClick={() => setMode("queue")}>Wait for buyers</Action>
            </div>
          </div>
        )}

        {mode === "now" && valid && !short && (
          <More label="Price protection" value={`${slip}%`}>
            <p className="pb-3 text-[14px] text-muted">The sale is cancelled if the payout falls by more than this before it settles.</p>
            <Segmented label="Price protection" value={slip} onChange={setSlip} options={[{ value: "0.05", label: "0.05%" }, { value: "0.1", label: "0.1%" }, { value: "0.5", label: "0.5%" }]} />
          </More>
        )}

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
        <p className="text-center text-[13px] text-muted">
          {!trading
            ? "Test money only, on the Stellar test network."
            : mode === "now"
              ? `${code} is a made-up fund. One share is worth 1 USDC.${valid ? ` Price updates in ${Math.max(0, left)} s.` : ""}`
              : "Your shares stay in your wallet while you wait."}
        </p>
      </Panel>

      <Orders side="sell" wait={q?.waitDays ?? 1} />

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
              <Row label="Ends after">7 days</Row>
            </dl>
            <p className="text-[14px] text-muted">A buyer is not guaranteed. Waiting shares stay in your wallet, so you can cancel or go to the fund at any time.</p>
            {act.error && <Notice tone="bad">{act.error}</Notice>}
            <Action className="!min-h-[54px] !text-[16px]" aria-busy={act.busy} disabled={act.busy} onClick={() => sign(review)}>{act.busy ? waitingFor(ebb.wallet) : "Confirm and get in line"}</Action>
          </>
        )}
      </Dialog>

      <Dialog open={!!receipt} onClose={() => setReceipt(null)} title={receipt?.trade ? (receipt.waiting ? "Partly sold" : "Sold") : "You are in line"}>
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
            {receipt.trade &&
              (ticket ? (
                <Notice tone="good">
                  {ticket} See it on <Link href="/earn" className="underline">Buy</Link>.
                </Notice>
              ) : (
                <div className="flex flex-col gap-3 rounded-[20px] bg-brand/8 p-4">
                  <p className="flex gap-3 text-[14px]">
                    <TicketIcon size={22} className="mt-0.5 shrink-0 text-brand" />
                    <span>
                      <span className="block text-[15px] font-medium">Only needed cash for a while?</span>
                      A return ticket puts you in line to buy your shares back at full price. It works once someone else sells, so it is not guaranteed.
                    </span>
                  </p>
                  {act.error && <Notice tone="bad">{act.error}</Notice>}
                  <Action tone="paper" aria-busy={act.busy} disabled={act.busy || receipt.trade.usdc < MIN_ORDER} onClick={() => takeTicket(receipt.trade!.usdc)}>{act.busy ? waitingFor(ebb.wallet) : "Take a return ticket"}</Action>
                </div>
              ))}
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
    </Page>
  );
}
