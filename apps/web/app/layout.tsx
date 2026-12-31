import type { Metadata, Viewport } from "next";
import { Geist_Mono, Geologica } from "next/font/google";
import type { ReactNode } from "react";
import { Connection } from "@/components/connection";
import { SmoothScroll } from "@/components/motion/smooth-scroll";
import { Splash } from "@/components/motion/splash";
import "./globals.css";

const geologica = Geologica({ subsets: ["latin"], variable: "--font-geologica", axes: ["CRSV", "SHRP"] });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });

const title = "Ebb Finance: sell fund shares, even when the fund is closed";
const description =
  "Cash out your fund, even on a Sunday. Ebb lets people who want out of a fund swap with people who want in, at any hour. Running on the Stellar test network.";

/** The picture for shared links is app/opengraph-image.jpg. Next adds it to every page. */
export const metadata: Metadata = {
  metadataBase: new URL("https://ebb-finance-six.vercel.app"),
  title,
  description,
  icons: { icon: "/icons/favicon.svg", apple: "/brand/ebb-icon.png" },
  openGraph: { type: "website", siteName: "Ebb Finance", locale: "en_US", title, description },
  twitter: { card: "summary_large_image", title, description },
};

export const viewport: Viewport = { themeColor: "#07061a" };

// Hides reveal targets only while scripts are able to show them again, and shows
// the splash once per visit, on the landing page only: whoever opens the app wants to
// get to work. Without storage it is skipped rather than repeated.
const motionGate = `if(!matchMedia("(prefers-reduced-motion: reduce)").matches){var d=document.documentElement;d.classList.add("motion");try{if(location.pathname=="/"&&!sessionStorage.getItem("ebb-intro")){sessionStorage.setItem("ebb-intro","1");d.classList.add("splash")}}catch(e){}setTimeout(function(){window.__ebbReady||d.classList.remove("motion","splash")},5000)}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${geologica.variable} ${geistMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: motionGate }} />
      </head>
      <body>
        <a
          href="#main"
          className="fixed left-4 top-4 z-[100] -translate-y-24 rounded-control bg-white px-5 py-3 text-brand focus:translate-y-0"
        >
          Skip to content
        </a>
        <Splash />
        <SmoothScroll>{children}</SmoothScroll>
        <Connection />
      </body>
    </html>
  );
}
