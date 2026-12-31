"use client";

import { type NetworkId, networks } from "@ebb/sdk/networks";
import { CheckIcon } from "@moebicon/pro/icons/check";
import { CloseIcon } from "@moebicon/pro/icons/close";
import { PlayIcon } from "@moebicon/pro/icons/play";
import { type PointerEvent, type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { type Chain, ChainIcon } from "@/components/icons/brand";
import { bidBps, pctText } from "@/lib/app/model";
import { gsap, MOTION_OK, useGSAP } from "@/lib/gsap";
import { usd } from "@/lib/site";
import { useMedia } from "@/lib/use-media";

/** True while the element is on screen and motion is welcome. */
export function useLive(ref: RefObject<HTMLElement | null>) {
  const motion = useMedia(MOTION_OK);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting), { threshold: 0.35 });
    io.observe(ref.current!);
    return () => io.disconnect();
  }, [ref]);
  return seen && motion;
}

// One example bid, 1 bps plus 3% a year. It asks least while the issuer is open
// (24 hours to payment) and most right after Friday's close (88 hours).
const NAV_Y = 50;
const PX_PER_BPS = 14;
const yAt = (hours: number) => NAV_Y + bidBps({ base: 1, rate: 300 }, hours / 24) * PX_PER_BPS;
const EXIT_LINE = `M0 ${yAt(24)}H146C152 ${yAt(24)} 152 ${yAt(88)} 160 ${yAt(88)}L260 ${yAt(24)}H300`;

/** The exit price through a closed weekend. A marker sweeps it on its own,
 *  and follows the pointer when there is one. */
export function PricingChart() {
  const ref = useRef<HTMLElement>(null);
  const path = useRef<SVGPathElement>(null);
  const cursor = useRef<SVGGElement>(null);
  const dot = useRef<SVGCircleElement>(null);
  const when = useRef<HTMLSpanElement>(null);
  const gap = useRef<HTMLSpanElement>(null);
  const head = useRef({ x: 215 });
  const sweep = useRef<gsap.core.Tween | null>(null);

  // The exit path only ever moves rightwards, so its height at x is found by halving.
  const place = () => {
    const x = head.current.x;
    let lo = 0;
    let hi = path.current!.getTotalLength();
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      if (path.current!.getPointAtLength(mid).x < x) lo = mid;
      else hi = mid;
    }
    const y = path.current!.getPointAtLength(lo).y;
    cursor.current!.setAttribute("transform", `translate(${x} 0)`);
    dot.current!.setAttribute("cy", String(y));
    when.current!.textContent = x < 150 ? "Friday, fund open" : x < 260 ? "Weekend, fund closed" : "Monday, fund open";
    gap.current!.textContent = `${pctText((y - NAV_Y) / PX_PER_BPS)} discount`;
  };

  useGSAP(
    () => {
      place();
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        sweep.current = gsap.fromTo(head.current, { x: 30 }, {
          x: 290,
          duration: 5,
          ease: "sine.inOut",
          repeat: -1,
          yoyo: true,
          onUpdate: place,
          scrollTrigger: { trigger: ref.current, start: "top bottom", end: "bottom top", toggleActions: "play pause resume pause" },
        });
      });
    },
    { scope: ref },
  );

  const follow = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    sweep.current?.pause();
    head.current.x = gsap.utils.clamp(0, 300, ((event.clientX - box.left) / box.width) * 300);
    place();
  };

  return (
    <figure ref={ref} className="flex flex-col gap-4">
      <svg
        viewBox="0 0 300 150"
        onPointerMove={follow}
        onPointerDown={follow}
        onPointerLeave={() => sweep.current?.resume()}
        className="w-full cursor-crosshair touch-pan-y overflow-visible"
        role="img"
        aria-label="One offer sits just under the full price while the fund is open, drops on Friday evening and climbs back by Monday morning"
      >
        <rect x="150" width="110" height="150" className="fill-brand/8" />
        <path d="M150 0V150M260 0V150" className="stroke-brand/30" strokeDasharray="4 4" />
        <path d={`M0 ${NAV_Y}H300`} className="stroke-text/45" strokeDasharray="2 4" />
        <text x="0" y={NAV_Y - 9} className="fill-muted text-[12px]">Full price</text>
        <path ref={path} data-draw d={EXIT_LINE} fill="none" className="stroke-brand" strokeWidth="2.5" strokeLinecap="round" />
        <g ref={cursor}>
          <path d="M0 0V150" className="stroke-brand/45" />
          <circle ref={dot} r="6" className="fill-brand stroke-white" strokeWidth="2.5" />
        </g>
      </svg>
      <figcaption className="tabular flex flex-wrap justify-between gap-x-3 text-[13px]">
        <span ref={when} className="text-muted" />
        <span ref={gap} className="font-medium text-brand" />
      </figcaption>
    </figure>
  );
}

const RULES = ["Fund approved the seller", "Fund approved the buyer", "Fund price is up to date"];

/** The three rules are checked in turn. Switching one off blocks the fill. */
export function Compliance() {
  const ref = useRef<HTMLDivElement>(null);
  const live = useLive(ref);
  const motion = useMedia(MOTION_OK);
  const [off, setOff] = useState<number[]>([]);
  const [step, setStep] = useState(0);
  const done = motion ? step : RULES.length;

  // Each rule takes a moment; a finished run rests, then starts over.
  useEffect(() => {
    if (!live) return;
    const id = setTimeout(() => setStep((s) => (s >= RULES.length ? 0 : s + 1)), step >= RULES.length ? 2600 : 650);
    return () => clearTimeout(id);
  }, [live, step]);

  const blocked = off.length > 0;

  return (
    <div ref={ref} className="flex flex-col gap-2.5">
      <ul className="flex flex-col gap-2.5">
        {RULES.map((rule, i) => {
          const failed = off.includes(i);
          const checking = i === done;
          const passed = i < done;
          return (
            <li key={rule}>
              <button
                type="button"
                aria-pressed={!failed}
                onClick={() => {
                  setOff((list) => (failed ? list.filter((n) => n !== i) : [...list, i]));
                  setStep(0);
                }}
                className={`flex w-full items-center justify-between rounded-[14px] px-4 py-3 text-left text-[15px] transition-[background-color,translate] duration-300 hover:translate-x-1 ${checking ? "bg-brand/10" : "bg-paper"}`}
              >
                {rule}
                <span
                  className={`grid size-6 place-items-center rounded-full text-white transition-[background-color,scale] duration-500 ease-ebb ${
                    passed ? (failed ? "bg-[#c2410c]" : "bg-mint") : checking ? "bg-transparent" : "scale-75 bg-line"
                  }`}
                >
                  {passed && (failed ? <CloseIcon size={14} strokeWidth={2.8} /> : <CheckIcon size={15} strokeWidth={2.8} />)}
                  {checking && <span className="size-5 animate-spin rounded-full border-2 border-brand/25 border-t-brand" />}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p
        className={`rounded-[14px] border px-4 py-2.5 text-center text-[13px] font-medium transition-colors duration-500 ${
          done < RULES.length ? "border-line text-muted" : blocked ? "border-[#c2410c]/30 bg-[#fff1e8] text-[#9a3412]" : "border-mint/30 bg-mint-soft text-[#06734f]"
        }`}
      >
        {done < RULES.length ? "Checking the sale" : blocked ? "Sale stopped, nothing moves" : "Sale goes through"}
      </p>
      <p className="text-center text-[12px] text-muted">Click a rule to break it.</p>
    </div>
  );
}

// What 10,000 shares bring at the example bid, right after Friday's close.
const AMOUNT = 10_000 - bidBps({ base: 1, rate: 300 }, 88 / 24);

const awayTo = Object.keys(networks) as NetworkId[];

/** USDC travelling to where it was asked for: burned and minted for another network,
 *  or settled straight away on Stellar. */
export function Route() {
  const ref = useRef<HTMLDivElement>(null);
  const [dest, setDest] = useState<Chain>("base");
  /** Stays on the right while the money stays on Stellar. */
  const [last, setLast] = useState<NetworkId>("base");
  const away = dest !== "stellar";
  const amount = useRef<HTMLSpanElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        const route = ref.current!.querySelector<HTMLElement>("[data-route]")!;
        const span = () => route.offsetWidth - 64;
        const count = { n: 0 };
        const write = () => void (amount.current!.textContent = usd(count.n));
        const tl = gsap.timeline({
          repeat: -1,
          repeatDelay: 1.2,
          repeatRefresh: true,
          scrollTrigger: { trigger: route, start: "top bottom", end: "bottom top", toggleActions: "play pause resume pause" },
        });
        tl.set(count, { n: 0, onComplete: write }).set("[data-token]", { x: 32, opacity: 0, scale: 0.4 });
        if (away) {
          tl.to("[data-token]", { x: () => span() / 2, opacity: 1, scale: 1, duration: 0.8, stagger: 0.12, ease: "power2.in" })
            .to("[data-token]", { opacity: 0, scale: 0.2, duration: 0.15, stagger: 0.12 }, ">-0.2")
            .to("[data-gate]", { scale: 1.16, backgroundColor: "#1900a7", duration: 0.18, yoyo: true, repeat: 3 }, "<")
            .fromTo("[data-spark]", { scale: 0.4, opacity: 0.9 }, { scale: 2.4, opacity: 0, duration: 0.7, stagger: 0.15 }, "<")
            .to("[data-token]", { x: () => span(), opacity: 1, scale: 1, duration: 0.8, stagger: 0.12, ease: "power2.out" });
        } else {
          tl.to("[data-token]", { x: 32, opacity: 1, scale: 1.25, duration: 0.3, ease: "back.out(2)", stagger: 0.12 }).to("[data-token]", { x: 0, duration: 0.5, stagger: 0.12 });
        }
        const end = away ? "[data-stop='there']" : "[data-stop='stellar']";
        tl.to("[data-token]", { scale: 0.3, opacity: 0, duration: 0.2, stagger: 0.08 }, ">-0.1")
          .to(end, { scale: 1.12, duration: 0.2, yoyo: true, repeat: 1 }, "<")
          .to(count, { n: AMOUNT, duration: 0.9, onUpdate: write }, "<");
      });
    },
    { scope: ref, dependencies: [dest], revertOnUpdate: true },
  );

  const label = away ? networks[dest].name : "Stellar";
  const stop = (name: Chain, label: string) => (
    <button
      type="button"
      data-stop={name === "stellar" ? name : "there"}
      aria-pressed={dest === name}
      aria-label={`Pay out on ${label}`}
      onClick={() => setDest(name)}
      className={`relative grid size-16 place-items-center rounded-[18px] border-2 bg-white transition-[border-color,box-shadow] duration-300 ${
        dest === name ? "border-brand shadow-[0_10px_24px_-12px_#1900a7]" : "border-line hover:border-brand/40"
      }`}
    >
      <ChainIcon name={name} size={32} />
    </button>
  );

  return (
    <div ref={ref} className="flex flex-col gap-4">
      <div data-route className="relative flex items-center justify-between">
        <span aria-hidden className="dash-flow absolute inset-x-8 top-1/2 h-0.5" />
        {[0, 1, 2].map((i) => (
          <span key={i} data-token aria-hidden className="pointer-events-none absolute left-0 top-1/2 z-10 -ml-3 -mt-3 opacity-0">
            <ChainIcon name="usdc" size={24} />
          </span>
        ))}
        {stop("stellar", "Stellar")}
        <span className="relative">
          {[0, 1].map((i) => (
            <span key={i} data-spark aria-hidden className="absolute inset-0 rounded-full border-2 border-brand opacity-0" />
          ))}
          <span data-gate className={`relative block rounded-full bg-ink px-4 py-2 text-[13px] font-medium text-white transition-opacity ${away ? "" : "opacity-30"}`}>
            CCTP
          </span>
        </span>
        {stop(last, networks[last].name)}
      </div>
      <div role="group" aria-label="Pay out on" className="flex flex-wrap justify-center gap-1">
        {awayTo.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={dest === name}
            aria-label={networks[name].name}
            title={networks[name].name}
            onClick={() => { setLast(name); setDest(name); }}
            className={`grid size-11 place-items-center rounded-[13px] border-2 transition-colors ${dest === name ? "border-brand" : "border-transparent hover:border-brand/40"}`}
          >
            <ChainIcon name={name} size={26} />
          </button>
        ))}
      </div>
      <p className="tabular text-center text-[24px] font-light tracking-[-0.03em]">
        <span ref={amount}>{usd(AMOUNT)}</span> <span className="text-[14px] text-muted">USDC</span>
      </p>
      <p className="text-center text-[13px] text-muted">{away ? `Example: sold on Stellar, paid out on ${label}.` : "Example: sold and paid out on Stellar."}</p>
    </div>
  );
}

const K = ({ children }: { children: ReactNode }) => <span className="text-aqua">{children}</span>;
const S = ({ children }: { children: ReactNode }) => <span className="text-amber">{children}</span>;

/** The call types itself out, runs, and answers. */
export function Sdk() {
  const ref = useRef<HTMLDivElement>(null);
  const run = useRef<gsap.core.Timeline | null>(null);
  const lines: ReactNode[] = [
    <><K>const</K> q = <K>await</K> ebb.quote({"{"}</>,
    <>{"  "}fund: <S>&apos;BENJI&apos;</S>,</>,
    <>{"  "}amount: <S>10_000n</S>,</>,
    <>{"});"}</>,
    <><K>await</K> ebb.exit(q, {"{"} payout: <S>&apos;base&apos;</S> {"});"}</>,
  ];

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        run.current = gsap
          .timeline({
            repeat: -1,
            repeatDelay: 3,
            scrollTrigger: { trigger: ref.current, start: "top 85%", end: "bottom top", toggleActions: "play pause resume pause" },
          })
          .fromTo("[data-code]", { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: 0.55, stagger: 0.55, ease: "steps(22)" })
          .fromTo("[data-wait]", { opacity: 0 }, { opacity: 1, duration: 0.15 })
          .fromTo("[data-load]", { scaleX: 0 }, { scaleX: 1, duration: 0.9, ease: "power1.inOut" }, "<")
          .fromTo("[data-result]", { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.4 });
      });
    },
    { scope: ref },
  );

  return (
    <div ref={ref} className="relative rounded-[16px] bg-ink pb-3 text-white/90">
      <button
        type="button"
        aria-label="Run the example again"
        onClick={() => run.current?.restart()}
        className="btn btn-glass absolute right-2.5 top-2.5 z-10 grid size-11 place-items-center rounded-[12px] bg-white/10 hover:bg-white/20"
      >
        <PlayIcon size={15} animate="press" />
      </button>
      <pre tabIndex={0} aria-label="SDK example" className="overflow-x-auto p-5 pb-3 font-mono text-[13px] leading-[1.75]">
        <code>
          {lines.map((line, i) => (
            <span key={i} data-code className="block w-max">
              {line}
            </span>
          ))}
        </code>
      </pre>
      <div data-wait aria-hidden className="mx-5 h-px overflow-hidden bg-white/15">
        <span data-load className="block h-full origin-left bg-aqua" />
      </div>
      <p data-result className="px-5 pt-2.5 font-mono text-[12px] text-[#6ee7b7]">
        Example answer: {usd(AMOUNT)} USDC
      </p>
    </div>
  );
}
