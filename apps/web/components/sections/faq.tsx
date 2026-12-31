"use client";

import { PlusIcon } from "@moebicon/pro/icons/plus";
import { useId, useState } from "react";
import { TideEdge } from "@/components/motion/tide-edge";
import { BlurText } from "@/components/motion/text";
import { Button } from "@/components/ui/primitives";
import { ScrollTrigger } from "@/lib/gsap";
import { links } from "@/lib/site";

const questions = [
  {
    q: "Which assets can I sell on Ebb?",
    a: "Tokens that are shares of a fund. The app has 19, from Franklin Templeton, Ondo, Spiko, Amundi, WisdomTree, Janus Henderson and Etherfuse. Most of them hold government debt, from the US and Europe to Mexico and Brazil. They are our own testnet versions of real funds and bonds on Stellar, with the same names. Their issuers are not involved. To trade the real BENJI, Franklin Templeton would first have to approve Ebb.",
  },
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
    q: "Why is there no pool?",
    a: "A pool is money that somebody puts aside in advance, and they want to be paid while it sits there. Ebb first looks for a person who wants the fund anyway, so nobody has to be paid for waiting. That is why a full-price sale costs only 0.01%. The other side of it: if nobody is buying right now, the money comes from the fund, once it opens.",
  },
  {
    q: "How is my price set?",
    a: "Buyers who want the fund itself pay the full price and go first. Trading firms, also called market makers, take the rest at a discount: a small fixed part, plus a part for the time until the fund pays them. That second part shrinks by itself as opening time gets closer. Ebb takes 0.01%.",
  },
  {
    q: "What if nobody is buying?",
    a: "Then the fund pays. You place one order at full price. Buyers can take it until the fund opens, and whatever is left goes back to the fund, which pays its full price. You sign once and don’t have to return, and Ebb takes no fee for that part. The shares stay in your wallet until then, and you can cancel. On mainnet this needs the fund’s permission, like everything else here. Our test fund gives it.",
  },
  {
    q: "What happens to the shares after I sell?",
    a: "They belong to the buyer, who gets what the fund earns from then on and can redeem them at the fund for the full price. Nothing comes back to you.",
  },
  {
    q: "Is this a loan against my shares?",
    a: "No, it is a sale. Someone else becomes the owner of your shares, and the USDC is yours, with no interest and nothing to repay. If you want the fund again later, place a buy order like anyone else, or buy from the fund when it opens.",
  },
  {
    q: "On which networks can I get the money?",
    a: "Stellar, Base, Ethereum, Arbitrum, Optimism, Polygon and Avalanche. You pick one and type an address there, and a single signature sells the shares and sends the USDC. If it can’t be sent, nothing is sold. It travels through CCTP, Circle’s own bridge. Circle takes a fee, 5 to 8 cents in our tests, and delivers in about 10 seconds, or 40 on Ethereum. On the test network a payout can’t be larger than the reserve of test USDC we keep for it.",
  },
  {
    q: "Is Ebb ready for quantum computers?",
    a: "Partly. A large enough quantum computer could one day forge the signatures most blockchains use. So every fund price on Ebb already needs a second kind of signature, ML-DSA-65, which is built to withstand that. Your wallet is a separate matter: ordinary Stellar accounts cannot use such keys yet, and Stellar plans to add them in 2027.",
  },
  {
    q: "Is this live with real money?",
    a: "No. The app trades on Stellar’s test network, with test money that is worth nothing. The programs there really run, but the fund tokens are our own test versions and nobody has audited Ebb yet.",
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
      <TideEdge color="var(--color-paper)" />
      <div className="shell grid gap-12 section-pad lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:gap-20">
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
