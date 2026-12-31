import { OffHoursClock } from "@/components/sections/clock";
import { Closing } from "@/components/sections/closing";
import { Faq } from "@/components/sections/faq";
import { Funds } from "@/components/sections/funds";
import { Hero } from "@/components/sections/hero";
import { HowItWorks } from "@/components/sections/how-it-works";
import { ForBuyers } from "@/components/sections/lps";
import { Meet } from "@/components/sections/meet";
import { Opportunity } from "@/components/sections/opportunity";
import { Problem } from "@/components/sections/problem";
import { Proof } from "@/components/sections/proof";
import { Protocol } from "@/components/sections/protocol";
import { SiteFooter } from "@/components/sections/site-footer";
import { Announcement, SiteHeader } from "@/components/sections/site-header";
import { WhyEbb } from "@/components/sections/why";

export default function Page() {
  return (
    <>
      <Announcement />
      <SiteHeader />
      <main id="main">
        <Hero />
        <Meet />
        <HowItWorks />
        <Problem />
        <OffHoursClock />
        <Protocol />
        <ForBuyers />
        <WhyEbb />
        <Opportunity />
        <Proof />
        <Funds />
        <Faq />
        <Closing />
      </main>
      <SiteFooter />
    </>
  );
}
