"use client";

import { type ReactNode, useRef } from "react";
import { gsap, introDelay, MOTION_OK, SplitText, useGSAP } from "@/lib/gsap";

type BlurTextProps = {
  as?: "h1" | "h2" | "p" | "div";
  children: ReactNode;
  className?: string;
  /** "load" plays at once, "enter" when scrolled into view, "scrub" follows the scroll. */
  when?: "load" | "enter" | "scrub";
  delay?: number;
};

/** Words surface out of a blur, the way something rises through water. */
export function BlurText({ as: Tag = "h2", children, className, when = "enter", delay = 0 }: BlurTextProps) {
  const ref = useRef<HTMLHeadingElement & HTMLParagraphElement & HTMLDivElement>(null);

  useGSAP(
    () => {
      const el = ref.current!;
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        const split = SplitText.create(el, {
          type: "words",
          wordsClass: "blur-line",
          autoSplit: true,
          onSplit: ({ words }) => {
            gsap.set(el, { visibility: "visible" });
            return gsap.from(words, {
              opacity: 0,
              yPercent: 45,
              filter: "blur(16px)",
              duration: 1.1,
              delay: when === "load" ? delay + introDelay() : delay,
              stagger: { each: 0.055 },
              clearProps: when === "scrub" ? "" : "filter,willChange",
              scrollTrigger:
                when === "load"
                  ? undefined
                  : when === "scrub"
                    ? { trigger: el, start: "top 88%", end: "bottom 48%", scrub: 0.6 }
                    : { trigger: el, start: "top 82%", once: true },
            });
          },
        });
        return () => split.revert();
      });
    },
    { scope: ref },
  );

  return (
    <Tag ref={ref} data-reveal className={className}>
      {children}
    </Tag>
  );
}

type CountUpProps = { value: number; decimals?: number; prefix?: string; suffix?: string; className?: string };

/** Counts to its value once, when it scrolls into view. */
export function CountUp({ value, decimals = 0, prefix = "", suffix = "", className }: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const format = (n: number) =>
    prefix + n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + suffix;

  useGSAP(() => {
    const el = ref.current!;
    const mm = gsap.matchMedia();
    mm.add(MOTION_OK, () => {
      const state = { n: 0 };
      gsap.to(state, {
        n: value,
        duration: 1.8,
        ease: "power2.out",
        onUpdate: () => void (el.textContent = format(state.n)),
        scrollTrigger: { trigger: el, start: "top 90%", once: true },
      });
    });
  });

  return (
    <span ref={ref} className={className}>
      {format(value)}
    </span>
  );
}
