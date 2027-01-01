"use client";

import { CheckIcon } from "@moebicon/pro/icons/check";
import { CopyIcon } from "@moebicon/pro/icons/copy";
import { useEffect, useState } from "react";
import { Fresh } from "@/components/app/moves";
import { Panel, Segmented } from "@/components/app/ui";
import { client } from "@/lib/app/store";
import { links } from "@/lib/site";

const samples = {
  contract: `// Before you lend: what would these shares fetch now?
let now = book.depth(&fund, &shares, &max_discount_bps);
// Lend part of the full price, never more than they would fetch. 7 decimals.
let part = now.shares * now.nav / 10_000_000 * ltv_bps / 10_000;
let limit = part.min(now.out);

// When the loan goes bad: sell all of them, or nothing.
book.exit(&market, &fund, &shares, &now.out, &until, &to);`,
  app: `import { Ebb, depth } from "@ebb/sdk";
import deployment from "@ebb/sdk/deployment.json";

// 10,000 BENJI, for buyers who ask at most 1% off
const ebb = new Ebb(deployment);
const { sellable, out } = await depth(ebb, 10_000, 100);`,
};
type Sample = keyof typeof samples;

const link = "relative text-link underline underline-offset-3 after:absolute after:-inset-y-3 after:inset-x-0";

/** The two calls a lending market needs. */
export function Integrate() {
  const [pick, setPick] = useState<Sample>("contract");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 1_500);
    return () => clearTimeout(id);
  }, [copied]);

  return (
    <Panel className="sm:!p-8">
      <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,600px)] lg:gap-12">
        <div>
          <h2 id="integrate" className="display scroll-mt-28 text-[clamp(28px,3vw,38px)]">Two calls, and a market has a way out</h2>
          <p className="max-w-[50ch] pt-3 text-[16px] leading-[1.55] text-muted">
            A lending market asks <code className="font-mono text-[14px] text-text">depth</code> before it lends, and calls <code className="font-mono text-[14px] text-text">exit</code> when a loan goes bad. Any contract on Stellar can do that without asking us. It only needs the fund’s approval to hold the shares.
          </p>
          <p className="max-w-[50ch] pt-3 text-[15px] leading-[1.55] text-muted">Our demo market is the only one that does this today.</p>
          <p className="flex flex-wrap gap-x-6 gap-y-3 pt-5 text-[15px]">
            <a href={links.lendCode} target="_blank" rel="noreferrer" className={link}>The demo market’s code</a>
            <a href={client.contractUrl(client.at.contracts.book)} target="_blank" rel="noreferrer" className={link}>Ebb’s contract</a>
            <a href={`${links.docs}#how-lenders-use-this`} target="_blank" rel="noreferrer" className={link}>How it works</a>
          </p>
        </div>
        <div className="flex min-w-0 flex-col overflow-hidden rounded-[22px] border border-line bg-ink">
          <div className="flex items-center justify-between gap-3 border-b border-line p-2">
            <div className="min-w-0 flex-1 sm:max-w-[300px]"><Segmented label="Where the call comes from" value={pick} onChange={setPick} options={[{ value: "contract", label: "Contract" }, { value: "app", label: "App" }]} /></div>
            <button type="button" aria-label={copied ? "Copied" : "Copy this code"} onClick={() => navigator.clipboard.writeText(samples[pick]).then(() => setCopied(true), () => {})} className="grid size-11 shrink-0 place-items-center rounded-[12px] text-muted transition-colors hover:bg-paper hover:text-text">
              {copied ? <CheckIcon size={17} className="text-good" /> : <CopyIcon size={17} />}
            </button>
          </div>
          <pre tabIndex={0} aria-label="Example code" data-lenis-prevent className="scroller flex-1 overflow-x-auto p-5 font-mono text-[13px] leading-[1.75]">
            <code>
              {samples[pick].split("\n").map((l, i) => <Fresh key={`${pick}${i}`} text={l || " "} className={l.startsWith("//") ? "text-muted" : ""} />)}
            </code>
          </pre>
        </div>
      </div>
    </Panel>
  );
}
