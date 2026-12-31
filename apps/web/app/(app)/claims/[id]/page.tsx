"use client";

import { ArrowLeftIcon } from "@moebicon/pro/icons/arrow-left";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Fills } from "@/components/app/book";
import { PayoutDialog, PayoutRow } from "@/components/app/payout";
import { Action, Hash, Notice, Page, Pair, Panel, Row, TradePill } from "@/components/app/ui";
import { money, pctText, receiptName, when } from "@/lib/app/model";
import { useAct, useEbb, waitingFor } from "@/lib/app/store";
import { NAV } from "@/lib/site";

export default function ReceiptPage() {
  const { id } = useParams<{ id: string }>();
  const ebb = useEbb();
  const trade = ebb.trades.find((t) => t.id === id);
  const act = useAct();
  const [sending, setSending] = useState(false);

  const back = (
    <Link href="/claims" className="-mb-2 flex min-h-11 items-center gap-1.5 self-start text-[15px] text-muted hover:text-brand">
      <ArrowLeftIcon size={17} /> All activity
    </Link>
  );

  if (!ebb.ready || (ebb.connected && !ebb.loaded)) return <Page back={back} title={`Receipt ${receiptName(id)}`} body="Loading the receipt…">{null}</Page>;
  if (!trade) return <Page back={back} title="Receipt not found" body="Only the account that made a trade sees its receipt here. Connect that account and open this page again.">{null}</Page>;

  const sale = trade.side === "sell";
  const { fund } = trade;
  const gone = trade.shares > ebb.sharesOf(fund);
  const gain = trade.shares * NAV - trade.usdc;
  const moves = trade.byFund
    ? [[`${fund}, you to the fund`, `${money(trade.shares)} ${fund}`], ["USDC, the fund to you", `${money(trade.usdc)} USDC`]]
    : sale
    ? [[`${fund}, you to the buyers`, `${money(trade.shares)} ${fund}`], ["USDC, the buyers to you", `${money(trade.usdc)} USDC`], ["USDC, fee to Ebb", `${money(trade.fee)} USDC`]]
    : [["USDC, you to the seller", `${money(trade.usdc)} USDC`], [`${fund}, the seller to you`, `${money(trade.shares)} ${fund}`]];

  return (
    <Page
      back={back}
      title={`Receipt ${receiptName(trade.id)}`}
      body={trade.byFund ? "No buyer took these shares, so the fund paid for them. You did not have to do anything." : sale ? "A finished sale. Nothing to repay and nothing left to wait for." : trade.redeemed ? "You redeemed these shares at the fund, for the full price." : "These shares are yours, with what the fund earns and its risk."}
    >
      <div className="grid items-start gap-5 lg:grid-cols-2">
      <Panel className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center gap-3 [&>:last-child]:ml-auto">
          <Pair trade={trade} />
          <p className="tabular text-[32px] leading-tight tracking-[-0.035em]">{sale ? `${money(trade.usdc)} USDC` : `${money(trade.shares)} ${fund}`}</p>
          <TradePill trade={trade} />
        </div>
        <div>
          <h2 className="pb-1 text-[17px] font-medium">Moved together, in one transaction</h2>
          <dl className="divide-y divide-line">
            {moves.map(([label, value]) => <Row key={label} label={label}>{value}</Row>)}
            <Row label="When">{when(trade.createdAt)}</Row>
            <Row label="Transaction"><Hash value={trade.tx} /></Row>
          </dl>
        </div>
        {sale && <PayoutRow trade={trade} onOpen={() => setSending(true)} />}
      </Panel>

      <Panel className="flex flex-col gap-4">
        <h2 className="tabular text-[17px] font-medium">
          {trade.byFund ? "Paid at the full price, without a fee" : sale ? `Who bought, and the ${pctText(trade.bps)} it cost` : trade.bps ? `Bought at ${pctText(trade.bps)} off` : "Bought at full price"}
        </h2>
        {trade.byFund ? (
          <dl>
            <Row label="Paid by">The fund itself</Row>
            <Row label="Worth at full price">{money(trade.shares * NAV)} USDC</Row>
            <Row label="Ebb’s fee">None</Row>
          </dl>
        ) : sale ? <Fills fills={trade.fills} fee={trade.fee} filled={trade.shares * NAV} /> : (
          <dl>
            <Row label="Seller">{trade.fills[0].who}</Row>
            <Row label="Worth at full price">{money(trade.shares * NAV)} USDC</Row>
            <Row label={trade.redeemed ? "You earned" : "You saved"} strong>{money(gain)} USDC</Row>
            {trade.redeemed && <Row label="Redeemed"><Hash value={trade.redeemed.tx} /></Row>}
          </dl>
        )}
        {!sale && !trade.redeemed && ebb.connected && (
          <Action tone="paper" disabled={act.busy || gone} onClick={() => act.run(() => ebb.redeem(fund, trade.shares))}>
            {act.busy ? waitingFor(ebb.wallet) : gone ? "You have sold these shares" : "Redeem at the fund"}
          </Action>
        )}
        {act.error && <Notice tone="bad">{act.error}</Notice>}
      </Panel>
      </div>
      <p className="text-center text-[13px] text-muted">Settled on Stellar testnet. Open the transaction to check it yourself.</p>
      {sale && <PayoutDialog trade={trade} open={sending} onClose={() => setSending(false)} />}
    </Page>
  );
}
