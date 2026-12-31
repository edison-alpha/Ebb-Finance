import Link from "next/link";
import { CoinStack } from "@/components/art/art";
import { BlurText } from "@/components/motion/text";
import { TideEdge } from "@/components/motion/tide-edge";
import { Button } from "@/components/ui/primitives";
import { links, market, replay } from "@/lib/site";

const small = replay.find((r) => r.size === "$10,000")!;
const stats = [
  { figure: `${market.smallFilled} of ${market.small}`, text: "waiting sales up to $10,000 could have sold completely, at full price" },
  { figure: `${small.hours} hours`, text: "earlier than the fund would have paid, for a typical one of those sales" },
];

export function ForBuyers() {
  return (
    <section id="buyers" className="relative bg-ink text-white">
      <TideEdge color="var(--color-ink)" />
      <div className="shell section-pad grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,540px)] lg:gap-20">
        <div className="flex flex-col gap-8">
          <BlurText className="display text-[clamp(38px,4.45vw,64px)]">Every exit is someone’s entry.</BlurText>
          <p className="max-w-[54ch] text-[clamp(16px,1.25vw,18px)] leading-[1.55] text-white/70">
            People who want to buy into the fund wait for Monday too. Pay the full price and go first in line, or ask for a small discount and
            go later. Your USDC stays in your wallet until someone sells to you.
          </p>
          <dl className="grid gap-6 border-t border-white/15 pt-8 sm:grid-cols-2">
            {stats.map((stat) => (
              <div key={stat.text} className="flex flex-col-reverse justify-end gap-2.5">
                <dt className="max-w-[30ch] text-[15px] leading-[1.45] text-white/70">{stat.text}</dt>
                <dd className="tabular whitespace-nowrap text-[clamp(30px,2.6vw,40px)] font-light leading-none tracking-[-0.04em]">{stat.figure}</dd>
              </div>
            ))}
          </dl>
          <p className="max-w-[54ch] text-[15px] leading-[1.55] text-white/70">
            Lending markets can use Ebb too: a loan that goes bad on a Sunday is repaid from people who want in.{" "}
            <Link href={links.lend} className="relative text-aqua underline underline-offset-4 after:absolute after:-inset-y-3 after:inset-x-0">See it on the safety page</Link>
          </p>
          <p className="text-[14px] leading-[1.55] text-white/60">
            Our replay of {market.days} days of real orders for BENJI, a fund on Stellar, up to 30 December 2026.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button href={links.buy} arrow>
              Buy fund shares
            </Button>
            <Button href={links.live} variant="outline">
              See the evidence
            </Button>
          </div>
        </div>
        <CoinStack className="aspect-square w-full overflow-hidden rounded-[28px] bg-[#02020c] sm:rounded-stage" />
      </div>
    </section>
  );
}
