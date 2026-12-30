"use client";

import { demoLines } from "@ebb/sdk/funds";
import { Dropdown } from "@/components/app/ui";
import { ChainIcon, FundToken } from "@/components/icons/brand";
import { money, pctText, quote } from "@/lib/app/model";
import { useEbb } from "@/lib/app/store";

/** The fund inside an amount box. Changing it changes every page. */
export function FundPicker() {
  const ebb = useEbb();
  return (
    <Dropdown
      label={`Fund: ${ebb.fund.code}, ${ebb.fund.name}`}
      value={ebb.fund.code}
      onChange={ebb.pick}
      menu="w-[272px]"
      className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-white pl-1.5 pr-3 text-[15px] font-medium transition-shadow hover:shadow-[0_1px_4px_#0b0a1f26]"
      options={ebb.funds.map(({ code, name }) => ({
        value: code,
        label: <><FundToken code={code} size={26} /> {code}</>,
        detail: <span className="min-w-0 flex-1 truncate text-right text-[13px] text-muted">{ebb.connected && ebb.sharesOf(code) ? <span className="tabular">{money(ebb.sharesOf(code), 0)}</span> : name}</span>,
      }))}
    />
  );
}

/** Every pair side by side: what a sale costs now, and who is waiting to buy. Picking one sets the page. */
export function FundList({ shares, now }: { shares: number; now: number | null }) {
  const ebb = useEbb();
  const ready = now !== null && ebb.loaded;
  const columns = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]";
  return (
    <section aria-label="Pairs" className="overflow-hidden rounded-card border border-line bg-white">
      <div className="px-5 pb-3 pt-5 sm:px-6">
        <h2 className="text-[19px] font-medium leading-snug tracking-[-0.02em]">Pairs you can trade</h2>
        <p className="max-w-[72ch] pt-0.5 text-[14px] text-muted">Each pair swaps shares of one fund for USDC, digital dollars. These are Ebb’s testnet versions of real funds, set at 1 USDC a share. Their issuers are not involved.</p>
        <p className="tabular pt-3 text-right text-[13px] text-muted md:hidden">Selling {money(shares, 0)} costs</p>
      </div>
      <div aria-hidden className={`${columns} bg-paper px-5 py-2.5 text-[13px] text-muted max-md:hidden sm:px-6`}>
        <span>Pair</span>
        <span>What the fund owns</span>
        <span className="text-right">Selling {money(shares, 0)} costs</span>
        <span className="text-right">Buyers have</span>
        <span className="text-right">You hold</span>
      </div>
      <ul className="divide-y divide-line">
        {ebb.funds.map(({ code, name }) => {
          const bids = ebb.bidsOf(code);
          const q = ready ? quote(shares, bids, now) : null;
          const on = code === ebb.fund.code;
          const cost = !q ? "…" : q.short > 0 ? "Not enough buyers" : pctText(q.bps);
          return (
            <li key={code}>
              <button type="button" aria-pressed={on} onClick={() => ebb.pick(code)} className={`tabular ${columns} w-full px-5 py-3 text-left text-[15px] transition-colors sm:px-6 ${on ? "bg-brand/8" : "hover:bg-paper"}`}>
                <span className="flex min-w-0 items-center gap-3">
                  <span aria-hidden className="relative mr-1 shrink-0">
                    <FundToken code={code} size={40} />
                    <span className="absolute -bottom-1 -right-1.5 rounded-full ring-2 ring-white"><ChainIcon name="usdc" size={20} /></span>
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium"><span className="whitespace-nowrap">{code} / USDC</span>{on && <span className="pl-2 text-[13px] font-normal text-brand">Picked</span>}</span>
                    <span className="block text-[13px] text-muted">{name}<span className="md:hidden">, {demoLines[code].owns}</span></span>
                  </span>
                </span>
                <span className="text-[14px] text-muted max-md:hidden">{demoLines[code].owns}</span>
                <span className="text-right">
                  {cost}
                  {q && q.short === 0 && <span className="block text-[13px] text-muted">{money(q.gross - q.out)} USDC</span>}
                </span>
                <span className="text-right text-muted max-md:hidden">{ready ? `${money(bids.reduce((n, b) => n + b.usdc, 0), 0)} USDC` : "…"}</span>
                <span className="text-right text-muted max-md:hidden">{ebb.connected ? money(ebb.sharesOf(code), 0) : "0"}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
