"use client";

import { CloseIcon } from "@moebicon/pro/icons/close";
import { MenuTwoLineIcon } from "@moebicon/pro/icons/menu-two-line";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import { ArrowIcon, GithubIcon } from "@/components/icons/brand";
import { LiveMark } from "@/components/icons/live-mark";
import { useScroll } from "@/components/motion/smooth-scroll";
import { Button } from "@/components/ui/primitives";
import { gsap, introDelay, MOTION_OK, ScrollTrigger, useGSAP } from "@/lib/gsap";
import { links, navLinks, stage } from "@/lib/site";

export function Announcement() {
  return (
    <a
      href={links.app}
      className="flex h-11 items-center lg:h-8 justify-center gap-2.5 bg-ink px-5 text-[12px] text-[#e8e6ff]/75 transition-colors hover:text-white"
    >
      <span className="font-medium text-aqua">{stage.short}</span>
      <span className="hidden items-center gap-2 sm:flex">
        Try it in a minute, no wallet needed <ArrowIcon />
      </span>
    </a>
  );
}

/** Sits on the hero, then draws in to a compact glass bar once the page moves.
 *  A pill marks the section being read and follows the pointer along the links. */
export function SiteHeader() {
  const ref = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [stuck, setStuck] = useState(false);
  const [open, setOpen] = useState(false);
  const { lock } = useScroll();
  const nav = useRef<HTMLElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  const [active, setActive] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const target = hover ?? active;

  // Slide the pill under the chosen link, and keep it there while the bar resizes.
  useEffect(() => {
    const bar = nav.current!;
    const move = () => {
      const link = target ? bar.querySelector<HTMLElement>(`a[href="${target}"]`) : null;
      const style = pill.current!.style;
      style.opacity = link ? "1" : "0";
      if (!link) return;
      style.width = `${link.offsetWidth}px`;
      style.translate = `${link.offsetLeft}px 0`;
    };
    move();
    const watch = new ResizeObserver(move);
    watch.observe(bar);
    return () => watch.disconnect();
  }, [target, stuck]);

  // The link labels lean toward the pointer.
  const pull = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== "mouse" || !matchMedia(MOTION_OK).matches) return;
    const el = event.currentTarget;
    const box = el.getBoundingClientRect();
    gsap.to(el, { x: (event.clientX - box.left - box.width / 2) * 0.18, y: (event.clientY - box.top - box.height / 2) * 0.3, duration: 0.4 });
  };
  const release = (event: PointerEvent<HTMLElement>) => gsap.to(event.currentTarget, { x: 0, y: 0, duration: 0.7, ease: "elastic.out(1,.4)" });

  useGSAP(
    () => {
      const check = (self: ScrollTrigger) => {
        setStuck(self.scroll() > 60);
        const line = innerHeight * 0.45;
        const here = navLinks.find((link) => {
          const box = link.href.startsWith("#") && document.querySelector(link.href)?.getBoundingClientRect();
          return box && box.top <= line && box.bottom > line;
        });
        setActive(here?.href ?? null);
      };
      ScrollTrigger.create({ start: 0, end: "max", onUpdate: check, onRefresh: check });
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        gsap.from("[data-nav-item]", { opacity: 0, y: -14, filter: "blur(8px)", stagger: 0.06, delay: 0.15 + introDelay(), clearProps: "opacity,transform,filter" });
      });
    },
    { scope: ref },
  );

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        if (open) gsap.from("[data-menu-item]", { opacity: 0, y: 28, filter: "blur(12px)", stagger: 0.05, duration: 0.7 });
      });
    },
    { scope: ref, dependencies: [open], revertOnUpdate: true },
  );

  useEffect(() => {
    if (!open) return;
    lock(true);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      toggle.current?.focus();
    };
    const wide = matchMedia("(min-width: 1024px)");
    const onWide = () => setOpen(false);
    document.addEventListener("keydown", onKey);
    wide.addEventListener("change", onWide);
    return () => {
      lock(false);
      document.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", onWide);
    };
  }, [open, lock]);

  // Unlock before the link's own click handler starts the smooth scroll.
  const leave = () => {
    lock(false);
    setOpen(false);
  };

  return (
    <header ref={ref} className="sticky top-0 z-50 h-0">
      <div
        aria-hidden
        className={`progressive-blur pointer-events-none absolute inset-x-0 top-0 h-28 transition-opacity duration-500 ${stuck && !open ? "" : "opacity-0"}`}
      />
      {open && (
        <div id="mobile-menu" className="fixed inset-0 flex flex-col justify-end gap-8 bg-ultra/85 px-5 pb-10 pt-28 backdrop-blur-2xl lg:hidden">
          <nav aria-label="Mobile" className="flex flex-col">
            {navLinks.map((link) => (
              <a
                key={link.label}
                href={link.href}
                data-menu-item
                onClick={leave}
                className="display border-b border-white/15 py-4 text-[clamp(28px,5svh,38px)] text-white"
              >
                {link.label}
              </a>
            ))}
          </nav>
          <div data-menu-item className="grid gap-2.5" onClickCapture={leave}>
            <Button href={links.app} arrow>
              Open the app
            </Button>
            <div className="grid grid-cols-2 gap-2.5">
              <Button href={links.contract} variant="outline" className="!px-3">See it on Stellar</Button>
              <Button href={links.source} variant="outline" className="!px-3"><GithubIcon /> GitHub</Button>
            </div>
          </div>
        </div>
      )}
      <div className="shell relative">
        <div
          className={`relative mx-auto flex items-center justify-between transition-[max-width,height,padding,translate] duration-700 ease-ebb motion-reduce:transition-none ${
            stuck ? "h-[52px] max-w-full translate-y-3 px-2 lg:max-w-[900px]" : "h-14 max-w-full translate-y-3.5 px-0"
          }`}
        >
          <div
            aria-hidden
            className={`absolute inset-y-0 -inset-x-2 overflow-hidden rounded-[18px] border border-white/15 bg-ink/88 shadow-[0_18px_50px_-18px_#07061acc] backdrop-blur-xl transition-opacity duration-500 lg:inset-x-0 ${stuck && !open ? "" : "opacity-0"}`}
          >
          </div>
          <a href="#main" data-nav-item className="group/logo relative rounded-lg" aria-label="Ebb Finance, back to top">
            <span className={`flex items-center p-1 text-white origin-left transition-[scale] duration-700 ease-ebb ${stuck ? "scale-90" : ""}`}>
              <LiveMark size={34} />
              <span
                className={`overflow-hidden whitespace-nowrap text-[22px] tracking-[-0.05em] transition-[max-width,opacity,margin] duration-700 ease-ebb motion-reduce:transition-none ${
                  stuck ? "ml-0 max-w-0 opacity-0" : "ml-3 max-w-40 opacity-100"
                }`}
              >
                Ebb Finance
              </span>
            </span>
          </a>
          <nav ref={nav} aria-label="Main" className="relative hidden lg:flex" onPointerLeave={() => setHover(null)}>
            <span ref={pill} aria-hidden className="absolute inset-y-0 left-0 rounded-[12px] bg-white/12 opacity-0 transition-[translate,width,opacity] duration-500 ease-ebb" />
            {navLinks.map((link) => (
              <a
                key={link.label}
                href={link.href}
                data-nav-item
                aria-current={active === link.href ? "location" : undefined}
                onPointerEnter={() => setHover(link.href)}
                className={`relative whitespace-nowrap py-2 text-[15px] transition-[color,padding] duration-300 hover:text-white ${stuck ? "px-3" : "px-4"} ${target === link.href ? "text-white" : "text-white/70"}`}
              >
                <span className="inline-block" onPointerMove={pull} onPointerLeave={release}>
                  {link.label}
                </span>
              </a>
            ))}
          </nav>
          <div className="relative flex items-center gap-2" data-nav-item>
            <Button href={links.source} variant="outline" size="sm" className={`max-lg:hidden ${stuck ? "!min-h-[38px] !rounded-[13px] !px-3" : "!px-4"}`}>
              <GithubIcon /> <span className={stuck ? "sr-only" : ""}>GitHub</span>
            </Button>
            <Button href={links.contract} variant="outline" size="sm" className={`max-xl:hidden !px-4 ${stuck ? "!min-h-[38px] !rounded-[13px]" : ""}`}>
              See it on Stellar
            </Button>
            <Button href={links.app} size="sm" arrow className={`max-sm:hidden ${stuck ? "!min-h-[38px] !rounded-[13px] !px-4" : ""}`}>
              Open the app
            </Button>
            <button
              ref={toggle}
              type="button"
              aria-expanded={open}
              aria-controls="mobile-menu"
              aria-label={open ? "Close menu" : "Open menu"}
              onClick={() => setOpen((v) => !v)}
              className={`btn btn-glass grid place-items-center rounded-full bg-white/10 text-white backdrop-blur-md lg:hidden ${stuck ? "size-11" : "size-[46px]"}`}
            >
              {open ? <CloseIcon variant="glass" color="#8af0ff" size={26} animate="press" /> : <MenuTwoLineIcon variant="glass" color="#8af0ff" size={26} animate="press" />}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
