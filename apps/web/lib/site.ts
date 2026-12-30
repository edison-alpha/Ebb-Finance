// Every destination on the landing page lives here. `null` means the page does
// not exist yet: it renders as plain text instead of a dead link.
export const links = {
  app: "/home",
  testLxf: "/exit",
  meet: "#meet",
  how: "#how",
  buyers: "#buyers",
  safety: "#safety",
  protocol: "#protocol",
  clock: "#clock",
  faq: "#faq",
  buy: "/earn",
  proof: "/proof",
  discord: "https://discord.gg/stellardev",
  explorer: "https://stellar.expert/explorer/testnet",
  faucet: "https://faucet.circle.com",
  sdfReport: "https://stellar.org/blog/foundation-news/q3-2026-the-rail-put-to-work",
  benjiProspectus: "https://www.franklintempleton.com/forms-literature/download-preview/9001-P",
  brandKit: "/icons/ebb-mark.svg",
} as const;

/** What the product is today. Change it here once the contracts are deployed. */
export const stage = { short: "Simulated demo", long: "Everything runs in your browser. No real money moves." } as const;

export const navLinks = [
  { label: "How it works", href: links.how },
  { label: "Pricing", href: links.protocol },
  { label: "For buyers", href: links.buyers },
  { label: "Safety", href: links.safety },
  { label: "FAQ", href: links.faq },
];

export const footerLinks: { title: string; items: { label: string; href: string | null }[] }[] = [
  {
    title: "Use Ebb",
    items: [
      { label: "Sell fund shares", href: "/exit" },
      { label: "Buy fund shares", href: links.buy },
      { label: "Fund opening hours", href: links.clock },
    ],
  },
  {
    title: "Check it",
    items: [
      { label: "Test the rules", href: links.proof },
      { label: "Safety rules", href: links.safety },
      { label: "Contracts", href: null },
      { label: "Source code", href: null },
    ],
  },
  {
    title: "Elsewhere",
    items: [
      { label: "Testnet explorer", href: links.explorer },
      { label: "USDC faucet", href: links.faucet },
      { label: "Stellar Discord", href: links.discord },
      { label: "Ebb logo", href: links.brandKit },
    ],
  },
];

// Demo quote: a fixed NAV of 1.0000 so every figure on the page adds up.
export const NAV = 1;

/** The bids every demo starts from, on the landing page and in the app. */
export const demoBids = [
  { id: "nav", who: "Waiting investors", usdc: 6_000, base: 0, rate: 0 },
  { id: "a", who: "Trading firm A", usdc: 40_000, base: 1, rate: 300 },
  { id: "b", who: "Trading firm B", usdc: 120_000, base: 3, rate: 500 },
];

/** Four months of BENJI orders on Stellar mainnet, read by the scripts in /evidence. */
export const market = { sellers: 98, buyers: 162, overlapped: 76, small: 70, smallFilled: 38, days: 120 } as const;

export const usd = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
