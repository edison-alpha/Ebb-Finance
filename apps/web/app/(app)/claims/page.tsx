"use client";

import { ArrowRightIcon } from "@moebicon/pro/icons/arrow-right";
import { CalendarDaysIcon } from "@moebicon/pro/icons/calendar-days";
import { FilterIcon } from "@moebicon/pro/icons/filter";
import { SearchIcon } from "@moebicon/pro/icons/search";
import { motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { type Item, saysItem, type Side, useActivity } from "@/components/app/activity";
import { Orders } from "@/components/app/book";
import { DropPick } from "@/components/app/drop-pick";
import { ease } from "@/components/app/moves";
import { PayoutDialog } from "@/components/app/payout";
import { Action, Figures, Hash, Page, Skeleton } from "@/components/app/ui";
import { clockTime, day, money, pctText, type Trade, waitDays } from "@/lib/app/model";
import { useEbb } from "@/lib/app/store";
import { useNow } from "@/lib/app/use-now";

type Type = "all" | "sell" | "buy" | "sent";
type Time = "all" | "1" | "7" | "30";

const types: { value: Type; label: string }[] = [{ value: "all", label: "All types" }, { value: "sell", label: "Sold" }, { value: "buy", label: "Bought" }, { value: "sent", label: "Sent" }];
const times: { value: Time; label: string }[] = [{ value: "all", label: "All time" }, { value: "1", label: "Last 24 hours" }, { value: "7", label: "Last 7 days" }, { value: "30", label: "Last 30 days" }];

const empty: Record<Type, { text: string; href: string; action: string }> = {
  all: { text: "Nothing has moved yet. Your first sale or purchase shows up here.", href: "/exit", action: "Sell fund shares" },
  sell: { text: "You have not sold any shares yet.", href: "/exit", action: "Sell fund shares" },
  buy: { text: "You have not bought any shares yet.", href: "/earn", action: "Buy fund shares" },
  sent: { text: "You have not sent any USDC to another network from this browser.", href: "/home", action: "Send it from Home" },
};

/** How many rows show at first, and how many more each time. */
const STEP = 10;

const sum = (trades: Trade[], key: "usdc" | "shares") => trades.reduce((n, t) => n + t[key], 0);

const columns = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 md:grid-cols-[120px_minmax(0,1fr)_minmax(0,2.1fr)_150px]";

const Amount = ({ side, className = "" }: { side: Side; className?: string }) => (
  <span className={`flex min-w-0 items-center gap-3 ${className}`}>
    <span aria-hidden className="shrink-0 max-md:hidden">{side.icon(32)}</span>
    <span className="min-w-0">
      <span className="block truncate">{side.text}</span>
      {side.note && <span className="block text-[13px] text-muted">{side.note}</span>}
    </span>
  </span>
);

/** One line of the table. Pressing it anywhere opens its receipt; only the transaction goes to the explorer. */
function Line({ item: i, place, view, onOpen }: { item: Item; /** Its place among the rows that came in together. */ place: number; /** What is filtered on. The rows slide to their new places when it changes. */ view: string; onOpen: () => void }) {
  const says = saysItem(i);
  const cover = "absolute inset-0 rounded-[20px] focus-visible:!-outline-offset-2";
  return (
    <motion.li layout="position" layoutDependency={view} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease, delay: place * 0.03, layout: { duration: 0.3, ease } }} className={`tabular relative ${columns} min-h-[68px] rounded-[20px] px-4 py-2.5 text-[15px] transition-colors hover:bg-card sm:px-5`}>
      {i.payout ? <button type="button" aria-label={says} onClick={onOpen} className={cover} /> : <Link href={`/claims/${i.id}`} aria-label={says} className={cover} />}
      <span className="pointer-events-none text-[14px] text-muted max-md:hidden">
        {day(i.at)}
        <span className="block text-[13px]">{clockTime(i.at)}</span>
      </span>
      <span className="pointer-events-none flex min-w-0 items-center gap-3">
        <span aria-hidden className="shrink-0 text-muted max-md:hidden">{i.icon}</span>
        <span aria-hidden className="shrink-0 md:hidden">{i.got.icon(36)}</span>
        <span className="min-w-0">
          <span className="block font-medium">{i.title}</span>
          <span className={`block text-[13px] ${i.tone ?? "text-muted"}`}>{i.note}<span className="text-muted md:hidden">{`, ${day(i.at)}`}</span></span>
        </span>
      </span>
      <span className="pointer-events-none min-w-0 font-medium md:grid md:grid-cols-[minmax(0,1fr)_24px_minmax(0,1fr)] md:items-center md:gap-3 max-md:flex max-md:flex-col-reverse max-md:text-right">
        <Amount side={i.gave} className="max-md:justify-end max-md:text-[13px] max-md:font-normal max-md:text-muted" />
        <ArrowRightIcon aria-hidden size={18} className="text-muted max-md:hidden" />
        <Amount side={i.got} className="max-md:justify-end" />
      </span>
      <span className="relative justify-self-start max-md:hidden"><Hash value={i.tx} /></span>
    </motion.li>
  );
}

export default function ActivityPage() {
  const ebb = useEbb();
  const now = useNow();
  const [type, setType] = useState<Type>("all");
  const [time, setTime] = useState<Time>("all");
  const [text, setText] = useState("");
  const [shown, setShown] = useState(STEP);
  /** The payment whose trip is open. */
  const [trip, setTrip] = useState<string | null>(null);

  const all = useActivity();
  const ofType = all.filter((i) => type === "all" || i.type === type);
  const since = time === "all" || now === null ? 0 : now - Number(time) * 86_400_000;
  // "10000" finds "10,000.00" as well.
  const plain = (s: string) => s.toLowerCase().replace(/,/g, "");
  const want = plain(text.trim());
  const items = ofType.filter((i) => i.at >= since && plain(`${i.title} ${i.note} ${i.gave.text} ${i.got.text} ${i.tx} ${i.also}`).includes(want));
  const sold = ebb.trades.filter((t) => t.side === "sell");
  const showAll = () => { setType("all"); setTime("all"); setText(""); };

  return (
    <Page title="Your activity" body="What you sold, bought and sent, and what is still waiting.">
      {ebb.connected && !ebb.counted ? (
        <Figures items={["From your sales", "You bought", "Average cost of selling"].map((label) => [label, <Skeleton key={label} className="h-[0.8em] w-[5em]" />])} />
      ) : ebb.ready && ebb.trades.length > 0 && (
        <Figures
          items={[
            ["From your sales", `${money(sum(sold, "usdc"), 0)} USDC`],
            ["You bought", `${money(sum(ebb.trades.filter((t) => t.side === "buy"), "shares"), 0)} shares`],
            ...(sold.length ? [["Average cost of selling", pctText(sold.reduce((n, t) => n + t.bps * t.shares, 0) / sum(sold, "shares"))] as [string, string]] : []),
          ]}
        />
      )}

      <Orders wait={now === null ? 1 : waitDays(now)} />

      <section aria-label="Everything that moved" className="flex flex-col gap-4 pt-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <DropPick label="Type" icon={<FilterIcon size={18} />} value={type} options={types} onPick={(v) => { setType(v); setShown(STEP); }} />
          <DropPick label="Time" icon={<CalendarDaysIcon size={18} />} value={time} options={times} onPick={(v) => { setTime(v); setShown(STEP); }} />
          <label className="flex min-h-11 items-center gap-2.5 rounded-full bg-card ring-inset focus-within:ring-2 focus-within:ring-link px-3.5 transition-colors max-sm:w-full sm:ml-auto sm:w-[280px]">
            <SearchIcon size={18} className="shrink-0 text-muted" />
            <span className="sr-only">Search activity</span>
            <input type="search" value={text} onChange={(e) => { setText(e.target.value); setShown(STEP); }} placeholder="Search activity" autoComplete="off" spellCheck={false} className="w-full min-w-0 bg-transparent text-[16px] outline-none placeholder:text-muted sm:text-[14px] [&::-webkit-search-cancel-button]:hidden" />
          </label>
        </div>

        <div>
          <div aria-hidden className={`${columns} rounded-[20px] bg-card px-5 py-3 text-[13px] text-muted max-md:hidden`}>
            <span>Time</span><span>Type</span><span>Amount</span><span>Transaction</span>
          </div>
          {!ebb.ready || (ebb.connected && !ebb.counted) ? (
            <div role="status" className="flex flex-col gap-2 pt-2.5">
              <span className="sr-only">Loading your activity…</span>
              {[0, 1, 2, 3].map((i) => <span key={i} aria-hidden className="h-[60px] animate-pulse rounded-[20px] bg-card" />)}
            </div>
          ) : items.length ? (
            <ul className="pt-1.5">{items.slice(0, shown).map((i, n) => <Line key={`${i.type}-${i.id}`} item={i} place={n % STEP} view={`${type} ${time} ${want}`} onOpen={() => setTrip(i.tx)} />)}</ul>
          ) : (
            <div role="status" className="flex flex-col items-center gap-2 px-5 py-10 text-center">
              <p className="text-muted">{ofType.length ? "Nothing here matches your search and filters." : empty[type].text}</p>
              {ofType.length ? (
                <button type="button" onClick={showAll} className="min-h-11 text-link underline underline-offset-3">Show everything</button>
              ) : (
                <Link href={empty[type].href} className="inline-flex min-h-11 items-center text-link underline underline-offset-3">{empty[type].action}</Link>
              )}
            </div>
          )}
          {items.length > shown && (
            <div className="flex flex-col items-center gap-2 pt-4">
              <Action tone="paper" onClick={() => setShown(shown + STEP)}>Show more</Action>
              <p className="tabular text-[13px] text-muted">{shown} of {items.length}</p>
            </div>
          )}
        </div>
      </section>
      <PayoutDialog tx={trip ?? undefined} open={!!trip} onClose={() => setTrip(null)} />
    </Page>
  );
}
