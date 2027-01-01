"use client";

import { type Depth, depth, EbbError } from "@ebb/sdk";
import { type CSSProperties, type PointerEvent, useEffect, useRef, useState } from "react";
import { FundPicker } from "@/components/app/token";
import { Segmented, Skeleton, useAmount } from "@/components/app/ui";
import { SceneCanvas } from "@/components/art/scene-canvas";
import type { TankLive } from "@/components/art/scenes/tank";
import { money, pctText, priceText } from "@/lib/app/model";
import { client, useEbb } from "@/lib/app/store";

const READ_EVERY = 15_000;
/** Typing and sliding ask once they pause, not for every step. */
const PAUSE = 250;
/** The slider runs from 100 to a million shares, each third of it ten times more than the one before. */
const LOW = 2;
const HIGH = 6;
const quick = [1_000, 10_000, 100_000, 1_000_000];
const discounts = [
  { value: "0", label: "None" },
  { value: "50", label: "0.5%" },
  { value: "100", label: "1%" },
  { value: "200", label: "2%" },
] as const;
type Most = (typeof discounts)[number]["value"];

/** Two figures that count, so the slider lands on amounts a person would say. */
const round = (n: number) => {
  const step = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1);
  return Math.round(n / step) * step;
};
const whole = (n: number) => money(n, Number.isInteger(Math.round(n * 100) / 100) ? 0 : 2);
const tight = (n: number) => (n >= 1_000_000 ? `${n / 1_000_000}M` : `${n / 1_000}k`);

/** Shares per kind of buyer, and what trading firms ask off the full price on average, in basis points. The contract answers in USDC. */
function split(d: Depth) {
  const people = d.atNav / d.nav;
  const firms = Math.max(0, d.sellable - people);
  return { people, firms, left: d.shares - d.sellable, off: firms > 0.005 ? Math.max(0, (1 - d.discounted / (firms * d.nav)) * 10_000) : 0 };
}

/** What the answer means for a loan. `most` is the discount it was asked with, in basis points. */
function verdict(d: Depth, most: number) {
  const within = most ? `within ${most / 100}% off` : "at the full price";
  if (d.shares - d.sellable < 0.01) return { good: true, text: `All ${whole(d.shares)} shares have a buyer ${within}. If a loan against them went bad right now, Ebb could sell them all at once.` };
  // Rounded down, so that the shares we name do have a buyer.
  const safe = Math.floor(d.sellable);
  const larger = most < Number(discounts[discounts.length - 1].value);
  if (!safe) return { good: false, text: `No share has a buyer ${within}. A loan against them could not be liquidated right now.${larger ? " Try a larger discount." : ""}` };
  return { good: false, text: `Only ${money(safe, 0)} of ${whole(d.shares)} shares have a buyer ${within}. Ebb sells all or nothing, so a loan against all of them could not be liquidated right now. Lend against at most ${money(safe, 0)} shares${larger ? ", or try a larger discount" : ""}.` };
}

const loadTank = () => import("@/components/art/scenes/tank");
/** A whole school. */
const FISH = 6;
/** How much of the tank the water fills when every share has a buyer. */
const BRIM = 0.84;
// A little water for a buyer who is there but small.
const height = (part: number) => (part > 0 ? Math.max(part * BRIM, 0.03) : 0);

/** The same tank without WebGL or motion. */
function StillTank({ people, firms }: { people: number; firms: number }) {
  const layer = "absolute inset-x-0 bottom-0 transition-[height] duration-1000 ease-[var(--ease-ebb)]";
  return (
    <div className="absolute inset-0 bg-[#0b0b12]">
      <div className={`${layer} bg-linear-to-b from-[#3d6df0] to-[#1a1f7d]`} style={{ height: `${height(people + firms) * 100}%` }} />
      <div className={`${layer} bg-linear-to-b from-[#23a67b] to-[#127254]`} style={{ height: `${height(people) * 100}%` }} />
    </div>
  );
}

/** A tank that is as full as there are buyers. The green water at the bottom pays the full price. */
function Tank({ people, firms, dim }: { people: number; firms: number; /** Parts of all the shares, 0 to 1. */ dim: boolean }) {
  const filled = people + firms;
  const percent = filled * 100;
  const [live] = useState<TankLive>(() => ({ full: 0, low: 0, x: 0.5, y: 0.5, touch: 0, fish: 0 }));
  useEffect(() => {
    live.full = height(filled);
    live.low = height(people);
    // They come where there is a buyer for everything. Half the shares bring two, fewer bring none.
    live.fish = filled > 0.999 ? FISH : filled >= 0.5 ? 2 : 0;
  }, [live, filled, people]);
  const last = useRef({ x: 0, y: 0 });
  // Moving over the water leaves rings, one for every bit of way.
  const stir = (e: PointerEvent<HTMLDivElement>) => {
    if (Math.hypot(e.clientX - last.current.x, e.clientY - last.current.y) < 34) return;
    last.current = { x: e.clientX, y: e.clientY };
    const box = e.currentTarget.getBoundingClientRect();
    live.x = (e.clientX - box.left) / box.width;
    live.y = 1 - (e.clientY - box.top) / box.height;
    live.touch++;
  };
  return (
    <div aria-hidden onPointerMove={stir} onPointerDown={stir} className={`relative h-[190px] overflow-hidden rounded-[26px] bg-[#0b0b12] transition-opacity duration-300 sm:h-[260px] lg:h-full lg:min-h-[400px] ${dim ? "opacity-70" : ""}`}>
      <SceneCanvas<TankLive> load={loadTank} params={live} still={<StillTank people={people} firms={firms} />} alt="" className="!absolute inset-0" />
      {[25, 50, 75, 100].map((at) => (
        <span key={at} className="absolute right-0 flex items-center gap-2 text-[12px] text-white/85 [text-shadow:0_1px_4px_#000c]" style={{ bottom: `calc(${at * BRIM}% - 9px)` }}>
          {at}%<span className="h-px w-4 bg-white/60" />
        </span>
      ))}
      <div className="pointer-events-none absolute inset-0 grid place-content-center text-center text-white [text-shadow:0_2px_18px_#03121fcc,0_1px_3px_#03121f99]">
        <span className="tabular text-[clamp(56px,6vw,84px)] font-light leading-none tracking-[-0.05em]">{`${percent > 0 && percent < 10 ? percent.toFixed(1) : Math.floor(percent + 1e-6)}%`}</span>
        <span className="pt-2 text-[15px] font-medium">has a buyer right now</span>
      </div>
      <span className="pointer-events-none absolute inset-0 rounded-[26px] ring-1 ring-inset ring-white/15" />
    </div>
  );
}

/** What any number of shares of any fund would fetch at this moment, asked from the contract itself. */
export function DepthCheck() {
  const ebb = useEbb();
  const { code } = ebb.fund;
  const [raw, setRaw] = useState("10000");
  const [most, setMost] = useState<Most>("100");
  const { shown, input } = useAmount(raw, setRaw);
  const shares = Number(raw) || 0;
  const ask = `${code} ${raw} ${most}`;
  const [read, setRead] = useState<{ ask: string; code: string; most: number; depth?: Depth; failed?: string }>({ ask: "", code: "", most: 0 });

  useEffect(() => {
    if (!shares) return;
    let here = true;
    const look = () => {
      if (document.visibilityState !== "visible") return;
      depth(client.in(code), shares, Number(most)).then(
        (d) => here && setRead({ ask, code, most: Number(most), depth: d }),
        (e) => {
          if (!here) return;
          const failed = e instanceof EbbError && e.code === 200 ? "This fund’s price is out of date, so the contract does not answer until a new one arrives." : "We could not read it from the contract. We keep trying.";
          setRead((old) => (old.ask === ask ? { ...old, failed } : { ask, code, most: Number(most), failed }));
        },
      );
    };
    const first = setTimeout(look, PAUSE);
    const id = setInterval(look, READ_EVERY);
    return () => {
      here = false;
      clearTimeout(first);
      clearInterval(id);
    };
  }, [ask, code, shares, most]);

  // The last answer for this fund stays, but dimmed, until the new one is in.
  const d = shares && read.code === code ? read.depth : undefined;
  const fresh = read.ask === ask;
  const s = d && split(d);
  const v = d && verdict(d, read.most);
  const parts = s ? [
    { of: s.people, color: "bg-[#35c795]", text: "shares to people who want in, at the full price" },
    { of: s.firms, color: "bg-[#5b8cff]", text: `shares to trading firms, ${pctText(s.off)} off on average` },
    { of: s.left, color: "bg-white/25", text: "shares with no buyer right now" },
  ] : [];
  const at = shares ? Math.min(HIGH, Math.max(LOW, Math.log10(shares))) : LOW;

  return (
    <section aria-label="Depth check" className="overflow-hidden rounded-[28px] border border-line bg-card">
      <div className="grid gap-6 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] lg:gap-10 lg:p-8">
        <div className="flex min-w-0 flex-col">
          <h1 className="display max-w-[14ch] text-[clamp(38px,4.6vw,60px)]">Who would buy the collateral on a Sunday?</h1>
          <p className="max-w-[52ch] pt-3 text-[16px] leading-[1.5] text-muted">Before you lend against fund shares, ask Ebb what they would fetch right now. The answer comes straight from the contract.</p>

          <div className="mt-6 rounded-[20px] bg-ink p-4 ring-1 ring-inset ring-line focus-within:ring-2 focus-within:ring-link sm:p-5">
            <label htmlFor="collateral" className="text-[14px] text-muted">Collateral, in shares</label>
            <div className="mt-1 flex items-center gap-3">
              <input {...input} id="collateral" className={`tabular w-full min-w-0 bg-transparent leading-[1.25] tracking-[-0.035em] outline-none placeholder:text-muted ${shown.length > 7 ? "text-[clamp(20px,6vw,40px)]" : "text-[clamp(28px,8vw,40px)]"}`} />
              <FundPicker />
            </div>
            <input
              type="range"
              aria-label="Collateral, in shares"
              aria-valuetext={`${shown || 0} ${code}`}
              min={LOW}
              max={HIGH}
              step={0.01}
              value={at}
              onChange={(e) => setRaw(String(round(10 ** Number(e.target.value))))}
              className="depth-range mt-2 w-full"
              style={{ "--at": `${((at - LOW) / (HIGH - LOW)) * 100}%` } as CSSProperties}
            />
            <div className="flex items-center justify-between gap-2">
              <div role="group" aria-label="Quick amounts" className="flex gap-1">
                {quick.map((n) => (
                  <button key={n} type="button" aria-label={`${money(n, 0)} shares`} aria-pressed={shares === n} onClick={() => setRaw(String(n))} className={`relative min-h-9 rounded-full px-3 text-[13px] font-medium transition-colors after:absolute after:-inset-y-1 after:inset-x-0 ${shares === n ? "bg-link/20 text-link" : "text-muted hover:text-text"}`}>{tight(n)}</button>
                ))}
              </div>
              <p className="tabular whitespace-nowrap text-right text-[13px] text-muted">{ebb.priceOf(code) ? <>{priceText(ebb.navOf(code))}<span className="max-sm:sr-only"> a share</span></> : ""}</p>
            </div>
          </div>

          <div className="pt-4">
            <p className="pb-2 text-[14px] text-muted">The largest discount you would accept</p>
            <Segmented label="The largest discount you would accept" value={most} onChange={setMost} options={[...discounts]} />
          </div>

          <div aria-live="polite" className={`pt-6 transition-opacity ${d && !fresh ? "opacity-60" : ""}`}>
            {!shares ? (
              <p className="min-h-[196px] text-[16px] text-muted">Enter how many shares the borrower would leave with you.</p>
            ) : d && s && v ? (
              <div className="min-h-[196px]">
                <p className="text-[15px] text-muted">Selling {whole(d.shares)} {code} shares right now would bring</p>
                <p className="flex flex-wrap items-baseline gap-x-2.5 pt-1">
                  <span className="tabular text-[clamp(36px,4.4vw,54px)] font-light leading-none tracking-[-0.045em]">{money(d.out)}</span>
                  <span className="text-[18px] text-muted">USDC</span>
                </p>
                <ul className="pt-4">
                  {parts.filter((p) => p.of >= 0.01).map((p) => (
                    <li key={p.color} className="flex items-baseline gap-x-3 py-1 text-[15px]">
                      <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${p.color}`} />
                      <span><span className="tabular font-medium">{whole(p.of)}</span> <span className="text-muted">{p.text}</span></span>
                    </li>
                  ))}
                </ul>
                <p className={`mt-3 max-w-[58ch] border-l-2 pl-4 text-[16px] leading-[1.5] ${v.good ? "border-good" : "border-warn"}`}>{v.text}</p>
                {read.failed && <p role="alert" className="pt-2 text-[14px] text-warn">{read.failed} This is the last answer.</p>}
              </div>
            ) : read.failed && fresh ? (
              <p role="alert" className="min-h-[196px] text-[15px] text-bad">{read.failed}</p>
            ) : (
              <Skeleton className="h-[196px] w-full" />
            )}
          </div>
        </div>

        <Tank people={s ? s.people / d!.shares : 0} firms={s ? s.firms / d!.shares : 0} dim={!!d && !fresh} />
      </div>
      <p className="border-t border-line px-4 py-4 text-[14px] text-muted sm:px-6 lg:px-8">
        Read again every 15 seconds, after Ebb’s 0.01% fee. The buyers here are our own test accounts, and a buyer can still cancel.
      </p>
    </section>
  );
}
