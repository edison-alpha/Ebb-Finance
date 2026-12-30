"use client";

import { useRef } from "react";
import { LiquidArt } from "@/components/art/art";
import { BlurText, CountUp } from "@/components/motion/text";
import { TideEdge } from "@/components/motion/tide-edge";
import { gsap, MOTION_OK, useGSAP } from "@/lib/gsap";
import { links } from "@/lib/site";

const stats = [
  {
    figure: <CountUp prefix="$" value={5} suffix="B+" />,
    text: "Real-world assets kept on Stellar, passed in early November 2026",
    source: "SDF, Q3 2026 report",
    href: links.sdfReport,
  },
  {
    figure: <CountUp value={12.7} decimals={1} suffix="%" />,
    text: "Stellar’s share of real-world assets on all blockchains",
    source: "SDF, Q3 2026 report",
    href: links.sdfReport,
  },
  {
    figure: <CountUp prefix="~" value={0.1} decimals={1} suffix="%" />,
    text: "Of those assets backed a loan on Stellar in October 2026: $4.2M of $3.56B",
    source: "RedStone, Oct 2026",
  },
  {
    figure: "1 p.m. PT",
    text: "Latest time to ask Franklin’s blockchain money fund for your cash, business days only",
    source: "FOBXX prospectus, SEC",
  },
];

export function Opportunity() {
  const ref = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        // The picture opens like the door it shows, from a slit to its full frame.
        gsap.fromTo(
          "[data-frame]",
          { clipPath: "inset(12% 34% 12% 34% round 28px)" },
          {
            clipPath: "inset(0% 0% 0% 0% round 28px)",
            ease: "none",
            scrollTrigger: { trigger: "[data-frame]", start: "top 92%", end: "center 55%", scrub: 0.8 },
          },
        );
        gsap.from("[data-rule]", {
          scaleX: 0,
          transformOrigin: "0 50%",
          duration: 1.4,
          ease: "power3.inOut",
          scrollTrigger: { trigger: "[data-rule]", start: "top 90%", once: true },
        });
        gsap.from("[data-stat]", {
          opacity: 0,
          y: 26,
          filter: "blur(10px)",
          stagger: 0.12,
          clearProps: "opacity,transform,filter",
          scrollTrigger: { trigger: "[data-rule]", start: "top 88%", once: true },
        });
      });
    },
    { scope: ref },
  );

  return (
    <section ref={ref} className="relative bg-ink text-white">
      <TideEdge color="var(--color-ink)" />
      <div className="shell section-pad flex flex-col gap-[72px]">
        <div className="flex flex-col gap-14 lg:flex-row lg:items-center lg:gap-20">
          <div className="flex min-w-0 flex-1 flex-col gap-7">
            <h2 className="display text-[clamp(38px,4.45vw,64px)]">
              <BlurText as="div" when="scrub" className="text-white/60">
                $5 billion of real-world assets.
              </BlurText>
              <BlurText as="div" when="scrub">
                One exit door, open on weekdays.
              </BlurText>
            </h2>
            <p className="max-w-[62ch] text-[clamp(16px,1.25vw,18px)] leading-[1.55] text-white/70">
              Stellar, a public blockchain, became one of the biggest homes for fund shares. Yet the fund still pays people out only in its
              own office hours. Ebb is a second door, for the hours when the first one is shut.
            </p>
          </div>
          <div data-frame className="aspect-[4/5] w-full max-w-[456px] shrink-0 overflow-hidden rounded-[28px] max-lg:mx-auto lg:w-[35.6%]">
            <LiquidArt
              picture="path"
              still="/art/path.webp"
              alt="A white tide pulls back and leaves a path of silver coins leading to a bright open door"
              className="size-full"
            />
          </div>
        </div>
        <div>
          <div data-rule className="h-px bg-white/15" />
          <dl className="grid sm:grid-cols-2 lg:grid-cols-4">
            {stats.map((stat, i) => (
              <div
                key={stat.source + i}
                data-stat
                className="flex flex-col gap-3.5 border-white/15 py-7 max-sm:border-b sm:px-7 sm:even:border-l lg:border-l lg:pb-0 lg:first:border-l-0 lg:first:pl-0"
              >
                <dd className="tabular whitespace-nowrap text-[clamp(44px,4.45vw,64px)] font-light leading-none tracking-[-0.04em]">{stat.figure}</dd>
                <dt className="max-w-[34ch] text-[15px] leading-[1.5] text-white/75">{stat.text}</dt>
                <dd className="mt-auto font-mono text-[12px] text-aqua/85">
                  {stat.href ? (
                    <a href={stat.href} target="_blank" rel="noreferrer" className="-my-3.5 inline-block py-3.5 underline decoration-aqua/30 underline-offset-4 hover:decoration-aqua">
                      {stat.source}
                    </a>
                  ) : (
                    stat.source
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
