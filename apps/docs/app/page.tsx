import { Article } from "@/components/article";
import { pages } from "@/lib/docs";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(pages[0]);

export default function Home() {
  return <Article page={pages[0]} />;
}
