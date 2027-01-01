import Link from "next/link";
import { ArrowLeftIcon } from "@moebicon/pro/icons/arrow-left";
import { ArrowRightIcon } from "@moebicon/pro/icons/arrow-right";
import { ChevronRightIcon } from "@moebicon/pro/icons/chevron-right";
import { HelpCircleIcon } from "@moebicon/pro/icons/help-circle";
import { ListIcon } from "@moebicon/pro/icons/list";
import { pages } from "@/lib/docs";
import { CopyPage, Outline } from "./article-tools";
import { DOCS_SITE, UPDATED, docUrl } from "@/lib/seo";

export function Article({ page }: { page: (typeof pages)[number] }) {
  const index = pages.indexOf(page);
  const previous = pages[index - 1];
  const next = pages[index + 1];
  const intro = index === 0;
  const url = docUrl(page.href);
  const schema = [
    {
      "@context": "https://schema.org",
      "@type": "TechArticle",
      headline: intro ? "What is Ebb?" : page.title,
      description: page.summary,
      url,
      mainEntityOfPage: url,
      inLanguage: "en",
      datePublished: UPDATED,
      dateModified: UPDATED,
      articleSection: page.group,
      author: { "@type": "Organization", name: "Ebb Finance" },
      publisher: { "@type": "Organization", name: "Ebb Finance" },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Ebb Docs", item: DOCS_SITE },
        { "@type": "ListItem", position: 2, name: page.group },
        { "@type": "ListItem", position: 3, name: page.title, item: url },
      ],
    },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }} />
      <main id="content">
        <article>
          <div className="article-bar">
            <div className="crumb">
              {page.group}
              <ChevronRightIcon size={14} />
              {page.title}
            </div>
            <CopyPage markdown={page.markdown} />
          </div>
          <h1>{intro ? "What is Ebb?" : page.title}</h1>
          <p className="summary">{page.summary}</p>
          {intro && <div className="illustration" aria-hidden="true" />}
          <div className="prose" dangerouslySetInnerHTML={{ __html: page.html }} />
        </article>
        <nav aria-label="Read more" className="pagination">
          {previous && (
            <Link href={previous.href}>
              <ArrowLeftIcon />
              <span>
                <small>Previous</small>
                {previous.title}
              </span>
            </Link>
          )}
          {next && (
            <Link className="next" href={next.href}>
              <span>
                <small>Next</small>
                {next.title}
              </span>
              <ArrowRightIcon />
            </Link>
          )}
        </nav>
      </main>
      <aside className="outline">
        <div className="outline-title">
          <ListIcon size={16} />
          On this page
        </div>
        <Outline anchors={page.anchors} key={page.slug} />
        {page.slug !== "help" && (
          <Link className="help" href="/help/">
            <HelpCircleIcon size={16} />
            Get help
          </Link>
        )}
      </aside>
    </>
  );
}
