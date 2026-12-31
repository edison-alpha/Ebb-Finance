import type { Metadata } from "next";
import { BrandPage } from "@/components/sections/brand";
import { SiteFooter } from "@/components/sections/site-footer";

const title = "Ebb brand kit: logo, colours and how to use them";
const description = "Every version of the Ebb logo to download, where it comes from, and the few rules for using it.";

export const metadata: Metadata = { title, description, openGraph: { type: "website", siteName: "Ebb Finance", locale: "en_US", title, description }, twitter: { card: "summary_large_image", title, description } };

export default function Page() {
  return (
    <>
      <BrandPage />
      <SiteFooter />
    </>
  );
}
