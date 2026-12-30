"use client";

import { ArrowLeftIcon } from "@moebicon/pro/icons/arrow-left";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Fills } from "@/components/app/book";
import { Action, Hash, Page, Pair, Panel, Row, TradePill } from "@/components/app/ui";
import { money, pctText, when } from "@/lib/app/model";
import { useDemo } from "@/lib/app/store";
import { NAV } from "@/lib/site";

export default function ReceiptPage() {
  const { id } = useParams<{ id: string }>();
  const demo = useDemo();
  const trade = demo.trades.find((t) => t.id === Number(id));

  const back = (
    <Link href="/claims" className="-mb-2 flex min-h-11 items-center gap-1.5 self-start text-[15px] text-muted hover:text-brand">
      <ArrowLeftIcon size={17} /> All activity
    </Link>
  );

  if (!demo.ready) return <Page back={back} title={`Receipt #${id}`} body="Loading the receipt…">{null}</Page>;
  if (!trade) return <Page back={back} title="Receipt not found" body={`This browser has no receipt #${id}. Resetting the demo clears old ones.`}>{null}</Page>;

  const sale = trade.side === "sell";
  const gain = trade.shares * NAV - trade.usdc;
  const moves = sale
    ? [["LXF, you to the buyers", `${money(trade.shares)} LXF`], ["USDC, the buyers to you", `${money(trade.usdc)} USDC`], ["USDC, fee to Ebb", `${money(trade.fee)} USDC`]]
    : [["USDC, you to the seller", `${money(trade.usdc)} USDC`], ["LXF, the seller to you", `${money(trade.shares)} LXF`]];

  return (
    <Page
      back={back}
      title={`Receipt #${trade.id}`}
      body={sale ? "A finished sale. Nothing to repay and nothing left to wait for." : trade.redeemed ? "You cashed these shares in at the fund, for the full price." : "These shares are yours, with what the fund earns and its risk."}
    >
      <div className="grid items-start gap-5 lg:grid-cols-2">
      <Panel className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center gap-3 [&>:last-child]:ml-auto">
          <Pair side={trade.side} />
          <p className="tabular text-[32px] leading-tight tracking-[-0.035em]">{sale ? `${money(trade.usdc)} USDC` : `${money(trade.shares)} LXF`}</p>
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
      </Panel>

      <Panel className="flex flex-col gap-4">
        <h2 className="tabular text-[17px] font-medium">
          {sale ? `Who bought, and the ${pctText(trade.bps)} it cost` : trade.bps ? `Bought at ${pctText(trade.bps)} off` : "Bought at full price"}
        </h2>
        {sale ? <Fills fills={trade.fills} fee={trade.fee} filled={trade.shares * NAV} /> : (
          <dl>
            <Row label="Seller">{trade.fills[0].who}</Row>
            <Row label="Worth at full price">{money(trade.shares * NAV)} USDC</Row>
            <Row label={trade.redeemed ? "You earned" : "You saved"} strong>{money(gain)} USDC</Row>
            {trade.redeemed && <Row label="Cashed in"><Hash value={trade.redeemed.tx} /></Row>}
          </dl>
        )}
        {!sale && !trade.redeemed && demo.connected && (
          <Action tone="paper" disabled={trade.shares > demo.lxf} onClick={() => demo.redeem(trade.id)}>
            {trade.shares > demo.lxf ? "You have sold these shares" : "Cash in at the fund (demo)"}
          </Action>
        )}
      </Panel>
      </div>
      <p className="text-center text-[13px] text-muted">This trade and its transaction numbers are simulated.</p>
    </Page>
  );
}
