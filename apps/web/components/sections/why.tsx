"use client";

import type { IconProps } from "@moebicon/pro";
import { BanknoteIcon } from "@moebicon/pro/icons/banknote";
import { ClockIcon } from "@moebicon/pro/icons/clock";
import { FlaskIcon } from "@moebicon/pro/icons/flask";
import { GaugeIcon } from "@moebicon/pro/icons/gauge";
import { HandshakeIcon } from "@moebicon/pro/icons/handshake";
import { SnowflakeIcon } from "@moebicon/pro/icons/snowflake";
import { ShieldCheckIcon } from "@moebicon/pro/icons/shield-check";
import { WalletIcon } from "@moebicon/pro/icons/wallet";
import { type ComponentType, useRef } from "react";
import { MoebIcon } from "@/components/icons/moeb";
import { TideEdge } from "@/components/motion/tide-edge";
import { SectionHeader } from "@/components/ui/primitives";
import { gsap, MOTION_OK, useGSAP } from "@/lib/gsap";

const reasons: { icon: ComponentType<IconProps>; title: string; body: string }[] = [
  { icon: WalletIcon, title: "Stays in your wallet", body: "Shares and USDC move only at the moment of a sale. Ebb never keeps them for you." },
  { icon: HandshakeIcon, title: "Both sides or neither", body: "The swap happens in one step. If any part of it fails, nothing moves." },
  { icon: ShieldCheckIcon, title: "Approved people only", body: "The fund decides who may hold its shares. Both sides are checked against its list." },
  { icon: ClockIcon, title: "Fresh prices only", body: "Sales stop when the fund’s price is more than two hours late." },
  { icon: GaugeIcon, title: "Buyers set a limit", body: "An order never spends more than its amount, and it ends after 1, 7 or 30 days, as the buyer chose." },
  { icon: BanknoteIcon, title: "A sale, not a loan", body: "You sell your shares, and the USDC is yours. There is no interest and nothing to repay." },
  { icon: SnowflakeIcon, title: "A freeze can’t trap anyone", body: "Ebb never holds your shares or USDC, so a fund freezing one wallet stops only that wallet." },
  { icon: FlaskIcon, title: "Honest about today", body: "Ebb runs on a test network, with test money. The programs behind it are not audited yet." },
];

export function WhyEbb() {
  const ref = useRef<HTMLUListElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        // Columns arrive at different depths and level out, row by row.
        gsap.utils.toArray<HTMLElement>("li", ref.current).forEach((tile, i) => {
          gsap.from(tile, {
            y: 50 + (i % 4) * 34,
            ease: "none",
            scrollTrigger: { trigger: ref.current, start: "top bottom", end: "top 40%", scrub: 0.6 + (i % 4) * 0.15 },
          });
        });
      });
    },
    { scope: ref },
  );

  return (
    <section id="safety" className="on-paper relative bg-paper">
      <TideEdge color="var(--color-paper)" />
      <div className="shell section-pad flex flex-col gap-14">
        <SectionHeader
          title="Rules that protect both sides."
          body="What Ebb checks before any money moves, and what is still only a test today."
        />
        <ul ref={ref} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {reasons.map((reason, i) => (
            <li
              key={reason.title}
              data-icon-trigger
              className="flex flex-col gap-10 rounded-[20px] border border-line bg-white p-6 transition-colors duration-300 hover:border-brand/35"
            >
              <MoebIcon icon={reason.icon} variant="glass" hue={245} size={48} delay={(i % 4) * 0.09} />
              <div className="flex flex-col gap-2">
                <h3 className="text-[19px] tracking-[-0.02em]">{reason.title}</h3>
                <p className="text-[15px] leading-[1.5] text-muted">{reason.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
