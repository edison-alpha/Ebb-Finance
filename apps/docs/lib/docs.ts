import { readFileSync } from "node:fs";
import { Marked } from "marked";

export const appUrl = (
  process.env.EBB_APP_URL ||
  (process.env.NODE_ENV === "development" ? "http://localhost:4000" : "https://ebb-finance-six.vercel.app")
).replace(/\/$/, "");

const sections = [
  ["Getting started", ["introduction", "why-ebb", "quickstart", "wallet"]],
  ["Using Ebb", ["funds", "sell", "full-price", "buy", "payouts", "lenders", "activity"]],
  ["Concepts", ["matching", "discounts", "orders", "prices", "cash-in"]],
  ["Security", ["security", "verification", "errors"]],
  ["Developers", ["architecture", "contracts", "setup", "sdk", "api", "screens"]],
  ["Reference", ["glossary", "faq", "limitations", "roadmap"]],
  ["Brand", ["brand"]],
  ["Support", ["help"]],
] as const;

const navigationLabels: Partial<Record<string, string>> = {
  "why-ebb": "Why Ebb",
  wallet: "Wallet",
  funds: "Funds",
  sell: "Sell now",
  "full-price": "Full price",
  buy: "Buy",
  payouts: "Other networks",
  lenders: "For lenders",
  activity: "Activity",
  matching: "Matching",
  discounts: "Discounts and fee",
  orders: "Orders",
  prices: "Fund prices",
  "cash-in": "The fund pays",
  security: "Security",
  verification: "Proof",
  errors: "Error codes",
  architecture: "Architecture",
  contracts: "Contracts",
  setup: "Local setup",
  sdk: "SDK",
  api: "Server API",
  screens: "Screens and calls",
  glossary: "Glossary",
  faq: "FAQ",
  limitations: "Limits",
  roadmap: "Roadmap",
  brand: "Brand kit",
};

function readDoc(slug: string, group: string) {
  const markdown = readFileSync(`content/${slug}.md`, "utf8")
    .replaceAll("\r\n", "\n")
    .replaceAll("{{app}}", appUrl)
    .trim();
  const [heading, summary, ...body] = markdown.split(/\n\n+/);
  const title = heading.replace(/^# /, "");
  const href = slug === "introduction" ? "/" : `/${slug}/`;
  const anchors: { id: string; label: string }[] = [];
  const parser = new Marked({
    renderer: {
      heading({ text, depth }) {
        const id = text
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/-$/, "");
        if (depth === 2) anchors.push({ id, label: text });
        return `<h${depth} id="${id}"><a href="#${id}">${text}</a></h${depth}>`;
      },
    },
  });

  // Markdown comes exclusively from the trusted files in this repository.
  const html = parser.parse(body.join("\n\n"), { async: false });
  const search = markdown.split(/^## /m).map((part, index) => {
    const anchor = anchors[index - 1];
    return {
      href: href + (anchor ? "#" + anchor.id : ""),
      title: anchor?.label ?? title,
      context: anchor ? title : group,
      text: part
        .slice(part.indexOf("\n"))
        .replace(/\]\(.*?\)|[*#`\[\]]/g, "")
        .replace(/\s+/g, " ")
        .trim(),
    };
  });
  return { slug, title, summary, href, group, markdown, html, anchors, search };
}

export const pages = sections.flatMap(([group, slugs]) => slugs.map((slug) => readDoc(slug, group)));
export const navigation = sections.map(([group]) => ({
  group,
  links: pages
    .filter((page) => page.group === group)
    .map(({ slug, title, href }) => ({ slug, href, label: navigationLabels[slug] ?? title })),
}));
export const searchIndex = pages.flatMap((page) => page.search);
export type SearchEntry = (typeof searchIndex)[number];
export type Navigation = typeof navigation;
