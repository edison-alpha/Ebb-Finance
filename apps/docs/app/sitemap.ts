import type { MetadataRoute } from "next";
import { pages } from "@/lib/docs";
import { UPDATED, docUrl } from "@/lib/seo";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  return pages.map((page, i) => ({
    url: docUrl(page.href),
    lastModified: UPDATED,
    changeFrequency: "weekly",
    priority: i === 0 ? 1 : ["why-ebb", "quickstart", "sell", "full-price", "lenders"].includes(page.slug) ? 0.9 : 0.7,
  }));
}
