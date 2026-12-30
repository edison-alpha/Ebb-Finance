"use client";

import { PlusIcon } from "@moebicon/pro/icons/plus";
import { useId, useState } from "react";
import { BlurText } from "@/components/motion/text";
import { Button } from "@/components/ui/primitives";
import { ScrollTrigger } from "@/lib/gsap";
import { links } from "@/lib/site";

const questions = [
  {
    q: "What are fund shares, USDC and the full price?",
    a: "A fund pools money and invests it, and a share is your part of it. USDC is a digital dollar issued by Circle. The full price is what the fund itself says one share is worth. Professionals call it NAV, short for net asset value.",
  },
  {
    q: "Who is Ebb for?",
    a: "Anyone who holds fund shares on a blockchain and needs cash before the fund opens again: companies, investment groups and individuals, over a night, a weekend or a holiday.",
  },
  {
    q: "Does Ebb ever hold my shares?",
    a: "Not while you wait. They stay in your wallet until a buyer is there, then shares and USDC change hands in one step. If any part fails, nothing moves.",
  },
  {
    q: "How is my price set?",
    a: "Buyers who want the fund itself pay the full price and go first. Trading firms, also called market makers, take the rest at a discount: a small fixed part, plus a part for the time until the fund pays them. That second part shrinks by itself as opening time gets closer. Ebb takes 0.01%.",
  },
  {
    q: "What if nobody is buying?",
    a: "Then there is no sale, and you see that before you confirm anything. You can wait in line for a full-price buyer, or go to the fund when it opens. Ebb never locks your shares.",
  },
  {
    q: "What happens to the shares after I sell?",
    a: "They belong to the buyer, who gets what the fund earns from then on and can cash them in at the fund for the full price. Nothing comes back to you.",
  },
  {
    q: "Does a return ticket guarantee my place?",
    a: "No. It puts you in line to buy your shares back at full price, and it works only when someone else sells. If nobody does, you buy from the fund when it opens.",
  },
  {
    q: "Is this live with real money?",
    a: "No. The app trades on Stellar’s test network, with test money that is worth nothing. The programs there really run, but LXF is a made-up fund and nobody has audited Ebb yet.",
  },
];

function Question({ q, a, open, onToggle }: { q: string; a: string; open: boolean; onToggle: () => void }) {
  const id = useId();
  return (
    <div className="border-b border-line">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={onToggle}
          className="flex w-full items-center justify-between gap-6 py-6 text-left text-[clamp(18px,1.55vw,22px)] tracking-[-0.02em] transition-colors hover:text-brand"
        >
          {q}
          <PlusIcon size={24} className={`shrink-0 text-brand transition-transform duration-500 ease-ebb ${open ? "rotate-[135deg]" : ""}`} />
        </button>
      </h3>
      <div
        id={id}
        inert={!open}
        onTransitionEnd={(e) => e.propertyName === "grid-template-rows" && ScrollTrigger.refresh()}
        className={`grid transition-[grid-template-rows,opacity,filter] duration-500 ease-ebb ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr] opacity-0 blur-sm"}`}
      >
        <div className="overflow-hidden">
          <p className="max-w-[62ch] pb-7 text-[16px] leading-[1.6] text-muted">{a}</p>
        </div>
      </div>
    </div>
  );
}

export function Faq() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className="on-paper relative bg-paper">
      <div className="shell grid gap-12 pb-[clamp(110px,12vw,180px)] pt-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:gap-20">
        <div className="flex flex-col items-start gap-7 lg:sticky lg:top-28 lg:self-start">
          <BlurText className="display text-[clamp(36px,3.9vw,56px)]">Questions, in plain words.</BlurText>
          <p className="max-w-[36ch] text-[17px] leading-[1.55] text-muted">Want to see the rules at work? Try to break them on the safety page.</p>
          <Button href={links.proof} variant="dark">
            Open the safety page
          </Button>
        </div>
        <div className="border-t border-line">
          {questions.map((item, i) => (
            <Question key={item.q} {...item} open={open === i} onToggle={() => setOpen(open === i ? null : i)} />
          ))}
        </div>
      </div>
    </section>
  );
}
