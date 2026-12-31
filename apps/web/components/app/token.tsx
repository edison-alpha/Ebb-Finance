"use client";

import { type NetworkId, networks } from "@ebb/sdk";
import { demoLines } from "@ebb/sdk/funds";
import { CheckIcon } from "@moebicon/pro/icons/check";
import { ChevronDownIcon } from "@moebicon/pro/icons/chevron-down";
import { SearchIcon } from "@moebicon/pro/icons/search";
import { type ReactNode, useState } from "react";
import { PriceHover } from "@/components/app/price-hover";
import { Dialog, Skeleton, TokenTag } from "@/components/app/ui";
import { type Chain, ChainIcon, FundToken } from "@/components/icons/brand";
import { money, priceText } from "@/lib/app/model";
import { client, useEbb } from "@/lib/app/store";
import { shortAddress } from "@/lib/app/wallets";

export const chainName = (chain: Chain) => (chain === "stellar" ? "Stellar" : networks[chain].name);
export const everyNetwork = Object.keys(networks) as NetworkId[];

/** A token's icon with the network it is on in the corner. */
const Badged = ({ icon, chain, large }: { icon: ReactNode; chain: Chain; large?: boolean }) => (
  <span aria-hidden className="relative shrink-0">
    {icon}
    <span className="absolute -bottom-1 -right-1 rounded-full bg-card p-0.5"><ChainIcon name={chain} size={large ? 14 : 12} /></span>
  </span>
);

const Face = ({ icon, code, chain }: { icon: ReactNode; code: string; chain: Chain }) => (
  <>
    <Badged icon={icon} chain={chain} />
    <span className="flex flex-col text-left leading-tight">
      {code} <span className="text-[12px] font-normal text-muted">{chainName(chain)}</span>
    </span>
  </>
);

/** USDC, with the network it is on. */
export const UsdcOn = ({ chain }: { chain: Chain }) => (
  <TokenTag><Face icon={<ChainIcon name="usdc" size={28} />} code="USDC" chain={chain} /></TokenTag>
);

type Option<T> = { value: T; icon: (size: number) => ReactNode; code: string; /** Its name in the window, when the code is not enough. */ title?: string; chain: Chain; name: string; /** What a search can also find it by. */ also?: string; note?: ReactNode };

/** Opens a long list where the picked row is. */
const toPicked = (list: HTMLUListElement | null) => {
  const row = list?.querySelector<HTMLElement>("[aria-pressed=true]")?.closest("li");
  if (list && row) list.scrollTop = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2;
};

/** The token inside an amount box. It opens a window with everything that can stand there. */
function TokenPicker<T extends string>({ label, title, value, options, onPick, search, hover }: { label: string; title: string; value: T; options: Option<T>[]; onPick: (value: T) => void; search?: string; /** Shows a fund's price while the mouse is on it. */ hover?: boolean }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const picked = options.find((o) => o.value === value)!;
  const want = text.trim().toLowerCase();
  const found = options.filter((o) => `${o.code} ${o.name} ${o.also ?? ""}`.toLowerCase().includes(want));
  const priced = (o: Option<T>, inside: ReactNode, className?: string) => (hover ? <PriceHover code={o.code} className={className}>{inside}</PriceHover> : inside);
  return (
    <>
      {priced(picked, <button
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        onClick={() => { setText(""); setOpen(true); }}
        className="flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-transparent bg-raised py-1.5 pl-2 pr-3 text-[15px] font-medium transition-[background-color,scale] hover:bg-[#404040] active:scale-[0.97] in-[[data-outlined]]:border-line in-[[data-outlined]]:bg-ink in-[[data-outlined]]:hover:bg-paper"
      >
        <Face icon={picked.icon(28)} code={picked.code} chain={picked.chain} />
        <ChevronDownIcon size={16} className="shrink-0 text-muted" />
      </button>, "shrink-0")}
      <Dialog open={open} onClose={() => setOpen(false)} title={title} wide={!!search}>
        {search && (
          <label className="flex min-h-12 items-center gap-3 rounded-[14px] bg-paper px-4 ring-2 ring-inset ring-transparent transition-shadow focus-within:ring-link">
            <SearchIcon size={18} className="shrink-0 text-muted" />
            <span className="sr-only">{search}</span>
            <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={search} autoComplete="off" spellCheck={false} className="w-full min-w-0 bg-transparent text-[16px] outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden" />
          </label>
        )}
        {/* The search stays, and only the list moves. Its height does not follow what is found. */}
        <ul ref={toPicked} data-lenis-prevent className={`-mx-3 -mb-2 flex flex-col gap-0.5 ${search ? "scroller relative h-[min(334px,46svh)] overflow-y-auto overscroll-contain" : ""}`}>
          {found.map((o) => (
            <li key={o.value}>
              {priced(o, <button
                type="button"
                aria-pressed={o.value === value}
                onClick={() => { onPick(o.value); setOpen(false); }}
                className={`flex min-h-[54px] w-full items-center gap-3.5 rounded-[12px] px-3 py-2 text-left transition-colors ${o.value === value ? "bg-link/14" : "hover:bg-paper"}`}
              >
                <Badged icon={o.icon(36)} chain={o.chain} large />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-medium">{o.title ?? o.code}</span>
                  <span className="block text-[13px] text-muted">{o.name}</span>
                </span>
                {o.note && <span className="tabular shrink-0 text-right text-[14px]">{o.note}</span>}
                <span className="w-[18px] shrink-0">{o.value === value && <CheckIcon size={18} className="text-link" />}</span>
              </button>)}
            </li>
          ))}
          {!found.length && <li role="status" className="px-3 py-6 text-center text-[14px] text-muted">No fund here is called “{text.trim()}”. Try BENJI or Ondo.</li>}
        </ul>
      </Dialog>
    </>
  );
}

/** The fund inside an amount box. Changing it changes every page. */
export function FundPicker() {
  const ebb = useEbb();
  return (
    <TokenPicker
      label={`Fund: ${ebb.fund.code}, ${ebb.fund.name}. Change it`}
      title="Choose a fund"
      hover
      search="Search by name or address"
      value={ebb.fund.code}
      onPick={ebb.pick}
      options={ebb.funds.map(({ code, name, token }) => ({
        value: code,
        icon: (size: number) => <FundToken code={code} size={size} />,
        code,
        chain: "stellar" as const,
        name: `${name}, ${shortAddress(token)}`,
        also: `${token} ${demoLines[code].owns}`,
        note: <>{ebb.priceOf(code) ? priceText(ebb.navOf(code)) : <Skeleton className="h-3 w-[56px]" />}{ebb.counted && <span className="block text-[12px] text-muted">{money(ebb.sharesOf(code), 0)} held</span>}</>,
      }))}
    />
  );
}

/** The network the money of a sale should end up on. */
export function NetworkPicker({ to, onPick }: { to: Chain; onPick: (to: Chain) => void }) {
  if (!client.at.payout) return <UsdcOn chain="stellar" />;
  const icon = (size: number) => <ChainIcon name="usdc" size={size} />;
  const chains: Chain[] = ["stellar", ...everyNetwork];
  return (
    <TokenPicker
      label={`Receive USDC on ${chainName(to)}. Change it`}
      title="Receive USDC on"
      value={to}
      onPick={onPick}
      options={chains.map((chain) => ({
        value: chain, icon, chain, code: "USDC", title: chainName(chain), name: chain === "stellar" ? "In your wallet, with the sale" : "Any address, with the sale",
      }))}
    />
  );
}
