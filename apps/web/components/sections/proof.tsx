import { type Attempt, refusals } from "@ebb/sdk";
import story from "@ebb/sdk/story.json";
import { TideEdge } from "@/components/motion/tide-edge";
import { Button, SectionHeader } from "@/components/ui/primitives";
import { links, market } from "@/lib/site";

const tried: Record<Attempt, string> = {
  oldPrice: "Sell at a price from ten days ago",
  notApproved: "Sell without the fund’s approval",
  expiredQuote: "Use a quote that has run out",
  belowMinimum: "Pay the seller less than agreed",
  tooMuch: "Sell more than the buyers want",
  keepsMoney: "Leave some shares inside Ebb",
};
/** A step of the recorded run, by how its title begins. How many there are depends on who was in line that day. */
const step = (title: string) => {
  const found = story.steps.find((s) => s.title.startsWith(title));
  if (!found) throw new Error(`story.json has no step "${title}"`);
  return found.tx;
};
const done = [
  { name: "Sell 10,000 BENJI", note: "To buyers in line, at once", tx: step("They sell 10,000") },
  { name: "Offer 9,000 more", note: "At the full price only", tx: step("They offer 9,000") },
  { name: "Order 2,000 USDC of BENJI", note: "The other way round", tx: step("They place an order") },
  { name: "Someone sells, and that fills the order", note: "At full price", tx: step("Someone else sells") },
  { name: "Nobody came, so the fund pays", note: "At the time the seller chose", tx: step("Nobody else came") },
  { name: "A loan goes bad, and is repaid in full", note: "On our demo lending market", tx: story.loan.tx },
];

function List({ title, rows }: { title: string; rows: { name: string; note: string; tx: string }[] }) {
  return (
    <article className="rounded-card border border-line bg-white p-6 sm:p-8">
      <h3 className="pb-4 text-[22px] tracking-[-0.03em]">{title}</h3>
      <ul>
        {rows.map((row) => (
          <li key={row.tx} className="border-t border-line">
            <a href={`${links.explorer}/tx/${row.tx}`} target="_blank" rel="noreferrer" className="group flex min-h-[60px] items-center justify-between gap-4 py-2.5">
              <span className="text-[15px] leading-snug">
                {row.name}
                <span className="block text-[13px] text-muted">{row.note}</span>
              </span>
              <span className="shrink-0 font-mono text-[13px] text-brand underline decoration-brand/30 underline-offset-4 group-hover:decoration-brand">{row.tx.slice(0, 8)}</span>
            </a>
          </li>
        ))}
      </ul>
    </article>
  );
}

const facts = [
  { figure: `${market.overlapped} of ${market.sellers}`, text: `sellers who had to wait had a buyer waiting at the same moment, in ${market.days} days of real BENJI orders on Stellar.`, link: "How we counted", href: links.evidence },
  { figure: "Every 3 hours", text: "a robot on GitHub opens a new account, sells, buys, sends USDC to Base and tries all six bad sales again.", link: "See its runs", href: links.robot },
  { figure: "No audit yet", text: "Ebb runs with test money only, and the first buyers are our own test accounts. We list everything we made up.", link: "See what is real", href: `${links.proof}#contracts` },
];

/** What the page claims, as transactions anyone can open. */
export function Proof() {
  return (
    <section id="proof" className="on-paper relative bg-paper">
      <TideEdge color="var(--color-paper)" />
      <div className="shell section-pad flex flex-col gap-12">
        <SectionHeader title="See it on the public record." body="Each line is a transaction on Stellar’s test network. Open any of them, also the ones the contract refused." />
        <div className="grid gap-5 lg:grid-cols-2">
          <List title="These went through" rows={done} />
          <List title="These were refused" rows={story.refused.map((r) => ({ name: tried[r.kind as Attempt], note: `Error ${r.code}, ${refusals[r.code as keyof typeof refusals][0]}`, tx: r.tx }))} />
        </div>
        <dl className="grid gap-x-10 gap-y-8 border-t border-line pt-10 md:grid-cols-3">
          {facts.map((fact) => (
            <div key={fact.figure} className="flex flex-col gap-2.5">
              <dt className="tabular text-[clamp(30px,2.6vw,40px)] font-light leading-none tracking-[-0.04em]">{fact.figure}</dt>
              <dd className="max-w-[40ch] text-[15px] leading-[1.5] text-muted">{fact.text}</dd>
              <dd>
                <a href={fact.href} {...(fact.href.startsWith("http") && { target: "_blank", rel: "noreferrer" })} className="inline-flex min-h-11 items-center text-[15px] font-medium text-brand underline decoration-brand/30 underline-offset-4 hover:decoration-brand">{fact.link}</a>
              </dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-3">
          <Button href={links.proof} variant="dark" arrow>
            Try to break a sale
          </Button>
          <Button href={links.source} variant="dark">
            Read the code
          </Button>
        </div>
      </div>
    </section>
  );
}
