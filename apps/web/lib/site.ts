import deployment from "@ebb/sdk/deployment.json";
import { demoLines } from "@ebb/sdk/funds";
import { quoteAt } from "@/lib/app/model";

const onExplorer = (id: string) => `${deployment.network.explorer}/contract/${id}`;

// Every destination on the landing page lives here.
export const links = {
  app: "/home",
  testSale: "/exit",
  meet: "#meet",
  how: "#how",
  buyers: "#buyers",
  safety: "#safety",
  protocol: "#protocol",
  clock: "#clock",
  record: "#proof",
  funds: "#funds",
  faq: "#faq",
  allFunds: "/funds",
  buy: "/earn",
  proof: "/proof",
  lend: "/lenders",
  lendCode: "https://github.com/edison-alpha/Ebb-Finance/blob/main/contracts/lend_demo/src/lib.rs",
  lendTests: "https://github.com/edison-alpha/Ebb-Finance/blob/main/contracts/tests/src/lend.rs",
  /** The site in apps/docs, once it has an address. */
  docs: process.env.NEXT_PUBLIC_EBB_DOCS || "https://github.com/edison-alpha/Ebb-Finance/blob/main/README.md",
  live: "/live",
  source: "https://github.com/edison-alpha/Ebb-Finance",
  robot: "https://github.com/edison-alpha/Ebb-Finance/actions/workflows/proof.yml",
  /** What the robot found, on a branch of its own. */
  robotRuns: "https://raw.githubusercontent.com/edison-alpha/Ebb-Finance/robot/runs.json",
  sdk: "https://github.com/edison-alpha/Ebb-Finance/tree/main/packages/sdk",
  evidence: "https://github.com/edison-alpha/Ebb-Finance/tree/main/evidence",
  discord: "https://discord.gg/stellardev",
  explorer: deployment.network.explorer,
  contract: onExplorer(deployment.contracts.book),
  sdfReport: "https://stellar.org/blog/foundation-news/q3-2026-the-rail-put-to-work",
  benjiProspectus: "https://www.franklintempleton.com/forms-literature/download-preview/9001-P",
  brandKit: "/brand",
} as const;

/** What the product is today. */
export const stage = { short: "Stellar test network", long: "The contracts are real, the money is not." } as const;

export const navLinks = [
  { label: "Live", href: links.live },
  { label: "How it works", href: links.how },
  { label: "Proof", href: links.record },
  { label: "For buyers", href: links.buyers },
  { label: "Safety", href: links.safety },
  { label: "FAQ", href: links.faq },
];

export const footerLinks: { title: string; items: { label: string; href: string }[] }[] = [
  {
    title: "Use Ebb",
    items: [
      { label: "All funds", href: links.allFunds },
      { label: "Sell fund shares", href: "/exit" },
      { label: "Buy fund shares", href: links.buy },
      { label: "Who is waiting now", href: links.live },
      { label: "For lenders", href: links.lend },
    ],
  },
  {
    title: "Check it",
    items: [
      { label: "Test the rules", href: links.proof },
      { label: "Safety rules", href: links.safety },
      { label: "Public record", href: links.record },
      { label: "Contracts", href: "/proof#contracts" },
      { label: "Source code", href: links.source },
      { label: "SDK for developers", href: links.sdk },
    ],
  },
  {
    title: "Elsewhere",
    items: [
      { label: "Testnet explorer", href: links.explorer },
      { label: "Stellar Discord", href: links.discord },
      { label: "Brand kit", href: links.brandKit },
    ],
  },
];

// Demo quote: a fixed NAV of 1.0000 so every figure on the page adds up.
export const NAV = 1;

const { investor, firm_a, firm_b } = demoLines.BENJI;
/** The bids our test buyers keep in line for BENJI. The landing page counts with them, the app reads the real line. */
export const demoBids = [
  { id: "nav", who: "Waiting investors", ...investor! },
  { id: "a", who: "Trading firm A", ...firm_a },
  { id: "b", who: "Trading firm B", ...firm_b },
];
/** The example on the landing page is always sold on a Friday evening: 88 hours before the fund would have paid. */
export const DEMO_WAIT = 88 / 24;
/** What the example of 10,000 BENJI brings, wherever the page shows it. */
export const EXAMPLE_OUT = quoteAt(10_000, demoBids, DEMO_WAIT, NAV).out;

/** Four months of BENJI orders on Stellar mainnet, read by the scripts in /evidence. */
export const market = { sellers: 98, buyers: 162, overlapped: 76, small: 70, smallFilled: 38, days: 120 } as const;

/** The same orders, replayed as if everyone waiting had met at the full price. One run per size, from /evidence/3-size.mjs. */
export const replay = [
  { size: "$1,000", sellers: 45, full: 30, part: 5, value: 62.6, hours: 33 },
  { size: "$10,000", sellers: 70, full: 38, part: 12, value: 47.5, hours: 33 },
  { size: "$100,000", sellers: 91, full: 41, part: 20, value: 32, hours: 25 },
  { size: "Any", sellers: 98, full: 40, part: 22, value: 1, hours: 27 },
] as const;

export const usd = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
