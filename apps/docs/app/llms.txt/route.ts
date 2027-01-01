import { pages } from "@/lib/docs";
import { SITE_DESCRIPTION, docUrl } from "@/lib/seo";

export const dynamic = "force-static";

export function GET() {
  const list = pages.map((p) => `- [${p.title}](${docUrl(p.href)}): ${p.summary}`).join("\n");
  return new Response(`# Ebb Docs\n\n> ${SITE_DESCRIPTION}\n\n${list}\n`);
}
