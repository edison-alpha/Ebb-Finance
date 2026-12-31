import { demoLines } from "@ebb/sdk/funds";
import { FundToken } from "@/components/icons/brand";
import { BlurText } from "@/components/motion/text";
import { TideEdge } from "@/components/motion/tide-edge";
import { Button } from "@/components/ui/primitives";
import { links } from "@/lib/site";

const funds = Object.entries(demoLines);

/** What can be sold, as one row of logos. */
export function Funds() {
  return (
    <section id="funds" className="relative bg-ink text-white">
      <TideEdge color="var(--color-ink)" />
      <div className="shell section-pad flex flex-col gap-10">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between lg:gap-16">
          <BlurText className="display max-w-[14ch] text-[clamp(38px,4.45vw,64px)]">{`${funds.length} funds you can try.`}</BlurText>
          <p className="max-w-[50ch] text-[clamp(16px,1.25vw,18px)] leading-[1.55] text-white/70">
            A fund share is your part of a pot that buys things like government debt. These are our own testnet versions of real tokens on Stellar, at the real price of a share. The issuers are not involved.
          </p>
        </div>
        <ul className="flex flex-wrap gap-2.5 xl:flex-nowrap xl:justify-between xl:gap-0">
          {funds.map(([code, { name }]) => (
            <li key={code}>
              <a href={`/fund/${code.toLowerCase()}`} aria-label={`${code}, ${name}`} title={`${code}, ${name}`} className="block rounded-full transition-transform duration-300 ease-ebb hover:-translate-y-1.5">
                <FundToken code={code} size={48} />
              </a>
            </li>
          ))}
        </ul>
        <div>
          <Button href={links.allFunds} arrow>
            See all funds
          </Button>
        </div>
      </div>
    </section>
  );
}
