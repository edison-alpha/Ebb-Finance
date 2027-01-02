"use client";

import { arrivalUrl, deliveryFee, evmAddress, feeCap, type NetworkId, payoutReserve } from "@ebb/sdk";
import { ChevronRightIcon } from "@moebicon/pro/icons/chevron-right";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Hose } from "@/components/app/hose";
import { ease, Fresh, Pill } from "@/components/app/moves";
import { Action, Dialog, Hash, Notice, Quick, Row, useAmount } from "@/components/app/ui";
import { chainName, everyNetwork } from "@/components/app/token";
import { ChainIcon } from "@/components/icons/brand";
import { money, type Trade } from "@/lib/app/model";
import { client, type Payout, useAct, useEbb, waitingFor } from "@/lib/app/store";
import { useNow } from "@/lib/app/use-now";

/** After this long we stop promising the usual time. */
const SLOW = 120_000;
/** What our own test payments took: 8 to 10 seconds, and 37 on Ethereum. */
const usualTime = (network: NetworkId) => (network === "ethereum" ? "about 40 seconds" : "about 15 seconds");

export const shortTo = (to: string) => `${to.slice(0, 6)}…${to.slice(-4)}`;
const onItsWay = (p: Payout) => !p.arrived && !p.failed;
export const networkOf = (p: Payout): NetworkId => p.network ?? "base";

/** The most Circle may keep for a delivery, once it has said so. */
export function useDelivery(network: NetworkId | null) {
  const [known, setKnown] = useState<{ network: NetworkId; cap: number } | null>(null);
  useEffect(() => {
    if (!network) return;
    let gone = false;
    // Without an answer the form leaves the fee out. It is asked for again before anything is signed.
    deliveryFee(network).then((fee) => !gone && setKnown({ network, cap: feeCap(fee) }), () => {});
    return () => void (gone = true);
  }, [network]);
  return { cap: known && known.network === network ? known.cap : null };
}

/** What the reserve can send to another network right now: asked as soon as one is picked, then twice a minute. */
export function usePayoutLimit(on: boolean) {
  const [limit, setLimit] = useState<number | null>(null);
  useEffect(() => {
    if (!on) return;
    let gone = false;
    // Without an answer there is no limit to show. It is asked for again before anything is signed.
    const ask = () => void payoutReserve(client).then((most) => !gone && setLimit(most), () => {});
    ask();
    const id = setInterval(ask, 30_000);
    return () => {
      gone = true;
      clearInterval(id);
    };
  }, [on]);
  return on ? limit : null;
}

/** Where the money should go. It wraps instead of scrolling, so the whole address can be checked. */
export function AddressField({ network, value, onChange, says }: { network: NetworkId; value: string; onChange: (raw: string) => void; says?: string }) {
  const id = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const bad = value !== "" && !evmAddress(value);
  const enter = (raw: string) => onChange(raw.replace(/\s/g, ""));
  const paste = () => navigator.clipboard.readText().then(enter, () => {}).finally(() => field.current?.focus());
  return (
    <div className={`rounded-[24px] bg-paper p-4 ring-2 ring-inset transition-shadow sm:px-5 ${bad ? "ring-[#d9493f]" : "ring-transparent focus-within:ring-link"}`}>
      <label htmlFor={id} className="text-[14px] text-muted">Your address on {chainName(network)}</label>
      <div className="mt-1 flex min-h-8 items-center gap-3">
        <textarea
          ref={field}
          id={id}
          rows={value.length > 24 ? 2 : 1}
          value={value}
          onChange={(e) => enter(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }}
          placeholder="0x…"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-invalid={bad}
          aria-describedby={`${id}-says`}
          className="w-full min-w-0 resize-none field-sizing-content break-all bg-transparent font-mono text-[16px] leading-[1.45] outline-none placeholder:text-muted"
        />
        {!value && <Quick onClick={paste}>Paste</Quick>}
      </div>
      <p id={`${id}-says`} aria-live="polite" className={`tabular pt-1.5 text-[13px] ${bad ? "text-bad" : "text-muted"}`}>
        {bad ? `That is not an address on ${chainName(network)}. Check it for typos.` : `${says ? `${says} ` : ""}A payment to a wrong address cannot be undone.`}
      </p>
    </div>
  );
}

/** The far end of a payment: it turns while the money travels, then the transaction slides in. */
function Arrival({ network, tx }: { network: NetworkId; tx?: string }) {
  return (
    // A payment that had arrived before the window opened stands there at once.
    <AnimatePresence mode="wait" initial={false}>
      {tx ? (
        <motion.a
          key="there"
          initial={{ opacity: 0, x: 14 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.4, ease }}
          href={arrivalUrl(network, tx)}
          target="_blank"
          rel="noreferrer"
          className="relative font-mono text-[12px] text-link underline underline-offset-3 after:absolute after:-inset-x-2 after:-inset-y-3.5"
        >
          {tx.slice(0, 10)}…{tx.slice(-4)}
        </motion.a>
      ) : (
        <motion.span key="travels" exit={{ opacity: 0, scale: 0.85 }} transition={{ duration: 0.16 }} className="inline-flex items-center gap-2 text-muted">
          Arriving…
          <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-link/25 border-t-link motion-reduce:animate-none" />
        </motion.span>
      )}
    </AnimatePresence>
  );
}

/** A payment drawn as the trip it makes, followed until Circle has delivered it. */
function Trip({ payout, onAgain, onClose }: { payout: Payout; onAgain?: () => void; onClose: () => void }) {
  const now = useNow();
  const { tx, to, amount, at, arrived, got, failed, trade } = payout;
  const network = networkOf(payout);
  const there = chainName(network);
  const slow = !!now && now - at > SLOW;
  return (
    <>
      <div role="status" className="flex flex-col items-center gap-3 text-center">
        <Hose to={network} state={arrived ? "arrived" : failed ? "failed" : "travels"} />
        <div className="flex flex-col gap-1">
          <p className="tabular text-[32px] leading-tight tracking-[-0.035em]">{money(got ?? amount)} USDC</p>
          <p className="text-[15px] font-medium"><Fresh text={arrived ? `Arrived on ${there}` : failed ? "Not delivered" : `On its way to ${there}`} /></p>
          <p className="text-[14px] text-muted">
            {arrived
              ? got ? `${money(amount)} USDC left Stellar. Circle kept ${money(amount - got, 3)} for the delivery.` : "Circle has taken its fee from this amount."
              : failed
                ? "It left Stellar, but Circle could not deliver it. The transaction below is your proof."
                : slow
                  ? "Circle is taking longer than usual. You can close this, it goes on without you."
                  : `This takes ${usualTime(network)}.`}
          </p>
        </div>
      </div>
      <dl className="divide-y divide-line border-y border-line">
        <Row label="To"><span className="font-mono text-[13px]" title={to}>{shortTo(to)}</span></Row>
        <Row label="Left Stellar"><Hash value={tx} /></Row>
        {!failed && (
          <Row label={`Reached ${there}`}>
            <Arrival network={network} tx={arrived} />
          </Row>
        )}
      </dl>
      <div className="flex flex-col gap-1">
        <Action className="!min-h-[54px] !text-[16px]" onClick={onClose}><Fresh text={onItsWay(payout) ? "Close" : "Done"} /></Action>
        {!onItsWay(payout) && onAgain && (
          <button type="button" onClick={onAgain} className="min-h-11 rounded-[20px] text-[15px] text-link hover:underline">Send more</button>
        )}
        {trade && !onAgain && <Link href={`/claims/${trade}`} className="inline-flex min-h-11 items-center justify-center text-[15px] text-link hover:underline">See the receipt of the sale</Link>}
      </div>
    </>
  );
}

/** The one figure that counts, in the middle of the window, with nothing across from it. */
function SendAmount({ value, onChange, problem, balance, onMax }: { value: string; onChange: (raw: string) => void; problem: string | null; balance: number; onMax: () => void }) {
  const id = useId();
  const { shown, input } = useAmount(value, onChange);
  const size = shown.length > 10 ? "text-[32px] sm:text-[44px]" : shown.length > 7 ? "text-[42px] sm:text-[56px]" : "text-[56px] sm:text-[64px]";
  return (
    <div className="flex flex-col items-center gap-2 pb-1">
      <label htmlFor={id} className="flex w-full cursor-text flex-col items-center">
        <span className="text-[14px] text-muted">You send</span>
        <span className="flex h-[68px] max-w-full sm:h-[84px] items-center gap-2.5">
          {/* The hidden copy makes the input as wide as what is in it, so the unit stays beside it. */}
          <span className={`tabular relative font-light tracking-[-0.045em] ${size}`}>
            <span aria-hidden className="invisible whitespace-pre pr-1">{shown || "0"}</span>
            <input {...input} id={id} aria-label="You send" aria-invalid={!!problem} aria-describedby={`${id}-says`} className={`absolute inset-0 w-full bg-transparent !outline-none placeholder:text-muted/50 ${problem ? "text-bad" : ""}`} />
          </span>
          <span aria-hidden className="flex items-center gap-1.5 text-[18px] font-medium"><ChainIcon name="usdc" size={24} />USDC</span>
        </span>
      </label>
      <div className="flex min-h-11 items-center gap-2.5 rounded-full bg-paper pl-4 pr-1.5 text-[14px] text-muted">
        <span id={`${id}-says`} aria-live="polite" className={`tabular ${problem ? "text-bad" : ""}`}>{problem ?? `Balance ${money(balance)}`}</span>
        <Quick onClick={onMax}>Max</Quick>
      </div>
    </div>
  );
}

/** Every network at a glance, one tap each. */
function Networks({ to, onPick }: { to: NetworkId; onPick: (to: NetworkId) => void }) {
  const id = useId();
  return (
    <fieldset>
      <legend className="pb-2 text-[14px] text-muted">To this network</legend>
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
        {everyNetwork.map((n) => (
          <label key={n} className={`relative isolate flex min-h-[66px] cursor-pointer sm:min-h-[74px] flex-col items-center justify-center gap-1.5 rounded-[20px] bg-paper text-[12px] font-medium transition-[background-color,color,scale] active:scale-[0.96] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-link ${n === to ? "" : "text-muted hover:bg-raised hover:text-text"}`}>
            <input type="radio" name={id} checked={n === to} onChange={() => onPick(n)} className="sr-only" />
            {n === to && <Pill id={id} radius={20} className="border border-link bg-link/14" />}
            <ChainIcon name={n} size={28} />
            {chainName(n)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Form({ trade, onSent }: { trade?: Trade; onSent: (tx: string) => void }) {
  const ebb = useEbb();
  const act = useAct();
  const last = ebb.payouts.at(-1);
  const [network, setNetwork] = useState<NetworkId>(last ? networkOf(last) : "base");
  const [terms, setTerms] = useState<{ network: NetworkId; fee: number; limit: number } | null>(null);
  const [to, setTo] = useState(last?.to ?? "");
  const [typed, setTyped] = useState<string | null>(null);

  /** The network picked last. An answer about an earlier one may still come in after it. */
  const wanted = useRef(network);
  const ask = () =>
    act.run(async () => {
      const [fee, limit] = await Promise.all([deliveryFee(network), payoutReserve(client)]);
      if (wanted.current === network) setTerms({ network, fee, limit });
    });
  useEffect(() => {
    wanted.current = network;
    void ask();
    // Each network has its own fee.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [network]);

  if (!terms) {
    return act.error ? (
      <>
        <Notice tone="bad">{act.error}</Notice>
        <Action tone="paper" onClick={ask}>Ask again</Action>
      </>
    ) : (
      <p role="status" className="py-10 text-center text-[15px] text-muted">Asking Circle for its fee…</p>
    );
  }

  const cap = feeCap(terms.fee);
  const most = Math.floor(Math.min(terms.limit, ebb.usdc) * 100) / 100;
  if (most <= cap) return <Notice tone="bad">{ebb.usdc <= cap ? `You have ${money(ebb.usdc)} USDC left. That does not cover Circle’s fee of ${money(cap)}.` : "The reserve for payouts on other networks is empty right now. Your USDC stays in your wallet."}</Notice>;

  const text = typed ?? (trade ? String(Math.min(most, Math.floor(trade.usdc * 100) / 100)) : "");
  const amount = Number(text) || 0;
  const gets = money(Math.max(0, amount - cap));
  const badAmount = amount > most ? (ebb.usdc <= terms.limit ? `You have ${money(most)}` : `Our test reserve has ${money(most)} left`) : amount > 0 && amount <= cap ? `More than the ${money(cap)} fee` : null;
  // Until the answer for this network is in, the fee is still the last one's.
  const known = terms.network === network;
  const ready = !!evmAddress(to) && !badAmount && amount > 0 && known;
  const send = () =>
    act.run(async () => onSent(await ebb.sendAway(trade?.id, amount, { network, to, fee: terms.fee })));

  return (
    <form
      noValidate
      className="flex flex-col gap-3 sm:gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready && !act.busy) void send();
      }}
    >
      <SendAmount
        value={text}
        onChange={(raw) => { setTyped(raw); act.clear(); }}
        problem={badAmount}
        balance={ebb.usdc}
        onMax={() => setTyped(String(most))}
      />
      <Networks to={network} onPick={(n) => { setNetwork(n); act.clear(); }} />
      <AddressField network={network} value={to} onChange={(raw) => { setTo(raw); act.clear(); }} />
      <dl>
        <Row label={`Arrives on ${chainName(network)}, at least`} strong>{badAmount || !known ? "…" : `${gets} USDC`}</Row>
        <Row label="Circle’s fee, at most">{known ? `${money(cap)} USDC` : "…"}</Row>
        <Row label="Time, usually">{usualTime(network)}</Row>
      </dl>
      {act.error && <Notice tone="bad">{act.error}</Notice>}
      {act.error && !known && <Action tone="paper" onClick={ask}>Ask again</Action>}
      <Action type="submit" className="!min-h-[54px] !text-[16px]" aria-busy={act.busy} disabled={act.busy || !ready}>
        <Fresh text={act.busy ? waitingFor(ebb.wallet) : !amount ? "Enter an amount" : !to ? `Enter your ${chainName(network)} address` : `Send ${money(amount)} USDC`} />
      </Action>
    </form>
  );
}

/** Its own window: the form first, then the trip of what was sent. Without a sale it sends from the balance.
 *  Given a payment, it shows only that one. */
export function PayoutDialog({ trade, tx, open, onClose }: { trade?: Trade; tx?: string; open: boolean; onClose: () => void }) {
  const { payouts, usdc } = useEbb();
  const [shown, setShown] = useState<string | null>(null);
  // Someone who comes back while a payment travels wants to see that one.
  useEffect(() => {
    if (open && !tx) setShown(payouts.find((p) => p.trade === trade?.id && onItsWay(p))?.tx ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const payout = payouts.find((p) => p.tx === (tx ?? shown));
  return (
    <Dialog wide open={open} onClose={onClose} title={payout ? (payout.trade ? "Sold and sent" : "Sent") : "Send USDC"}>
      {payout ? <Trip payout={payout} onAgain={tx || usdc < 1 ? undefined : () => setShown(null)} onClose={onClose} /> : !tx && <Form trade={trade} onSent={setShown} />}
    </Dialog>
  );
}

/** The way in from the balance on Home. */
export function SendButton({ className }: { className: string }) {
  const [open, setOpen] = useState(false);
  if (!client.at.payout) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>Send USDC</button>
      <PayoutDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** The way in from a finished sale, with what was already sent from it. */
export function PayoutRow({ trade, onOpen }: { trade: Trade; onOpen: () => void }) {
  const { payouts } = useEbb();
  if (!client.at.payout) return null;
  const sent = payouts.filter((p) => p.trade === trade.id);
  return (
    <div className="flex flex-col rounded-[24px] bg-paper p-1.5">
      {/* A sale that was paid out elsewhere has left nothing here to send. */}
      {!sent.some((p) => p.tx === trade.tx) && (
        <button type="button" onClick={onOpen} className="group flex min-h-[60px] items-center gap-3.5 rounded-[20px] px-3 py-2 text-left transition-colors hover:bg-raised">
          <span aria-hidden className="flex shrink-0 *:ring-2 *:ring-paper [&>*+*]:-ml-2">{(["base", "ethereum", "arbitrum"] as const).map((n) => <ChainIcon key={n} name={n} size={26} />)}</span>
          <span className="flex-1">
            <span className="block text-[15px] font-medium">Send it to another network</span>
            <span className="block text-[14px] text-muted">Base, Ethereum and four more</span>
          </span>
          <ChevronRightIcon size={18} className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
        </button>
      )}
      {sent.map((p) => (
        <p key={p.tx} role="status" className="tabular flex min-h-11 items-center justify-between gap-3 px-3 text-[14px]">
          <span>{money(p.got ?? p.amount)} USDC {p.arrived ? (p.got ? `arrived on ${chainName(networkOf(p))}` : `sent to ${chainName(networkOf(p))}, minus the fee`) : p.failed ? "was not delivered" : `is on its way to ${chainName(networkOf(p))}`}</span>
          {p.arrived ? (
            <a href={arrivalUrl(networkOf(p), p.arrived)} target="_blank" rel="noreferrer" className="relative text-link underline underline-offset-3 after:absolute after:-inset-x-2 after:-inset-y-3">See it</a>
          ) : (
            <Hash value={p.tx} />
          )}
        </p>
      ))}
    </div>
  );
}
