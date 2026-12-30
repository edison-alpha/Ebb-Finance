"use client";

import type { OrderDays } from "@ebb/sdk";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Buy } from "@/components/app/buy";
import { Sell } from "@/components/app/sell";
import type { Control, Side, Slip } from "@/components/app/trade-side";

const paths: Record<Side, string> = { sell: "/exit", buy: "/earn" };

/** One page with two sides. Each side keeps its own address, so links to either still work. */
export function Trade() {
  const side: Side = usePathname().startsWith(paths.buy) ? "buy" : "sell";
  const [text, setText] = useState("10000");
  const [pressed, setPressed] = useState<Control | null>(null);
  const [slip, setSlip] = useState<Slip>("0.1");
  const [days, setDays] = useState<OrderDays>(7);
  const [settings, setSettings] = useState(false);

  useEffect(() => {
    // Home hands over the amount typed there.
    const amount = new URLSearchParams(location.search).get("amount");
    if (amount && /^\d{1,9}(\.\d{1,2})?$/.test(amount)) setText(Number(amount) ? amount : "");
  }, []);

  const turn = (to: Side, by: Control) => {
    setPressed(by);
    // Changes the address without loading a page, so the amount stays.
    history.replaceState(null, "", paths[to]);
  };
  const t = { text, setText, side, turn, pressed, slip, setSlip, days, setDays, settings, setSettings };
  return side === "sell" ? <Sell t={t} /> : <Buy t={t} />;
}
