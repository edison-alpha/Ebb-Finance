import { Article } from "@/components/article";
import { pages } from "@/lib/docs";
import { pageMetadata } from "@/lib/seo";

// The layout’s title template does not reach the page beside it, so the home page names itself in full.
export const metadata = { ...pageMetadata(pages[0]), title: "Ebb Docs: sell fund shares, even when the fund is closed" };

export default function Home() {
  return <Article page={pages[0]} />;
}
