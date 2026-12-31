"use client";

import { CheckIcon } from "@moebicon/pro/icons/check";
import { MinusIcon } from "@moebicon/pro/icons/minus";
import { useRef } from "react";
import { TideEdge } from "@/components/motion/tide-edge";
import { SectionHeader } from "@/components/ui/primitives";
import { gsap, MOTION_OK, useGSAP } from "@/lib/gsap";
import { links } from "@/lib/site";

type Lane = {
  id: "issuer" | "ebb";
  title: string;
  badge: string;
  steps: [when: string, what: string][];
  points: string[];
  total: number;
  unit: string;
  note: string;
};

const lanes: Lane[] = [
  {
    id: "issuer",
    title: "Wait for the fund",
    badge: "Today",
    steps: [["Fri 17:01", "You ask for cash"], ["Sat–Sun", "Fund closed"], ["Mon 09:00", "Fund opens"], ["Tue 09:00", "Cash arrives"]],
    points: ["Closed at night, on weekends and on holidays", "Cash comes one business day later", "Only one way out: the fund itself"],
    total: 88,
    unit: "hours",
    note: "from Friday evening to cash, if the fund pays the next business day",
  },
  {
    id: "ebb",
    title: "Sell with Ebb",
    badge: "Test network",
    steps: [["Fri 17:01", "You ask for a price"], ["+1 s", "Buyers found"], ["+2 s", "You confirm"], ["+10 s", "Cash arrives"]],
    points: ["Any hour, as long as someone is buying", "Full price first, then the smallest discount", "Your shares stay with you until they are sold"],
    total: 10,
    unit: "seconds",
    note: "or less in our own sales on Stellar’s test network, from asking for a price to cash",
  },
];

function LaneCard({ lane }: { lane: Lane }) {
  const ebb = lane.id === "ebb";
  return (
    <article
      data-lane={lane.id}
      className={`relative isolate flex flex-col gap-8 rounded-[28px] p-7 sm:p-10 ${ebb ? "grain bg-ultra text-white" : "border border-line bg-white text-text"}`}
    >
      <div className="relative flex items-center justify-between gap-4">
        <h3 className="text-[clamp(24px,2.1vw,30px)] tracking-[-0.03em]">{lane.title}</h3>
        <span className={`rounded-full px-2.5 py-1 font-mono text-[12px] font-medium ${ebb ? "bg-white/15" : "bg-paper"}`}>{lane.badge}</span>
      </div>
      <ol className="relative grid grid-cols-2 gap-x-1.5 gap-y-5 sm:grid-cols-4">
        {lane.steps.map(([when, what], i) => (
          <li key={when} className="flex flex-col gap-2.5">
            <span className={`h-1 overflow-hidden rounded-full ${ebb ? "bg-white/20" : "bg-[#b9b6cf]/45"}`}>
              <span data-fill className={`block h-full origin-left rounded-full ${ebb ? (i === 3 ? "bg-aqua" : "bg-white/75") : i === 3 ? "bg-text" : "bg-[#8d89ab]"}`} />
            </span>
            <span data-step className="font-mono text-[13px] font-medium">{when}</span>
            <span data-step className={`text-[14px] ${ebb ? "text-white/75" : "text-muted"}`}>{what}</span>
          </li>
        ))}
      </ol>
      <ul className="relative flex flex-col gap-3 text-[clamp(15px,1.2vw,17px)]">
        {lane.points.map((point) => (
          <li key={point} className="flex items-center gap-3">
            {ebb ? <CheckIcon size={18} strokeWidth={2} className="shrink-0 text-aqua" /> : <MinusIcon size={18} strokeWidth={2} className="shrink-0 text-muted" />}
            {point}
          </li>
        ))}
      </ul>
      <div className={`relative mt-auto flex flex-wrap items-baseline gap-x-5 gap-y-2 border-t pt-8 ${ebb ? "border-white/15" : "border-text/15"}`}>
        <p className="tabular whitespace-nowrap text-[clamp(50px,5vw,72px)] font-light leading-none tracking-[-0.04em]">
          <span data-total>{lane.total}</span> {lane.unit}
        </p>
        <p className={`max-w-[220px] text-[15px] ${ebb ? "text-white/75" : "text-muted"}`}>{lane.note}</p>
      </div>
    </article>
  );
}

export function Problem() {
  const ref = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        // Same starting gun, two very different finish lines.
        const race = (id: Lane["id"], total: number, seconds: number) => {
          const $ = gsap.utils.selector(`[data-lane=${id}]`);
          const label = $("[data-total]")[0];
          const state = { n: 0 };
          const tl = gsap.timeline({ defaults: { ease: "none" } });
          $("[data-fill]").forEach((bar, i) => {
            tl.from(bar, { scaleX: 0, duration: seconds / 4 }, (i * seconds) / 4);
            tl.from($("[data-step]").slice(i * 2, i * 2 + 2), { opacity: 0.25, duration: 0.3 }, (i * seconds) / 4);
          });
          tl.to(state, { n: total, duration: seconds, onUpdate: () => void (label.textContent = String(Math.round(state.n))) }, 0);
          return tl;
        };
        gsap.timeline({ scrollTrigger: { trigger: "[data-lanes]", start: "top 62%", once: true } })
          .add(race("issuer", 88, 6.5), 0)
          .add(race("ebb", 10, 1.1), 0)
          .fromTo("[data-lane=ebb]", { boxShadow: "0 0 0 0 #8af0ffb0" }, { boxShadow: "0 0 0 22px #8af0ff00", duration: 1.1 }, 1.1);

        gsap.from("[data-lane]", {
          y: (i) => 70 + i * 70,
          ease: "none",
          scrollTrigger: { trigger: "[data-lanes]", start: "top bottom", end: "top 45%", scrub: 0.8 },
        });
      });
    },
    { scope: ref },
  );

  return (
    <section ref={ref} className="on-paper relative bg-paper">
      <TideEdge color="var(--color-paper)" />
      <div className="shell section-pad flex flex-col gap-14">
        <SectionHeader
          title="Funds keep office hours. Your money shouldn’t."
          body={<><a href={links.sdfReport} target="_blank" rel="noreferrer" className="text-text underline decoration-brand/40 underline-offset-4 hover:decoration-brand">More than $5 billion of real-world assets</a> are on Stellar, and those tokens move at any hour. The funds behind them pay out on business days only. Here is the same sale on a Friday evening, two ways.</>}
        />
        <div data-lanes className="grid gap-6 lg:grid-cols-2">
          {lanes.map((lane) => (
            <LaneCard key={lane.id} lane={lane} />
          ))}
        </div>
      </div>
    </section>
  );
}
