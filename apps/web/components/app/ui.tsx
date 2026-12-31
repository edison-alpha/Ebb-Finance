"use client";

import { ChevronDownIcon } from "@moebicon/pro/icons/chevron-down";
import { CloseIcon } from "@moebicon/pro/icons/close";
import { type ButtonHTMLAttributes, type ReactNode, useEffect, useLayoutEffect, useReducer, useRef } from "react";
import { ChainIcon, FundToken } from "@/components/icons/brand";
import { money, type Trade } from "@/lib/app/model";
import { client } from "@/lib/app/store";

/** Every page starts at the same left edge. `aside` sits beside the form that depends on it. */
export function Page({ title, body, back, aside, children }: { title: string; body: string; back?: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex w-full flex-col gap-5">
      {back}
      <header className="flex flex-col gap-2 pb-3">
        <h1 className="text-[34px] leading-[1.1] tracking-[-0.04em] sm:text-[44px]">{title}</h1>
        <p className="max-w-[62ch] text-[16px] text-muted sm:text-[17px]">{body}</p>
      </header>
      {aside ? (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
          <div className="flex min-w-0 flex-col gap-5">{children}</div>
          <div className="flex min-w-0 flex-col gap-5">{aside}</div>
        </div>
      ) : (
        children
      )}
    </div>
  );
}

export function Panel({ className = "", children }: { className?: string; children: ReactNode }) {
  return <section className={`rounded-card border border-line bg-white p-4 sm:p-6 ${className}`}>{children}</section>;
}

/** A few large numbers side by side on ultramarine, split by hairlines. */
export function Figures({ items }: { items: [label: string, value: string][] }) {
  return (
    <dl className="tabular grid grid-cols-2 items-end gap-x-5 gap-y-4 sm:flex sm:gap-0 sm:divide-x sm:divide-white/25">
      {items.map(([label, value]) => (
        <div key={label} className="sm:px-7 sm:first:pl-0 sm:last:pr-0">
          <dt className="text-[13px] text-white/85">{label}</dt>
          <dd className="pt-0.5 text-[clamp(21px,2.3vw,30px)] leading-tight tracking-[-0.03em]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** What went out and what came in, the incoming one in front. */
export function Pair({ trade: { side, fund } }: { trade: Pick<Trade, "side" | "fund"> }) {
  const shares = <FundToken code={fund} size={30} />;
  const usdc = <ChainIcon name="usdc" size={30} />;
  return (
    <span aria-hidden className="flex shrink-0 items-center *:rounded-full *:ring-2 *:ring-white [&>*+*]:-ml-2.5">
      {side === "sell" ? <>{shares}{usdc}</> : <>{usdc}{shares}</>}
    </span>
  );
}

const tones = {
  brand: "btn-brand bg-brand text-white hover:bg-ultra",
  paper: "btn-paper bg-white text-ink hover:bg-[#f9f8ff]",
};

export function Action({ tone = "brand", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: keyof typeof tones }) {
  return (
    <button
      type="button"
      {...props}
      className={`btn inline-flex min-h-[46px] items-center justify-center gap-2.5 rounded-control px-5 text-[15px] font-medium disabled:pointer-events-none disabled:opacity-45 ${tones[tone]} ${className}`}
    />
  );
}

export function Segmented<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[] }) {
  return (
    <div role="group" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-[14px] bg-paper p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`flex min-h-11 items-center justify-center gap-2 rounded-[11px] px-2 text-center text-[14px] leading-tight transition-colors ${value === o.value ? "bg-white font-medium shadow-[0_1px_3px_#0b0a1f1f]" : "text-muted hover:text-text"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function TradePill({ trade }: { trade: Trade }) {
  const [label, tone] = trade.redeemed ? ["Redeemed", "bg-mint-soft text-[#06734f]"] : trade.byFund ? ["Paid by the fund", "bg-mint-soft text-[#06734f]"] : trade.side === "sell" ? ["Sold", "bg-brand/8 text-brand"] : ["Bought", "bg-[#e2f7fb] text-[#0b5c6b]"];
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-medium ${tone}`}>{label}</span>;
}

const states = {
  good: ["bg-mint-soft text-[#06734f]", "bg-mint"],
  warn: ["bg-[#fff1dc] text-[#8a4f00]", "bg-[#e08a1e]"],
  busy: ["bg-brand/8 text-brand", "bg-brand"],
};

/** A state in one or two words. */
export function Badge({ tone, children }: { tone: keyof typeof states; children: ReactNode }) {
  const [box, dot] = states[tone];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full py-1 pl-2 pr-2.5 text-[12px] font-medium ${box}`}>
      <span aria-hidden className={`size-1.5 rounded-full ${dot}`} />
      {children}
    </span>
  );
}

/** A transaction, linked to the public explorer. */
export function Hash({ value }: { value: string }) {
  return (
    <a
      href={client.txUrl(value)}
      target="_blank"
      rel="noreferrer"
      title="See this transaction on the public explorer"
      className="relative rounded-md font-mono text-[12px] text-brand underline underline-offset-3 after:absolute after:-inset-x-2 after:-inset-y-3.5"
    >
      {value.slice(0, 10)}…{value.slice(60, 64)}
    </a>
  );
}

/** `cover` takes the place of the plain title row; it brings its own heading. */
export function Dialog({ open, onClose, title, cover, children }: { open: boolean; onClose: () => void; title: string; cover?: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      // A window can open another one inside it. Closing that one must leave this one open.
      onClose={(e) => e.target === ref.current && onClose()}
      onClick={(e) => e.target === ref.current && onClose()}
      data-lenis-prevent
      className="surface m-auto w-[min(440px,calc(100vw-24px))] rounded-[28px] bg-white p-0 text-text backdrop:bg-ink/55 backdrop:backdrop-blur-sm"
    >
      {open && (
        <>
          {cover}
          <div className={`flex flex-col gap-5 p-6 ${cover ? "pt-3" : ""}`}>
            {!cover && (
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-[20px] tracking-[-0.02em]">{title}</h2>
                <button type="button" onClick={onClose} aria-label="Close" className="-mr-1.5 grid size-11 place-items-center rounded-full bg-paper hover:bg-line">
                  <CloseIcon size={18} />
                </button>
              </div>
            )}
            {children}
          </div>
        </>
      )}
    </dialog>
  );
}

const commas = (raw: string) => {
  const [whole, cents] = raw.split(".");
  return whole.replace(/\B(?=(\d{3})+$)/g, ",") + (cents === undefined ? "" : `.${cents}`);
};

/** Long amounts step down a size on phones, so they are never cut off. */
export const amountSize = (shown: string) => (shown.length > 10 ? "text-[22px] leading-[45px] sm:text-[36px]" : shown.length > 7 ? "text-[27px] leading-[45px] sm:text-[36px]" : "text-[36px] leading-[45px]");

/** A large amount box. The value is plain digits; the thousands separators are only drawn.
 *  With a `balance`, its corner shows it and fills it in, down to `digits` decimals. */
export function AmountField({ id, label, value, onChange, token, foot, balance, digits = 2, invalid }: { id: string; label: string; value: string; onChange: (raw: string) => void; token: ReactNode; foot?: ReactNode; balance?: number; digits?: 0 | 2; invalid?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const tail = useRef<number | null>(null);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const shown = commas(value);

  // Separators come and go while typing, so keep the caret by counting the digits after it.
  useLayoutEffect(() => {
    if (tail.current === null) return;
    let pos = shown.length;
    for (let digits = tail.current; digits > 0 && pos > 0; pos--) if (shown[pos - 1] !== ",") digits--;
    if (shown[pos - 1] === ",") pos--;
    ref.current?.setSelectionRange(pos, pos);
    tail.current = null;
  });

  return (
    <div className={`rounded-[20px] bg-paper p-4 ring-2 ring-inset transition-shadow sm:p-5 ${invalid ? "ring-[#d9493f]" : "ring-transparent focus-within:ring-brand"}`}>
      <div className="flex min-h-6 items-center justify-between gap-3 text-[14px] text-muted">
        <label htmlFor={id}>{label}</label>
        {balance !== undefined && (
          <button type="button" title="Use all of it" onClick={() => onChange(String(Math.floor(balance * 10 ** digits) / 10 ** digits))} className="tabular relative underline underline-offset-4 after:absolute after:-inset-x-2 after:-inset-y-3 hover:text-brand">
            Balance {money(balance, digits)}
          </button>
        )}
      </div>
      <div className="mt-1 flex items-center gap-3">
        <input
          ref={ref}
          id={id}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          value={shown}
          aria-invalid={invalid}
          onChange={(e) => {
            const el = e.target;
            tail.current = el.value.slice(el.selectionStart ?? el.value.length).replace(/,/g, "").length;
            onChange(el.value.replace(/[^\d.]/g, "").replace(/^(\d*\.\d{0,2}).*/, "$1").replace(/^0+(?=\d)/, "").slice(0, 12));
            redraw();
          }}
          className={`tabular w-full min-w-0 bg-transparent ${amountSize(shown)} tracking-[-0.035em] outline-none placeholder:text-muted/50`}
        />
        {token}
      </div>
      {foot && <div className="mt-2 flex min-h-8 items-center justify-between gap-3 text-[14px] text-muted">{foot}</div>}
    </div>
  );
}

export function Quick({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="relative min-h-8 rounded-full bg-white px-3.5 text-[13px] font-medium text-brand transition-colors after:absolute after:-inset-x-0.5 after:-inset-y-1.5 hover:bg-brand hover:text-white">
      {children}
    </button>
  );
}

export function TokenTag({ children }: { children: ReactNode }) {
  return <span className="flex shrink-0 items-center gap-2 rounded-full bg-white py-1.5 pl-1.5 pr-3.5 text-[15px] font-medium">{children}</span>;
}

/** Detail that most people can skip, one tap away. */
export function More({ label, value, children }: { label: ReactNode; value?: ReactNode; children: ReactNode }) {
  return (
    <details className="more group">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-[12px] text-[15px] [&::-webkit-details-marker]:hidden">
        <span className="flex-1 text-muted">{label}</span>
        {value && <span className="tabular">{value}</span>}
        <ChevronDownIcon size={18} className="shrink-0 text-muted transition-transform duration-300 group-open:rotate-180" />
      </summary>
      <div className="pb-1 pt-1">{children}</div>
    </details>
  );
}

export function Notice({ tone, children }: { tone: "good" | "bad"; children: ReactNode }) {
  return (
    <p role={tone === "bad" ? "alert" : "status"} className={`rounded-[14px] px-4 py-3 text-[14px] ${tone === "bad" ? "bg-[#fdecec] text-[#a3211b]" : "bg-mint-soft text-[#06734f]"}`}>
      {children}
    </p>
  );
}

export function Row({ label, children, strong }: { label: ReactNode; children: ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2 text-[15px]">
      <dt className="text-muted">{label}</dt>
      <dd className={`tabular text-right ${strong ? "font-medium" : ""}`}>{children}</dd>
    </div>
  );
}
