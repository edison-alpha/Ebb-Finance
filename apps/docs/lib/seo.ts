import type { Metadata } from "next";

const trim = (url: string | undefined) => (url ?? "").replace(/\/+$/, "");
/** Vercel gives the production host at build time. Elsewhere, set NEXT_PUBLIC_DOCS_URL. */
const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const DOCS_SITE = trim(process.env.NEXT_PUBLIC_DOCS_URL) || (vercel ? `https://${vercel}` : "http://localhost:4200");
export const UPDATED = "2027-01-01";

export const SITE_DESCRIPTION =
  "Documentation for Ebb, which lets people who leave a tokenized fund swap with people who join it, at the fund's own price. Runs on Stellar testnet with test money.";

export const docUrl = (href: string) => `${DOCS_SITE}${href}`;

export function pageMetadata(page: { title: string; summary: string; href: string }): Metadata {
  const url = docUrl(page.href);
  return {
    title: page.title,
    description: page.summary,
    alternates: { canonical: url },
    openGraph: { type: "article", url, title: `${page.title} · Ebb Docs`, description: page.summary, siteName: "Ebb Docs" },
    twitter: { card: "summary", title: `${page.title} · Ebb Docs`, description: page.summary },
  };
}
