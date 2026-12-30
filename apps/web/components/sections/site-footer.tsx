"use client";

import { useRef } from "react";
import { Logo } from "@/components/ui/primitives";
import { gsap, MOTION_OK, SplitText, useGSAP } from "@/lib/gsap";
import { footerLinks, stage } from "@/lib/site";

export function SiteFooter() {
  const ref = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        const split = SplitText.create("[data-wordmark]", { type: "chars", aria: "none" });
        gsap.from(split.chars, {
          yPercent: 70,
          opacity: 0,
          filter: "blur(18px)",
          stagger: 0.08,
          ease: "power1.out",
          scrollTrigger: { trigger: "[data-wordmark]", start: "top bottom", endTrigger: ref.current, end: "bottom bottom", scrub: 0.5 },
        });

        // A swell runs through the letters: each one thickens, sharpens and lifts in
        // turn. Under the pointer they stand up heavy and lit.
        const chars = split.chars as HTMLElement[];
        const word = ref.current!.querySelector<HTMLElement>("[data-wordmark]")!;
        const pointer = { x: -1e4 };
        const near = chars.map(() => 0);
        let seen = false;
        const watch = new IntersectionObserver(([entry]) => void (seen = entry.isIntersecting));
        watch.observe(word);
        const move = (event: PointerEvent) => void (pointer.x = event.clientX);
        const leave = () => void (pointer.x = -1e4);
        word.addEventListener("pointermove", move);
        word.addEventListener("pointerleave", leave);
        const flow = (time: number) => {
          if (!seen) return;
          const centres = chars.map((c) => {
            const box = c.getBoundingClientRect();
            return box.left + box.width / 2;
          });
          chars.forEach((char, i) => {
            const wave = Math.sin(time * 1.7 - i * 0.65);
            const reach = Math.max(0, 1 - Math.abs(pointer.x - centres[i]) / 190);
            near[i] += (reach - near[i]) * 0.14;
            const n = near[i];
            const weight = 360 + wave * 260 + n * (900 - 360 - wave * 260);
            char.style.fontVariationSettings = `"wght" ${weight.toFixed(0)}, "SHRP" ${(50 + wave * 50).toFixed(0)}, "CRSV" ${n > 0.45 ? 1 : 0}`;
            char.style.translate = `0 ${(-wave * 0.035 - n * 0.09).toFixed(3)}em`;
            char.style.color = `color-mix(in srgb, var(--color-aqua) ${(n * 100).toFixed(0)}%, rgb(255 255 255 / ${(0.07 + Math.max(0, wave) * 0.09).toFixed(3)}))`;
          });
        };
        gsap.ticker.add(flow);

        return () => {
          gsap.ticker.remove(flow);
          watch.disconnect();
          word.removeEventListener("pointermove", move);
          word.removeEventListener("pointerleave", leave);
          split.revert();
        };
      });
    },
    { scope: ref },
  );

  return (
    <footer ref={ref} className="relative overflow-hidden bg-ink text-white">
      <div className="shell flex flex-col gap-16 pt-20">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]">
          <div className="flex flex-col items-start gap-6">
            <Logo />
            <p className="max-w-[34ch] text-[15px] leading-[1.55] text-white/70">Every exit is someone’s entry. Ebb matches people leaving a fund with people who want in.</p>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-10 sm:grid-cols-3">
            {footerLinks.map((column) => (
              <div key={column.title}>
                <h2 className="pb-3 text-[14px] text-white/60">{column.title}</h2>
                <ul>
                  {column.items.map((item) => (
                    <li key={item.label}>
                      {item.href ? (
                        <a
                          href={item.href}
                          {...(item.href.startsWith("http") && { target: "_blank", rel: "noreferrer" })}
                          className="inline-flex min-h-11 items-center text-[15px] text-white/90 transition-colors hover:text-aqua"
                        >
                          {item.label}
                        </a>
                      ) : (
                        <span className="inline-flex min-h-11 items-center text-[15px] text-white/60">{item.label}, soon</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className="flex flex-col gap-6 border-t border-white/12 pt-8 text-[13px] leading-[1.6] text-white/60 lg:flex-row lg:justify-between lg:gap-16">
          <p className="max-w-[86ch]">
            Ebb runs on Stellar’s test network. {stage.long} The fund tokens are our own test versions, and so are their prices. Their issuers are not involved. Third-party names and
            marks belong to their owners.
          </p>
          <p className="shrink-0">© 2027 Ebb Finance</p>
        </div>
        <p
          data-wordmark
          aria-hidden
          className="-mb-[0.2em] select-none whitespace-nowrap text-center text-[min(15.6vw,224px)] font-light leading-[1.1] tracking-[-0.06em] text-white/7"
        >
          Ebb Finance
        </p>
      </div>
    </footer>
  );
}
