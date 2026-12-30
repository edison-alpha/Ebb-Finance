import { demoLines } from "@ebb/sdk/funds";
import { FundToken } from "@/components/icons/brand";
import { BlurText } from "@/components/motion/text";
import { TideEdge } from "@/components/motion/tide-edge";
import { Crossing } from "@/components/sections/match-art";
import { links, market } from "@/lib/site";

/** The whole idea in one picture, right after the first screen. */
export function Meet() {
  return (
    <section id="meet" className="on-paper relative bg-paper">
      <TideEdge color="var(--color-paper)" fromRest />
      <div className="shell section-pad grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-20">
        <div className="flex flex-col gap-6">
          <h2 className="display text-[clamp(32px,9vw,48px)] text-text lg:text-[clamp(38px,3.9vw,56px)]">
            <BlurText as="div">Someone wants out.</BlurText>
            <BlurText as="div">Someone wants in.</BlurText>
          </h2>
          <p className="max-w-[46ch] text-[clamp(17px,1.3vw,19px)] leading-[1.55] text-muted">
            The fund is closed, so both would have to wait for Monday. Ebb lets them swap right away, at the fund’s full price.
          </p>
          <p className="max-w-[48ch] border-t border-line pt-6 text-[15px] leading-[1.55] text-muted">
            <span className="font-medium text-text">
              {market.overlapped} of {market.sellers} sellers who had to wait had a buyer waiting at the same moment.
            </span>{" "}
            From our replay of {market.days} days of real orders for BENJI, a fund on Stellar.{" "}
            <a href={`${links.proof}#market`} className="-my-3 inline-block py-3 text-brand underline underline-offset-4">
              See the evidence
            </a>
          </p>
        </div>
        <div className="rounded-card border border-line bg-white p-5 sm:p-8">
          <Crossing />
        </div>
        <div className="border-t border-line pt-8 lg:col-span-2 lg:pt-10">
          <h3 className="text-[clamp(22px,2vw,28px)] tracking-[-0.03em] text-text">What you can sell: fund tokens</h3>
          <p className="max-w-[72ch] pt-2 text-[16px] leading-[1.55] text-muted">
            One token is one share of a fund, and the fund owns the real thing. The app has testnet versions of these six, made by us. Their issuers are not involved, and a fund like BENJI would have to approve Ebb before the real one could trade here.
          </p>
          <ul className="grid gap-x-8 gap-y-6 pt-7 sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(demoLines).map(([code, { name, owns }]) => (
              <li key={code} className="flex items-center gap-3.5">
                <FundToken code={code} size={48} />
                <span>
                  <span className="block text-[17px] font-medium text-text">{code}</span>
                  <span className="block text-[14px] leading-[1.45] text-muted">{name}, {owns}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
