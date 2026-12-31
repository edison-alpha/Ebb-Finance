"use client";

import { useRef } from "react";
import { LiveMark } from "@/components/icons/live-mark";
import { gsap, MOTION_OK, useGSAP } from "@/lib/gsap";

const Crest = () => (
  <svg viewBox="0 0 1440 120" preserveAspectRatio="none" fill="currentColor" className="absolute bottom-[calc(100%-1px)] h-[16vh] w-full">
    <path d="M0 120V62C170 6 330 4 520 56S880 122 1090 66 1350 14 1440 44V120Z" />
  </svg>
);

/** Each visit to the landing page opens once under high tide: the three currents meet to
 *  form the mark, then the water drains and leaves the page. The head script in
 *  the root layout decides whether it shows; pressing it hurries it along. */
export function Splash() {
  const root = useRef<HTMLButtonElement>(null);

  useGSAP(
    () => {
      const html = document.documentElement;
      if (!html.classList.contains("splash")) return;
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        const [crest, left, right] = gsap.utils.toArray<SVGGElement>("[data-part]", root.current);
        gsap.set([crest, left, right], { transformOrigin: "50% 50%" });
        const drain = { yPercent: 118, ease: "power3.inOut", duration: 0.95 };
        gsap
          .timeline({
            onComplete: () => {
              html.classList.remove("splash");
              gsap.globalTimeline.timeScale(1);
              gsap.ticker.lagSmoothing(0);
            },
          })
          .fromTo(crest, { x: 26, y: -30, rotation: 130 }, { x: 0, y: 0, rotation: 0, duration: 0.95, ease: "back.out(1.3)" }, 0.05)
          .fromTo(left, { x: -36, y: 14, rotation: -150 }, { x: 0, y: 0, rotation: 0, duration: 0.95, ease: "back.out(1.3)" }, 0.13)
          .fromTo(right, { x: 32, y: 26, rotation: 150 }, { x: 0, y: 0, rotation: 0, duration: 0.95, ease: "back.out(1.3)" }, 0.21)
          .to([crest, left, right], { opacity: 1, duration: 0.35, stagger: 0.08, ease: "none" }, 0.05)
          .fromTo("[data-word]", { width: 0 }, { width: "auto", opacity: 1, duration: 0.7, ease: "power3.inOut" }, 0.85)
          .to("[data-water]", { ...drain, stagger: 0.12 }, 1.55)
          .timeScale(1.7);
      });
    },
    { scope: root },
  );

  const skip = () => {
    gsap.ticker.lagSmoothing(0);
    gsap.globalTimeline.timeScale(4);
  };

  return (
    <button ref={root} type="button" aria-label="Skip the intro" onClick={skip} className="splash-screen fixed inset-0 z-[90] w-full cursor-default overflow-clip">
      <span data-water className="absolute inset-0 z-10 grid place-items-center bg-ultra text-white">
        <span className="absolute inset-0 text-ultra"><Crest /></span>
        <span className="grain absolute inset-0" />
        <span className="relative flex items-center">
          <LiveMark size="clamp(72px, 9vw, 116px)" />
          <span data-word className="overflow-hidden whitespace-nowrap pl-[0.35em] text-[clamp(36px,5vw,64px)] leading-[1.3] tracking-[-0.05em]">Ebb Finance</span>
        </span>
      </span>
      <span data-water className="absolute inset-0 bg-[#6a5cff] text-[#6a5cff]"><Crest /></span>
    </button>
  );
}
