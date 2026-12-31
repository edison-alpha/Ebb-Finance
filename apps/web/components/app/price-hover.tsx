"use client";

import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { change, linePath, span } from "@/components/app/real-price";
import { FundToken } from "@/components/icons/brand";
import { pctText, priceText } from "@/lib/app/model";
import { useEbb } from "@/lib/app/store";
import { usePrices } from "@/lib/use-prices";

const WIDTH = 272;
const HEIGHT = 236;
const GAP = 12;
const WAIT = 160;

/** Shows a fund's price, its last three months and its yield beside whatever it is wrapped around, while a mouse or the keyboard is on it.
 *  It is a popover, so it also lies above an open window. Everything in it is on the fund's own page too. */
export function PriceHover({ code, below, className = "", children }: { code: string; /** Under it instead of beside it. */ below?: boolean; className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const id = useId();
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const ebb = useEbb();
  const real = usePrices().prices?.funds[code];

  const show = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const r = box.current?.getBoundingClientRect();
      if (!r) return;
      const beside = r.right + GAP + WIDTH < innerWidth ? r.right + GAP : r.left - GAP - WIDTH;
      const fits = !below && beside > 0;
      const under = r.bottom + GAP + HEIGHT < innerHeight ? r.bottom + GAP : r.top - GAP - HEIGHT;
      setAt({
        left: fits ? beside : Math.min(Math.max(GAP, r.left + r.width / 2 - WIDTH / 2), innerWidth - WIDTH - GAP),
        top: Math.max(GAP, fits ? Math.min(r.top + r.height / 2 - HEIGHT / 2, innerHeight - HEIGHT - GAP) : under),
      });
    }, WAIT);
  };
  const hide = () => {
    clearTimeout(timer.current);
    setAt(null);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!at) return;
    card.current?.showPopover();
    // The page moves on under it.
    addEventListener("scroll", hide, { capture: true, passive: true });
    return () => removeEventListener("scroll", hide, { capture: true });
  }, [at]);

  const points = real && real.from !== "fixed" ? real.points.slice(-90) : null;
  const moved = points && change(points);
  return (
    <div
      ref={box}
      className={className}
      aria-describedby={at ? id : undefined}
      onPointerEnter={(e) => e.pointerType === "mouse" && show()}
      onPointerLeave={hide}
      onPointerDown={hide}
      onFocus={(e) => e.target.matches(":focus-visible") && show()}
      onBlur={hide}
    >
      {children}
      {at && (
        <div ref={card} id={id} role="tooltip" popover="manual" style={{ left: at.left, top: at.top, width: WIDTH }} className="price-hover pointer-events-none fixed m-0 rounded-[20px] border border-line bg-card p-4 text-left font-normal text-text shadow-[0_16px_40px_#000000a6]">
          <div className="flex items-center gap-2.5">
            <FundToken code={code} size={30} />
            <span className="min-w-0 leading-tight">
              <span className="block text-[15px] font-medium">{code}</span>
              <span className="block truncate text-[12px] text-muted">{ebb.funds.find((f) => f.code === code)?.name}</span>
            </span>
          </div>
          <p className="tabular flex items-baseline justify-between gap-2 pt-3">
            <span className="text-[24px] leading-none tracking-[-0.03em]">{ebb.priceOf(code) ? priceText(ebb.navOf(code)) : "…"}</span>
            <span className="text-[12px] text-muted">{moved === null || moved === undefined ? (real ? "Always $1 a share" : "") : `${moved >= 0 ? "Up" : "Down"} ${Math.abs(moved).toFixed(2)}% in ${span(points!, 90)}`}</span>
          </p>
          <div className="h-[72px] py-3">
            {real && (
              <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="size-full overflow-visible">
                <path d={linePath(points ?? real.points).line} fill="none" className="stroke-link" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              </svg>
            )}
          </div>
          <dl className="tabular flex flex-col gap-1.5 text-[13px]">
            <div className="flex justify-between gap-3"><dt className="text-muted">Pays a year</dt><dd>{real?.yieldBps ? pctText(real.yieldBps) : "Not known"}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">You hold</dt><dd>{ebb.counted && ebb.priceOf(code) ? `$${(ebb.sharesOf(code) * ebb.navOf(code)).toLocaleString("en-US", { maximumFractionDigits: 0 })}` : "Not connected"}</dd></div>
          </dl>
        </div>
      )}
    </div>
  );
}
