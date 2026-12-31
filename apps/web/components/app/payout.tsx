"use client";

import { arrivalUrl, deliveryFee, evmAddress, feeCap, type NetworkId, payoutLimit } from "@ebb/sdk";
import { ArrowDownIcon } from "@moebicon/pro/icons/arrow-down";
import { CheckIcon } from "@moebicon/pro/icons/check";
import { ChevronRightIcon } from "@moebicon/pro/icons/chevron-right";
import { CloseIcon } from "@moebicon/pro/icons/close";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Action, AmountField, amountSize, Dialog, Hash, Notice, Quick, Row } from "@/components/app/ui";
import { chainName, NetworkPicker, UsdcOn } from "@/components/app/token";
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

/** Where the money should go. It wraps instead of scrolling, so the whole address can be checked. */
export function AddressField({ network, value, onChange, says }: { network: NetworkId; value: string; onChange: (raw: string) => void; says?: string }) {
  const id = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const bad = value !== "" && !evmAddress(value);
  const enter = (raw: string) => onChange(raw.replace(/\s/g, ""));
  const paste = () => navigator.clipboard.readText().then(enter, () => {}).finally(() => field.current?.focus());
  return (
    <div className={`rounded-[20px] bg-paper p-4 ring-2 ring-inset transition-shadow sm:px-5 ${bad ? "ring-[#d9493f]" : "ring-transparent focus-within:ring-brand"}`}>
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
      <p id={`${id}-says`} aria-live="polite" className={`tabular pt-1.5 text-[13px] ${bad ? "text-[#a3211b]" : "text-muted"}`}>
        {bad ? `That is not an address on ${chainName(network)}. Check it for typos.` : `${says ? `${says} ` : ""}A payment to a wrong address cannot be undone.`}
      </p>
    </div>
  );
}

/** A payment drawn as the trip it makes, followed until Circle has delivered it. */
function Trip({ payout, onAgain, onClose }: { payout: Payout; onAgain?: () => void; onClose: () => void }) {
  const now = useNow();
  const { tx, to, amount, at, arrived, failed, trade } = payout;
  const network = networkOf(payout);
  const there = chainName(network);
  const slow = !!now && now - at > SLOW;
  const stop = "grid size-16 shrink-0 place-items-center rounded-[20px] bg-paper";
  return (
    <>
      <div role="status" className="flex flex-col items-center gap-5 pt-2 text-center">
        <div aria-hidden className="flex w-full max-w-[280px] items-center">
          <span className={stop}><ChainIcon name="stellar" size={32} /></span>
          <span className={`h-0.5 flex-1 ${arrived ? "bg-mint" : failed ? "bg-[#d9493f]" : "dash-flow"}`} />
          <span className={`grid size-9 shrink-0 place-items-center rounded-full ${arrived ? "bg-mint text-white" : failed ? "bg-[#a3211b] text-white" : "bg-paper"}`}>
            {arrived ? <CheckIcon size={18} strokeWidth={2.6} animate /> : failed ? <CloseIcon size={18} strokeWidth={2.6} /> : <ChainIcon name="usdc" size={24} />}
          </span>
          <span className={`h-0.5 flex-1 ${arrived ? "bg-mint" : failed ? "bg-line" : "dash-flow"}`} />
          <span className={stop}><ChainIcon name={network} size={32} /></span>
        </div>
        <div className="flex flex-col gap-1">
          <p className="tabular text-[32px] leading-tight tracking-[-0.035em]">{money(amount)} USDC</p>
          <p className="text-[15px] font-medium">{arrived ? `Arrived on ${there}` : failed ? "Not delivered" : `On its way to ${there}`}</p>
          <p className="text-[14px] text-muted">
            {arrived
              ? "Circle has taken its fee from this amount."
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
        {arrived && (
          <Row label={`Reached ${there}`}>
            <a href={arrivalUrl(network, arrived)} target="_blank" rel="noreferrer" className="relative font-mono text-[12px] text-brand underline underline-offset-3 after:absolute after:-inset-x-2 after:-inset-y-3.5">
              {arrived.slice(0, 10)}…{arrived.slice(-4)}
            </a>
          </Row>
        )}
      </dl>
      <div className="flex flex-col gap-1">
        <Action className="!min-h-[54px] !text-[16px]" onClick={onClose}>{onItsWay(payout) ? "Close" : "Done"}</Action>
        {!onItsWay(payout) && onAgain && (
          <button type="button" onClick={onAgain} className="min-h-11 rounded-[12px] text-[15px] text-brand hover:underline">Send more</button>
        )}
        {trade && !onAgain && <Link href={`/claims/${trade}`} className="inline-flex min-h-11 items-center justify-center text-[15px] text-brand hover:underline">See the receipt of the sale</Link>}
      </div>
    </>
  );
}

function Form({ trade, onSent }: { trade?: Trade; onSent: (tx: string) => void }) {
  const ebb = useEbb();
  const act = useAct();
  const id = useId();
  const last = ebb.payouts.at(-1);
  const [network, setNetwork] = useState<NetworkId>(last ? networkOf(last) : "base");
  const [terms, setTerms] = useState<{ network: NetworkId; fee: number; limit: number } | null>(null);
  const [to, setTo] = useState(last?.to ?? "");
  const [typed, setTyped] = useState<string | null>(null);

  const ask = () =>
    act.run(async () => {
      const [fee, limit] = await Promise.all([deliveryFee(network), payoutLimit(client)]);
      setTerms({ network, fee, limit });
    });
  useEffect(() => {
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
  const badAmount = amount > most ? (most < Math.floor(ebb.usdc * 100) / 100 ? `Our test reserve has ${money(most)} left` : `You have ${money(most)}`) : amount > 0 && amount <= cap ? `More than the ${money(cap)} fee` : null;
  // The fee on screen may still be the last network's.
  const ready = !!evmAddress(to) && !badAmount && amount > 0 && terms.network === network;
  const send = () =>
    act.run(async () => onSent(await ebb.sendAway(trade?.id, amount, { network, to, fee: terms.fee })));

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready && !act.busy) void send();
      }}
    >
      <div className="flex flex-col gap-1.5">
        <AmountField
          id={`${id}-amount`}
          label="From"
          value={text}
          onChange={(raw) => { setTyped(raw); act.clear(); }}
          invalid={!!badAmount}
          token={<UsdcOn chain="stellar" />}
          foot={
            <>
              <span aria-live="polite" className={`tabular ${badAmount ? "text-[#a3211b]" : ""}`}>{badAmount ?? `Balance ${money(ebb.usdc)}`}</span>
              <Quick onClick={() => setTyped(String(most))}>Max</Quick>
            </>
          }
        />
        <span aria-hidden className="relative z-10 -my-6 grid size-11 place-items-center self-center rounded-[15px] border-4 border-white bg-brand text-white">
          <ArrowDownIcon size={17} strokeWidth={2.4} />
        </span>
        <div className="rounded-[20px] bg-paper p-4 sm:p-5">
          <p className="text-[14px] text-muted">To, at least</p>
          <div className="mt-1 flex items-center justify-between gap-3">
            <p aria-live="polite" className={`tabular min-w-0 truncate ${amountSize(gets)} tracking-[-0.035em] ${amount > cap ? "" : "text-muted/50"}`}>{gets}</p>
            <NetworkPicker away to={network} onPick={(n) => { setNetwork(n); act.clear(); }} />
          </div>
        </div>
        <AddressField network={network} value={to} onChange={(raw) => { setTo(raw); act.clear(); }} />
      </div>
      <dl>
        <Row label="Circle’s fee, at most">{money(cap)} USDC</Row>
        <Row label="Time, usually">{usualTime(network)}</Row>
      </dl>
      {act.error && <Notice tone="bad">{act.error}</Notice>}
      <Action type="submit" className="!min-h-[54px] !text-[16px]" aria-busy={act.busy} disabled={act.busy || !ready}>
        {act.busy ? waitingFor(ebb.wallet) : !amount ? "Enter an amount" : !to ? `Enter your ${chainName(network)} address` : `Send ${money(amount)} USDC`}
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
    <Dialog open={open} onClose={onClose} title={payout ? (payout.trade ? "Sold and sent" : "Sent") : "Send USDC"}>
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
    <div className="flex flex-col rounded-[20px] bg-paper p-1.5">
      {/* A sale that was paid out elsewhere has left nothing here to send. */}
      {!sent.some((p) => p.tx === trade.tx) && (
        <button type="button" onClick={onOpen} className="group flex min-h-[60px] items-center gap-3.5 rounded-[15px] px-3 py-2 text-left transition-colors hover:bg-white">
          <span aria-hidden className="flex shrink-0 *:rounded-[7px] *:ring-2 *:ring-paper [&>*+*]:-ml-2">{(["base", "ethereum", "arbitrum"] as const).map((n) => <ChainIcon key={n} name={n} size={26} />)}</span>
          <span className="flex-1">
            <span className="block text-[15px] font-medium">Send it to another network</span>
            <span className="block text-[14px] text-muted">Base, Ethereum and four more</span>
          </span>
          <ChevronRightIcon size={18} className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
        </button>
      )}
      {sent.map((p) => (
        <p key={p.tx} role="status" className="tabular flex min-h-11 items-center justify-between gap-3 px-3 text-[14px]">
          <span>{money(p.amount)} USDC {p.arrived ? `sent to ${chainName(networkOf(p))}, minus the fee` : p.failed ? "was not delivered" : `is on its way to ${chainName(networkOf(p))}`}</span>
          {p.arrived ? (
            <a href={arrivalUrl(networkOf(p), p.arrived)} target="_blank" rel="noreferrer" className="relative text-brand underline underline-offset-3 after:absolute after:-inset-x-2 after:-inset-y-3">See it</a>
          ) : (
            <Hash value={p.tx} />
          )}
        </p>
      ))}
    </div>
  );
}
