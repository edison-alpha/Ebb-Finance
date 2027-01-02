"use client";

import { CheckIcon } from "@moebicon/pro/icons/check";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Book, Ebbing, Fills, orderDays, Orders } from "@/components/app/book";
import { Fresh, Reveal } from "@/components/app/moves";
import { OpenAccount } from "@/components/app/open-account";
import { AddressField, PayoutDialog, PayoutRow, shortTo, useDelivery, usePayoutLimit } from "@/components/app/payout";
import { chainName, FundPicker, NetworkPicker, UsdcOn } from "@/components/app/token";
import { Flip, mainButton, OpenFor, OutBox, PriceOf, Route, Swapped, TradeCard, type Trading, ViewFund, Way } from "@/components/app/trade-side";
import { Action, AmountField, Dialog, Hash, More, Notice, Row, Segmented } from "@/components/app/ui";
import type { Chain } from "@/components/icons/brand";
import { deliveryFee, type Destination, EbbError, evmAddress, feeCap, type LiveQuote, payoutReserve, QUIET_FUND } from "@ebb/sdk";
import { atNav, day, discountBps, FEE_BPS, fundTakes, MIN_ORDER, moment, money, openButton, orderCost, pctText, quote, quoteAt, QUOTE_SECONDS, saleCost, sharesFor, type Trade } from "@/lib/app/model";
import { toast } from "@/lib/app/toast";
import { client, useAct, useEbb, waitingFor } from "@/lib/app/store";

/** The contract stops a quote after 60 seconds. Settling takes a few of them. */
const CONFIRM_SECONDS = 50;

/** Who takes the shares that no buyer wanted: the fund at its next chance, the fund in two minutes, or nobody. */
type Rest = "fund" | "soon" | "nobody";
const SOON = 120_000;

type Review = { mode: "now"; q: LiveQuote; /** Nothing when the money stays on Stellar. */ going?: Destination } | { mode: "queue"; shares: number };
type Receipt = { trade: Trade | null; waiting: number; /** When the fund pays for the rest. */ fundAt?: number; /** The sale also sent the money away. */ away?: boolean };

const tooLarge = (limit: number) =>
  limit < 1
    ? "Our reserve of test USDC for other networks is empty right now. It fills up again within minutes. Receive it on Stellar instead."
    : `Our reserve of test USDC can send ${money(limit, 0)} right now. Sell less, or receive it on Stellar.`;

/** The selling side of the Trade page. */
export function Sell({ t }: { t: Trading }) {
  const ebb = useEbb();
  const { code } = ebb.fund;
  const { nav } = ebb;
  const { text, setText, slip, days } = t;
  const [mode, setMode] = useState<"now" | "queue">("now");
  const [now, setNow] = useState<number | null>(null);
  const [left, setLeft] = useState(QUOTE_SECONDS);
  const [review, setReview] = useState<Review | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [sending, setSending] = useState(false);
  /** Where the money of a sale should end up. An order that waits is always paid on Stellar. */
  const [payTo, setPayTo] = useState<Chain>("stellar");
  const [typedTo, setTypedTo] = useState<string | null>(null);
  const [rest, setRest] = useState<Rest>("fund");
  const act = useAct();
  const away = mode === "now" && payTo !== "stellar" ? payTo : null;
  // People mostly send to their own wallet, and it has the same address on all of these networks.
  const to = typedTo ?? ebb.payouts.at(-1)?.to ?? "";
  const { cap } = useDelivery(away);
  const limit = usePayoutLimit(!!away);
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
  const takes = now === null ? null : fundTakes(now);
  const paidBy = takes === null || rest === "nobody" ? null : rest === "soon" ? "in 2 minutes" : `on ${moment(takes)}`;
  const q = now === null || !ebb.loaded ? null : quote(shares, ebb.bids, now, nav);
  const opening = q && quoteAt(shares, ebb.bids, 1, nav);
  const error = !trading || !ebb.counted
    ? null
    : shares > ebb.shares
      ? ebb.shares
        ? `You hold ${money(ebb.shares, 0)} ${code}. Enter that or less.`
        : `You have no ${code} left to sell.`
      : mode === "queue" && shares > 0 && shares < MIN_ORDER
        ? `The smallest order is ${MIN_ORDER} ${code}.`
        : null;
  const valid = shares > 0 && !error;
  /** The shares that find a buyer right now. */
  const depth = q ? Math.floor((q.gross - q.short) / nav) : 0;
  const short = valid && !!q && q.short > 0;
  const blocked = short && mode === "now";
  const net = q ? Math.max(0, q.out - (away ? (cap ?? 0) : 0)) : 0;
  /** More than the reserve holds. Said before the review, not in it. */
  const tooMuch = valid && !blocked && !!q && limit !== null && q.out > limit;
  const fits = tooMuch ? Math.floor(sharesFor(limit, ebb.bids, q.waitDays, nav)) : 0;
  const metNow = q ? Math.min(shares, ebb.bids.reduce((sum, b) => sum + (b.base || b.rate ? 0 : b.usdc / nav), 0)) : 0;
  const cost = !q ? 0 : mode === "now" ? saleCost(q, away ? (cap ?? 0) : 0) : orderCost(shares, metNow, !!paidBy, nav);
  const queued = shares * nav - cost;
  const receiveText = !q ? null : valid ? money(mode === "now" ? net : queued) : "0";
  /** Nobody else pays the full price here, so the fund will. */
  const quiet = (code: string) => !ebb.bidsOf(code).some(atNav);
  const expired = review?.mode === "now" && left <= 0;

  const least = (r: LiveQuote) => r.out * (1 - Number(slip) / 100);
  const reaches = (r: LiveQuote, going?: Destination) => r.out - (going ? feeCap(going.fee) : 0);
  /** From here on the figures are the contract's own, and Circle's. */
  const askPrice = (amount: number) =>
    act.run(async () => {
      const [live, fee, reserve] = await Promise.all([ebb.quote(amount), away && deliveryFee(away), away && payoutReserve(client)]);
      if (live.short > 0) {
        setReview(null);
        throw new EbbError(`Buyers want ${money(Math.floor((live.gross - live.short) / nav), 0)} ${code} right now. Sell that much, or ask for full price.`, "short", 303);
      }
      const going = away && fee ? { network: away, to, fee } : undefined;
      if (going && live.out <= feeCap(going.fee)) throw new EbbError(`This sale does not cover the delivery fee of ${money(feeCap(going.fee))} USDC. Sell more, or receive it on Stellar.`, "small");
      if (typeof reserve === "number" && live.out > reserve) throw new EbbError(tooLarge(reserve), "reserve");
      setReview({ mode: "now", q: live, going });
      setLeft(CONFIRM_SECONDS);
    });
  const sign = (r: Review) =>
    act.run(async () => {
      if (r.mode === "queue") {
        const at = Date.now();
        const fundAt = rest === "nobody" ? undefined : rest === "soon" ? at + SOON : fundTakes(at);
        const placed = await ebb.queueSell(r.shares, fundAt ? (fundAt - at) / 86_400_000 : days, !!fundAt);
        setReceipt({ ...placed, fundAt });
      }
      else setReceipt({ trade: r.going ? await ebb.sellAndSend(r.q, least(r.q), r.going) : await ebb.exit(r.q, least(r.q)), waiting: 0, away: !!r.going });
      setReview(null);
      setText("");
    });

  // With a window open the message stands in that window.
  useEffect(() => {
    if (act.error && !review && !receipt) toast("bad", act.error);
    // Only when something fails, not when a window closes later.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [act.error]);

  const buyers =
    mode === "now" && q && valid && q.fills.length > 0 ? (
      <More label="Who buys your shares" value={`${q.fills.length} ${q.fills.length === 1 ? "buyer" : "buyers"}`}>
        <p className="pb-4 text-[14px] text-muted">People who want the fund go first and pay full price. Trading firms take the rest at a small discount. The numbers are what each one costs you, in USDC.</p>
        <Fills fills={q.fills} fee={q.fee} filled={q.gross - q.short} />
        <div className="tabular flex justify-between border-t border-line py-4 text-[15px] font-medium">
          <span>Total cost</span>
          <span>{money(saleCost(q))} USDC ({pctText(q.bps)})</span>
        </div>
        <p className="tabular pb-3 text-[14px] text-muted">
          Not in a hurry? The fund itself pays the full {money(q.gross)} USDC around {day(now! + q.waitDays * 86_400_000)}.
          {!short && ` That is ${money(q.gross - q.out)} more than selling now.`}
        </p>
        <Ebbing now={discountBps(q)} atOpening={discountBps(opening!)} />
      </More>
    ) : (
      // Without an amount there is no sale to show, and an order at full price does not go to buyers who want a discount. The line is there all the same.
      <More label={`Who is buying ${code}`}>
        <Book wait={q?.waitDays ?? 1} />
      </More>
    );

  return (
    <TradeCard t={t} below={<Orders wait={q?.waitDays ?? 1} />}>
        <Swapped t={t} from="below"><AmountField
          id="amount"
          label="You sell"
          value={text}
          onChange={(raw) => { setText(raw); act.clear(); }}
          invalid={!!error}
          token={<FundPicker />}
          balance={ebb.counted ? ebb.shares : undefined}
          digits={0}
          worth={ebb.loaded ? `$${money(shares * nav)}` : ""}
        /></Swapped>
        <Flip t={t} />
        <Swapped t={t} from="above"><OutBox
          label={blocked ? `You receive for the first ${money(depth, 0)} ${code}` : mode === "now" ? (away ? "You receive, at least" : "You receive") : paidBy ? `You receive, the last of it ${paidBy}` : "You receive once a buyer comes"}
          corner={q && valid && !short ? `Costs ${money(cost)} USDC` : undefined}
          amount={receiveText}
          worth={!q ? null : valid ? `$${money(mode === "now" ? net : queued)}` : "$0.00"}
          dim={!valid}
          token={mode === "now" ? <NetworkPicker to={payTo} onPick={setPayTo} /> : <UsdcOn chain="stellar" />}
        /></Swapped>
        <Reveal show={!!away} gap={12}>{away && <AddressField network={away} value={to} onChange={(raw) => { setTypedTo(raw); act.clear(); }} says={cap ? `One signature sells and sends. Circle delivers it for ${money(cap)} USDC at most.` : "One signature sells and sends."} />}</Reveal>
        <Reveal show={tooMuch} gap={12}>
          <div role="status" className="flex flex-col gap-3 rounded-[24px] bg-warn-soft p-4 text-[15px] text-warn">
            <p>{limit !== null && tooLarge(limit)}</p>
            <div className="flex flex-wrap gap-2">
              {fits >= MIN_ORDER && <Action tone="paper" onClick={() => setText(String(fits))}>Sell {money(fits, 0)} {code}</Action>}
              <Action tone="paper" onClick={() => setPayTo("stellar")}>Receive it on Stellar</Action>
            </div>
          </div>
        </Reveal>

      <Reveal show={!!error} gap={12}><Notice tone="bad">{error}</Notice></Reveal>

      <fieldset className="grid grid-cols-2 gap-3">
        <legend className="sr-only">How to sell</legend>
        <Way name="mode" checked={mode === "now"} onPick={() => { setMode("now"); act.clear(); }} title="Sell now" body={short ? "Not enough buyers" : "Paid right away"} />
        <Way name="mode" checked={mode === "queue"} onPick={() => { setMode("queue"); act.clear(); }} title="Full price" body={rest === "nobody" ? "When a buyer comes" : rest === "soon" ? "Paid in 2 minutes" : takes ? `Paid by ${moment(takes)}` : "Buyers first, then the fund"} />
      </fieldset>

      <Reveal show={mode === "queue"} gap={12}>
        <div className="flex flex-col gap-2 px-1 py-2">
          <h2 className="text-[14px] text-muted">If no buyer comes, the fund pays</h2>
          <Segmented<Rest>
            label="If no buyer comes, the fund pays"
            value={rest}
            onChange={setRest}
            options={[{ value: "fund", label: takes ? moment(takes) : "When it opens" }, { value: "soon", label: "In 2 minutes" }, { value: "nobody", label: "Never, I’ll wait" }]}
          />
          {rest === "soon" && <p className="text-[13px] text-muted">For trying it out. Our test fund takes shares at any hour, a real one only while it is open.</p>}
          {rest !== "nobody" && ebb.loaded && (quiet(code) ? (
            <p className="text-[13px] text-muted">{ebb.bidsOf(code).length ? `Everybody buying ${code} right now wants a discount, and this order gives none.` : `Nobody is buying ${code} right now.`} So you can watch the fund pay for all of it.</p>
          ) : code !== QUIET_FUND && quiet(QUIET_FUND) && (
            <p className="text-[13px] text-muted">
              Want to watch the fund pay for a whole order?{" "}
              <button type="button" onClick={() => { ebb.pick(QUIET_FUND); setRest("soon"); act.clear(); }} className="relative text-link underline underline-offset-3 after:absolute after:-inset-x-1 after:-inset-y-3">Try {QUIET_FUND}, where no full-price buyer waits</button>
            </p>
          ))}
        </div>
      </Reveal>

      <Reveal show={blocked} gap={12}>
        <div className="flex flex-col gap-3 rounded-[24px] bg-warn-soft p-4 text-[15px] text-warn">
          <p>
            <span className="font-medium">Buyers want {money(depth, 0)} {code} right now.</span> Sell that much now, or get full price for all of it{takes ? ` by ${moment(takes)}` : " when the fund opens"}.
          </p>
          <div className="flex flex-wrap gap-2">
            {depth > 0 && <Action tone="paper" onClick={() => setText(String(depth))}>Sell {money(depth, 0)} {code}</Action>}
            <Action tone="paper" onClick={() => setMode("queue")}>Get full price</Action>
          </div>
        </div>
      </Reveal>

      <Route side="sell" away={away} />

      {trading ? (
        <Action
          className={mainButton}
          aria-busy={act.busy}
          disabled={act.busy || !ebb.counted || !q || !valid || blocked || tooMuch || (!!away && !evmAddress(to))}
          onClick={() => (mode === "now" ? askPrice(shares) : setReview({ mode, shares }))}
        >
          <Fresh text={act.busy ? "Asking for the price…" : !shares ? "Enter an amount" : away && !to ? `Enter your ${chainName(away)} address` : mode === "now" ? "Review sale" : "Review order"} />
        </Action>
      ) : (
        <OpenAccount className={`${openButton} ${mainButton}`} />
      )}
      <p className="px-2 pt-2 text-center text-[13px] text-muted">
        {!trading ? (
          ebb.empty ? "Test money, free. You approve it once." : "No wallet? Pick Instant account in the next window."
        ) : mode === "now" ? (
          "Someone else buys your shares, even while the fund is closed."
        ) : (
          paidBy ? "The shares stay in your wallet until a buyer or the fund pays for them." : <>Your order <OpenFor t={t} />. The shares stay in your wallet.</>
        )}
      </p>
      <ViewFund />
      <div className="px-2"><PriceOf />{buyers}</div>

      <Dialog open={!!review} onClose={() => setReview(null)} title={review?.mode === "queue" ? "Review order" : "Review sale"}>
        {review?.mode === "now" && (
          <>
            <div>
              <p className="text-[14px] text-muted">{review.going ? `You receive on ${chainName(review.going.network)}, at least` : "You receive"}</p>
              <p className="tabular text-[36px] leading-tight tracking-[-0.035em]">{money(reaches(review.q, review.going))} USDC</p>
            </div>
            <dl>
              <Row label="You sell">{money(review.q.shares)} {code}</Row>
              {review.q.crossed > 0 && <Row label="Sold at full price">{money(review.q.crossed)} USDC worth</Row>}
              {review.q.gross > review.q.crossed && <Row label="Sold to trading firms">{money(review.q.gross - review.q.crossed)} USDC worth</Row>}
              <Row label={review.going ? "Cost of the sale" : "Total cost"}>{money(saleCost(review.q))} USDC ({pctText(review.q.bps)})</Row>
              {review.going && <Row label="Circle’s delivery, at most">{money(feeCap(review.going.fee))} USDC</Row>}
              {review.going && <Row label="Total cost, at most">{money(saleCost(review.q, feeCap(review.going.fee)))} USDC</Row>}
              <Row label="Never less than">{money(least(review.q) - (review.going ? feeCap(review.going.fee) : 0))} USDC</Row>
              {review.going && <Row label={`To, on ${chainName(review.going.network)}`}><span className="font-mono text-[13px]" title={review.going.to}>{shortTo(review.going.to)}</span></Row>}
            </dl>
            {act.error && <Notice tone="bad">{act.error}</Notice>}
            {!act.busy && (expired || act.error) ? (
              <Action tone="paper" className="!min-h-[54px]" onClick={() => askPrice(review.q.shares)}>
                {expired ? "This price is too old. Get a new one" : "Get a new price"}
              </Action>
            ) : (
              <Action className="!min-h-[54px] !text-[16px]" aria-busy={act.busy} disabled={act.busy} onClick={() => sign(review)}>{act.busy ? waitingFor(ebb.wallet) : review.going ? "Sell and send" : "Confirm sale"}</Action>
            )}
            <p className="tabular text-center text-[13px] text-muted">{act.busy ? "This takes up to ten seconds." : expired ? "Nothing was sold." : `This price is yours for ${left} s. It is a sale, not a loan.`}</p>
          </>
        )}
        {review?.mode === "queue" && (
          <>
            <dl>
              <Row label="Sells right now" strong>{money(metNow)} {code}</Row>
              <Row label="Waits for a buyer">{money(review.shares - metNow)} {code}</Row>
              <Row label="Sold to a buyer">Full price, minus {pctText(FEE_BPS)} fee</Row>
              <Row label={paidBy ? "Costs you now" : "Costs you in total"}>{money(orderCost(review.shares, metNow, !!paidBy, nav))} USDC</Row>
              {paidBy ? <Row label="What is left then">The fund pays {paidBy}, no fee</Row> : <Row label="Stays open for">{orderDays(days)}</Row>}
            </dl>
            <p className="text-[14px] text-muted">
              {paidBy
                ? "You sign once and don’t have to come back. Until then the shares stay in your wallet, and you can cancel. Our test fund pays at once, a real one about a day after it takes them."
                : "A buyer is not guaranteed. Waiting shares stay in your wallet, so you can cancel or go to the fund at any time."}
            </p>
            {act.error && <Notice tone="bad">{act.error}</Notice>}
            <Action className="!min-h-[54px] !text-[16px]" aria-busy={act.busy} disabled={act.busy} onClick={() => sign(review)}>{act.busy ? waitingFor(ebb.wallet) : "Place sell order"}</Action>
          </>
        )}
      </Dialog>

      {/* Makes room for the window that sends it on, and comes back after it. */}
      <Dialog open={!!receipt && !receipt.away && !sending} onClose={() => !sending && setReceipt(null)} title={receipt?.trade ? (receipt.waiting ? "Partly sold" : "Sold") : "Your order is open"}>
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
              <p className="tabular rounded-[20px] bg-paper p-4 text-[15px]">
                {money(receipt.waiting)} {code} waits for a full-price buyer{receipt.fundAt ? `. If nobody comes, the fund pays for it at ${moment(receipt.fundAt)}` : ""}. It is still in your wallet.
              </p>
            )}
            {receipt.trade && <PayoutRow trade={receipt.trade} onOpen={() => setSending(true)} />}
            <Action className="!min-h-[54px] !text-[16px]" onClick={() => setReceipt(null)}>Done</Action>
            {receipt.trade && (
              <div className="flex items-center justify-between gap-4 text-[14px]">
                <Link href={`/claims/${receipt.trade.id}`} className="inline-flex min-h-11 items-center text-link underline">See the receipt</Link>
                <Hash value={receipt.trade.tx} />
              </div>
            )}
          </>
        )}
      </Dialog>
      {receipt?.trade && !receipt.away && <PayoutDialog trade={receipt.trade} open={sending} onClose={() => setSending(false)} />}
      <PayoutDialog tx={receipt?.trade?.tx} open={!!receipt?.away} onClose={() => setReceipt(null)} />
    </TradeCard>
  );
}
