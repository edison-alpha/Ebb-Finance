"use client";

import { useEffect, useRef } from "react";
import { LiquidArt } from "@/components/art/art";
import { demoLines } from "@ebb/sdk/funds";
import type { ClockLive } from "@/components/art/scenes/clock3d";
import { FundToken } from "@/components/icons/brand";
import { useScroll } from "@/components/motion/smooth-scroll";
import { BlurText } from "@/components/motion/text";
import { TideEdge } from "@/components/motion/tide-edge";
import { bidBps, clockWait, pctText } from "@/lib/app/model";
import { gsap, MOTION_OK, PINNED, useGSAP } from "@/lib/gsap";
import { useIssuerClock } from "@/lib/issuer-clock";
import { useMedia } from "@/lib/use-media";

// The funds in the app, each with the cheapest discount our test firms ask for. All follow the clock.
const funds = Object.entries(demoLines).map(([ticker, { name, firm_a: { base, rate } }]) => ({ ticker, name, base, rate }));

/** One digit that sinks away and is replaced by the next, like a falling tide. */
function Digit({ value }: { value: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const last = useRef(value);

  useGSAP(
    () => {
      const old = ref.current!.querySelector("[data-old]")!;
      if (last.current === value || !matchMedia(MOTION_OK).matches) return void (last.current = value);
      old.textContent = last.current;
      last.current = value;
      gsap.fromTo(old, { yPercent: 0, opacity: 1, filter: "blur(0px)" }, { yPercent: 70, opacity: 0, filter: "blur(8px)", duration: 0.45, ease: "power2.in" });
      gsap.fromTo("[data-new]", { yPercent: -70, opacity: 0, filter: "blur(8px)" }, { yPercent: 0, opacity: 1, filter: "blur(0px)", duration: 0.6 });
    },
    { scope: ref, dependencies: [value] },
  );

  return (
    <span ref={ref} className="relative inline-block">
      <span data-new className="inline-block">
        {value}
      </span>
      <span data-old aria-hidden className="absolute inset-0 opacity-0" />
    </span>
  );
}

function Countdown() {
  const clock = useIssuerClock();
  const tiles = [
    { label: "Days", value: clock?.days },
    { label: "Hrs", value: clock?.hours },
    { label: "Min", value: clock?.minutes },
    { label: "Sec", value: clock?.seconds },
  ];
  return (
    <div className="flex flex-col gap-5">
      <div role="timer" aria-live="off" className="grid max-w-[560px] grid-cols-4 gap-2 sm:gap-3">
        {tiles.map(({ label, value = "--" }) => (
          <div key={label} className="flex flex-col items-center gap-2 rounded-[20px] border border-white/15 bg-white/8 py-5 backdrop-blur-md sm:py-7">
            <span className="tabular text-[clamp(36px,4.4vw,60px)] font-light leading-none tracking-[-0.04em]">
              <Digit value={value[0]} />
              <Digit value={value[1]} />
            </span>
            <span className="text-[13px] text-white/70">{label}</span>
          </div>
        ))}
      </div>
      <p className="tabular min-h-6 text-[15px] text-amber">
        {clock && `Until our test funds ${clock.open ? "close" : "open"}, ${clock.at} WIB. They do not close for holidays.`}
      </p>
    </div>
  );
}

/** Drifts sideways, and faster while the page is being scrolled. */
function FundTicker({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const { velocity } = useScroll();
  const clock = useIssuerClock();
  const wait = clockWait(clock);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        const drift = gsap.to("[data-track]", { xPercent: -50, duration: 7 * funds.length, ease: "none", repeat: -1 });
        const el = ref.current!;
        let held = false;
        const hold = () => void (held = true);
        const release = () => void (held = false);
        el.addEventListener("pointerenter", hold);
        el.addEventListener("pointerleave", release);
        const follow = () => {
          const target = held ? 0 : 1 + Math.min(Math.abs(velocity()) * 0.12, 5);
          drift.timeScale(gsap.utils.interpolate(drift.timeScale(), target, 0.06));
        };
        gsap.ticker.add(follow);
        return () => {
          gsap.ticker.remove(follow);
          el.removeEventListener("pointerenter", hold);
          el.removeEventListener("pointerleave", release);
        };
      });
    },
    { scope: ref },
  );

  return (
    <div
      ref={ref}
      className={`${className} relative overflow-hidden border-y border-white/15 [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)] motion-reduce:overflow-x-auto`}
    >
      <div data-track className="flex w-max">
        {[0, 1].map((copy) => (
          <ul key={copy} aria-hidden={copy === 1} aria-label="Discounts on our testnet funds right now" className="flex">
            {funds.map((fund) => (
              <li key={fund.ticker} className="flex items-center gap-3 whitespace-nowrap border-r border-white/15 px-8 py-6 text-[15px]">
                <FundToken code={fund.ticker} size={26} />
                <span className="font-medium">{fund.ticker}</span>
                <span className="text-white/65">{fund.name}</span>
                <span className="tabular text-aqua">{pctText(bidBps(fund, wait))} off on testnet</span>
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  );
}

const between = gsap.utils.clamp(0, 1);
const smooth = (t: number) => t * t * (3 - 2 * t);

/** A full-screen canvas holding the 3D clock. It starts in the slot beside the
 *  copy; scrolling on brings it to the middle and into its dial, which then
 *  dissolves into the section that follows. */
function ZoomClock() {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const left = useIssuerClock()?.left;
  const second = useRef(0);

  useEffect(() => {
    if (left !== undefined) second.current = -(left * Math.PI) / 30;
  }, [left]);

  useEffect(() => {
    const layer = host.current!;
    const section = layer.closest("section")!;
    const scene = section.querySelector<HTMLElement>("[data-scene]")!;
    const slot = section.querySelector<HTMLElement>("[data-slot]")!;
    const track = section.querySelector<HTMLElement>("[data-track-zoom]")!;
    const next = document.querySelector<HTMLElement>("#protocol [data-lift]");
    const pinned = matchMedia(PINNED);
    const live: ClockLive = { x: 0, y: 0, r: 100, zoom: 0, hand: second.current };
    let clock: Awaited<ReturnType<typeof import("@/components/art/scenes/clock3d")["createClock"]>> | undefined;
    let gone = false;
    let time = 0;

    const tick = (_: number, deltaMs: number) => {
      const box = section.getBoundingClientRect();
      // The stretch of scroll that drives the zoom: the whole section, or the clock's own track.
      const run = pinned.matches ? box : track.getBoundingClientRect();
      // The page is drawn smaller on wide screens: from window pixels to the layer's own.
      const scale = layer.getBoundingClientRect().width / layer.clientWidth || 1;
      const p = between(-run.top / Math.max(1, run.height - innerHeight));
      const shown = box.top < innerHeight && p < 1 && box.bottom > 0;
      const inside = p > 0.8 && p < 1;

      layer.style.visibility = shown ? "visible" : "hidden";
      // Behind the full dial the blue scene steps aside for the next section.
      scene.style.visibility = p > 0.8 ? "hidden" : "";
      // Hold the next section still at the top while it appears through the dial.
      if (next) next.style.translate = p > 0 && p < 1 ? `0 ${-(box.bottom - innerHeight) / scale}px` : "";
      if (!shown || !clock) return;

      const delta = Math.min(deltaMs / 1000, 0.05);
      time += delta;
      const zoom = smooth(between((p - 0.06) / 0.72));
      const fade = between((p - 0.06) / 0.3);
      if (pinned.matches)
        section.querySelectorAll<HTMLElement>("[data-aside]").forEach((el) => {
          el.style.opacity = String(1 - fade);
          el.style.filter = fade ? `blur(${fade * 16}px)` : "";
        });
      const spot = slot.getBoundingClientRect();
      const small = (Math.min(spot.width, spot.height) * 0.3) / scale;
      const big = (Math.hypot(innerWidth, innerHeight) * 0.8) / scale;
      const move = smooth(between(zoom * 1.8));
      live.x = gsap.utils.interpolate(spot.left + spot.width / 2, innerWidth / 2, move) / scale;
      live.y = gsap.utils.interpolate(spot.top + spot.height * 0.46, innerHeight / 2, move) / scale;
      // Growing by ratio, not by pixels, reads as moving closer at a steady speed.
      live.r = small * Math.pow(big / small, zoom);
      live.zoom = zoom;
      live.hand += (second.current - live.hand) * Math.min(1, delta * 12);

      layer.style.opacity = String(inside ? 1 - (p - 0.8) / 0.2 : 1);
      layer.style.clipPath = box.top > 0 ? `inset(${box.top / scale}px 0 0 0)` : "";
      clock.frame(time);
    };

    const size = new ResizeObserver(() => clock?.resize(layer.clientWidth, layer.clientHeight));
    const near = new IntersectionObserver(
      async ([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        try {
          const { createClock } = await import("@/components/art/scenes/clock3d");
          if (gone) return;
          clock = createClock(canvas.current!, live);
          clock.resize(layer.clientWidth, layer.clientHeight);
          size.observe(layer);
        } catch (error) {
          console.warn("Clock scene unavailable.", error);
        }
      },
      { rootMargin: "900px 0px" },
    );
    near.observe(section);
    gsap.ticker.add(tick);

    return () => {
      gone = true;
      gsap.ticker.remove(tick);
      near.disconnect();
      size.disconnect();
      clock?.dispose();
      scene.style.visibility = "";
      if (next) next.style.translate = "";
    };
  }, []);

  return (
    <div ref={host} aria-hidden className="pointer-events-none invisible fixed inset-0 z-30">
      <canvas ref={canvas} className="size-full" />
    </div>
  );
}

export function OffHoursClock() {
  const motion = useMedia(MOTION_OK);

  return (
    <section id="clock" className="relative isolate z-20 text-white motion-safe:pointer-events-none motion-safe:-mb-[calc(100*var(--svh))] motion-safe:pin:h-[calc(270*var(--svh))]">
      <TideEdge color="var(--color-ultra)" />
      <div
        data-scene
        className="grain pointer-events-auto relative bg-ultra motion-safe:pin:sticky motion-safe:pin:top-0 motion-safe:pin:flex motion-safe:pin:h-[calc(100*var(--svh))] motion-safe:pin:flex-col motion-safe:pin:justify-center motion-safe:pin:overflow-clip motion-safe:pin:pt-16"
      >
        <div className="shell relative grid items-center gap-10 py-[clamp(72px,7vw,104px)] lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-16 motion-safe:max-lg:pb-0 motion-safe:pin:py-6">
          <div data-aside className="flex flex-col gap-8 motion-safe:pin:gap-[clamp(18px,3*var(--svh),32px)]">
            <BlurText className="display text-[clamp(38px,4.45vw,64px)]">The price follows the clock.</BlurText>
            <p className="max-w-[52ch] text-[clamp(16px,1.25vw,18px)] leading-[1.55] text-white/75">
              A trading firm that buys your shares has to wait until the fund opens to get its money back, so it asks for a small discount. The
              closer opening time gets, the smaller that discount becomes.
            </p>
            <Countdown />
          </div>
          <FundTicker className="-mx-5 pin:hidden" />
          <div data-track-zoom className="motion-safe:h-[calc(250*var(--svh))] motion-safe:pin:h-auto">
            <div className="flex items-center justify-center motion-safe:sticky motion-safe:top-0 motion-safe:h-[calc(100*var(--svh))] motion-safe:pin:static motion-safe:pin:h-auto">
              <div data-slot role="img" aria-label="A porcelain clock standing in dark water" className="aspect-square w-full max-w-[600px]">
                {!motion && (
                  <LiquidArt
                    picture="clock"
                    still="/art/clock.webp"
                    alt=""
                    className="size-full [mask-image:radial-gradient(circle_at_50%_50%,#000_52%,transparent_70%)]"
                  />
                )}
              </div>
            </div>
          </div>
        </div>
        <div data-aside className="hidden pin:block">
          <FundTicker />
        </div>
      </div>
      {motion && <ZoomClock />}
    </section>
  );
}
