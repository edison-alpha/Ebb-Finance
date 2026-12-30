"use client";

import { type PointerEvent, useEffect, useRef, useState } from "react";
import { useScroll } from "@/components/motion/smooth-scroll";
import { gsap, MOTION_OK, useGSAP } from "@/lib/gsap";
import { useIssuerClock } from "@/lib/issuer-clock";
import { SceneCanvas } from "./scene-canvas";
import type { CoinFlowLive } from "./scenes/coin-flow";
import type { CoinStackLive } from "./scenes/coin-stack";
import type { LiquidLive } from "./scenes/liquid";

const loadCoinFlow = () => import("./scenes/coin-flow");
const loadLiquid = () => import("./scenes/liquid");
const loadCoinStack = () => import("./scenes/coin-stack");

/** Vault to bowl. Coins launch in a burst, settle to a steady beat, and hurry
 *  along when the page is scrolled. */
export function CoinFlow({ onLand }: { onLand?: () => void }) {
  const { velocity } = useScroll();
  const landed = useRef(onLand);
  useEffect(() => void (landed.current = onLand));

  const [live] = useState<CoinFlowLive>(() => ({
    rate: 5.5,
    dip: 0,
    glow: 0.12,
    onLand() {
      gsap.killTweensOf(live, "dip,glow");
      gsap.timeline()
        .to(live, { dip: 9, duration: 0.09, ease: "power2.out" })
        .to(live, { dip: 0, duration: 1.1, ease: "elastic.out(1.1,.32)" });
      gsap.fromTo(live, { glow: 0.75 }, { glow: 0.12, duration: 1.3, ease: "power2.out" });
      landed.current?.();
    },
  }));

  useGSAP(() => {
    const cruise = { base: 5.5 };
    gsap.to(cruise, { base: 1, duration: 4.2, delay: 0.4, ease: "power3.inOut" });
    const follow = () => {
      const target = cruise.base + Math.min(Math.abs(velocity()) * 0.045, 2.6);
      live.rate += (target - live.rate) * 0.08;
    };
    gsap.ticker.add(follow);
    return () => gsap.ticker.remove(follow);
  });

  return (
    <SceneCanvas
      load={loadCoinFlow}
      params={live}
      still="/art/hero.webp"
      priority
      alt="Silver coins fly in an arc from a closed bank vault into a glowing bowl"
      className="size-full"
    />
  );
}

type LiquidProps = {
  picture: LiquidLive["picture"];
  still: string;
  alt: string;
  className?: string;
  start?: string;
  end?: string;
};

/** A picture whose liquid parts move, rise with the scroll and answer the pointer. */
export function LiquidArt({ picture, still, alt, className, start = "top 95%", end = "center 55%" }: LiquidProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [live] = useState<LiquidLive>(() => ({ picture, rise: 0, hand: 0, x: 0.5, y: 0.8, stir: 0 }));

  useGSAP(
    () => {
      gsap.fromTo(live, { rise: 0 }, { rise: 1, ease: "sine.out", scrollTrigger: { trigger: ref.current, start, end, scrub: 1 } });
    },
    { scope: ref },
  );

  const stir = (event: PointerEvent) => {
    const box = event.currentTarget.getBoundingClientRect();
    gsap.killTweensOf(live, "x,y,stir");
    gsap.to(live, { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height, duration: 0.5 });
    gsap.timeline().to(live, { stir: 1, duration: 0.25 }).to(live, { stir: 0, duration: 2.2, ease: "power2.out" });
  };

  return (
    <div ref={ref} onPointerMove={stir} className={className}>
      {picture === "clock" && <SecondHand live={live} />}
      <SceneCanvas load={loadLiquid} params={live} still={still} alt={alt} className="size-full" />
    </div>
  );
}

/** Ticks the clock hand in step with the countdown beside it. */
function SecondHand({ live }: { live: LiquidLive }) {
  const left = useIssuerClock()?.left;
  useEffect(() => {
    if (left === undefined) return;
    const target = -(left * Math.PI) / 30;
    // First reading: line up without spinning through days of seconds.
    if (Math.abs(target - live.hand) > 1) live.hand = target - 0.1;
    const tween = gsap.to(live, { hand: target, duration: 0.7, ease: "elastic.out(1,.45)" });
    return () => void tween.kill();
  }, [left, live]);
  return null;
}

/** Coins drop into a stack as the section scrolls in; one stays afloat above it. */
export function CoinStack({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [live] = useState<CoinStackLive>(() => ({ drops: Array<number>(7).fill(1), burst: Array<number>(8).fill(0), hover: 0, orbit: -0.5, tiltX: 0, tiltY: 0 }));

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        const tl = gsap.timeline({ scrollTrigger: { trigger: ref.current, start: "top 68%", once: true } });
        live.drops.forEach((_, i) => tl.to(live.drops, { [i]: 0, duration: 0.85, ease: "bounce.out" }, i * 0.13));
        tl.to(live, { hover: 1, duration: 1.4, ease: "power4.out" }, "-=.35");
        gsap.to(live, { orbit: 0.45, ease: "none", scrollTrigger: { trigger: ref.current, start: "top bottom", end: "bottom top", scrub: 1 } });
      });
    },
    { scope: ref },
  );

  const tilt = (tiltX: number, tiltY: number) => {
    gsap.killTweensOf(live, "tiltX,tiltY");
    gsap.to(live, { tiltX, tiltY, duration: 1.1 });
  };

  // Hovering or pressing throws the coins apart; they then stack again, bottom first.
  const flight = useRef<gsap.core.Timeline>(null);
  const scatter = () => {
    if (!matchMedia(MOTION_OK).matches || flight.current?.isActive() || live.hover < 0.5) return;
    const tl = gsap.timeline();
    live.burst.forEach((_, i) => {
      tl.to(live.burst, { [i]: 1, duration: 0.6, ease: "power3.out" }, (live.burst.length - 1 - i) * 0.025);
      tl.to(live.burst, { [i]: 0, duration: 0.8, ease: "power2.inOut" }, 1.3 + i * 0.11);
    });
    flight.current = tl;
  };

  return (
    <div
      ref={ref}
      onPointerEnter={scatter}
      onClick={scatter}
      onPointerMove={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        tilt(((event.clientX - box.left) / box.width) * 2 - 1, ((event.clientY - box.top) / box.height) * 2 - 1);
      }}
      onPointerLeave={() => tilt(0, 0)}
      className={`cursor-pointer ${className}`}
    >
      <SceneCanvas
        load={loadCoinStack}
        params={live}
        still="/art/coins.webp"
        alt="A stack of silver coins under blue light, with one more coin floating above it"
        className="size-full"
      />
    </div>
  );
}
