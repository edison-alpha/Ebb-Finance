"use client";

import type { LastSale as Sale } from "@ebb/sdk";
import { useEffect, useState } from "react";
import { ArrowIcon, FundToken } from "@/components/icons/brand";
import { links, usd } from "@/lib/site";

const EVERY = 60_000;
const amount = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const ago = (at: number) => {
  const minutes = Math.round((Date.now() - at) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  return minutes < 2_880 ? `${Math.round(minutes / 60)} h ago` : `${Math.round(minutes / 1_440)} days ago`;
};

/** The newest sale on Ebb, with its transaction. A failed read never hides an older answer. */
export function LastSale() {
  const [sale, setSale] = useState<Sale | null>();
  useEffect(() => {
    const stop = new AbortController();
    const load = async () => {
      try {
        const answer = await fetch("/api/last-sale", { signal: stop.signal });
        if (!answer.ok) throw new Error(String(answer.status));
        setSale(await answer.json());
      } catch {
        if (!stop.signal.aborted) setSale((old) => old ?? null);
      }
    };
    void load();
    const id = setInterval(load, EVERY);
    return () => {
      stop.abort();
      clearInterval(id);
    };
  }, []);

  return (
    <a
      data-tag
      href={sale ? `${links.explorer}/tx/${sale.tx}` : links.contract}
      target="_blank"
      rel="noreferrer"
      className="group/btn tabular flex min-h-[62px] items-center gap-3 rounded-[18px] border border-white/15 bg-ink/45 py-2.5 pl-3 pr-4 text-[14px] leading-tight backdrop-blur-md transition-colors hover:bg-ink/70 max-sm:w-full"
    >
      <FundToken code={sale?.fund ?? "BENJI"} size={36} />
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] text-white/75">{sale ? `Last sale on testnet, ${ago(sale.at)}` : sale === null ? "Sales on Stellar’s test network" : "Reading the last sale…"}</span>
        <span className="block pt-1 font-medium">
          {sale ? <>{amount(sale.shares)} {sale.fund} for <span className="text-aqua">{usd(sale.usdc)} USDC</span></> : sale === null ? "See them on the explorer" : <span className="block h-[1em] w-52 rounded bg-white/15" />}
        </span>
      </span>
      <ArrowIcon />
    </a>
  );
}
