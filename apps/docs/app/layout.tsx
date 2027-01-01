import type { Metadata, Viewport } from "next";
import { Geist_Mono, Geologica } from "next/font/google";
import { Header, Sidebar } from "@/components/navigation";
import { appUrl, navigation, searchIndex } from "@/lib/docs";
import { DOCS_SITE, SITE_DESCRIPTION } from "@/lib/seo";
import "./globals.css";

const geologica = Geologica({ subsets: ["latin"], variable: "--font-geologica" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });

export const metadata: Metadata = {
  metadataBase: new URL(DOCS_SITE),
  title: { default: "Ebb Docs: sell fund shares, even when the fund is closed", template: "%s · Ebb Docs" },
  description: SITE_DESCRIPTION,
  applicationName: "Ebb Docs",
  openGraph: { type: "website", siteName: "Ebb Docs", locale: "en_US" },
};

export const viewport: Viewport = { themeColor: "#0d0d0d" };

const themeScript = `try { if(localStorage.getItem("theme") === "light") document.documentElement.dataset.theme = "light" } catch {}`;

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" className={`${geologica.variable} ${geistMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <a className="skip" href="#content">
          Skip to content
        </a>
        <Header navigation={navigation} entries={searchIndex} appUrl={appUrl} />
        <div className="shell">
          <aside className="sidebar">
            <Sidebar navigation={navigation} />
          </aside>
          {children}
        </div>
      </body>
    </html>
  );
}
