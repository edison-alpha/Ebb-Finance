"use client";

import Lenis from "lenis";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef } from "react";
import { gsap, ScrollTrigger } from "@/lib/gsap";

type ScrollTo = (target: number | string | HTMLElement, options?: { offset?: number; duration?: number }) => void;
type ScrollApi = { scrollTo: ScrollTo; velocity: () => number; lock: (locked: boolean) => void };

const Ctx = createContext<ScrollApi | null>(null);

export function useScroll() {
  const api = useContext(Ctx);
  if (!api) throw new Error("useScroll must be used inside <SmoothScroll>");
  return api;
}

/** Lenis drives the scroll position and GSAP's ticker drives Lenis, so scroll
 *  and every ScrollTrigger advance in the same frame. */
export function SmoothScroll({ children }: { children: ReactNode }) {
  const lenis = useRef<Lenis | null>(null);

  const scrollTo = useCallback<ScrollTo>((target, options) => {
    if (lenis.current) {
      lenis.current.scrollTo(target, { duration: 1.4, easing: (t) => 1 - Math.pow(1 - t, 4), ...options });
      return;
    }
    if (typeof target === "number") window.scrollTo(0, target);
    else (typeof target === "string" ? document.querySelector(target) : target)?.scrollIntoView();
  }, []);

  const velocity = useCallback(() => lenis.current?.velocity ?? 0, []);
  const lock = useCallback((locked: boolean) => {
    if (locked) lenis.current?.stop();
    else lenis.current?.start();
    document.documentElement.style.overflow = locked ? "clip" : "";
  }, []);

  useEffect(() => {
    (window as Window & { __ebbReady?: boolean }).__ebbReady = true;
    const onLoad = () => ScrollTrigger.refresh();
    document.fonts.ready.then(onLoad);

    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const instance = new Lenis({ lerp: 0.1, wheelMultiplier: 1, anchors: false });
      lenis.current = instance;
      instance.on("scroll", ScrollTrigger.update);
      const raf = (time: number) => instance.raf(time * 1000);
      gsap.ticker.add(raf);
      // Under the splash a slow frame, such as the 3D scenes loading, pauses the
      // animation instead of skipping it. The splash turns this off when it is done.
      if (document.documentElement.classList.contains("splash")) gsap.ticker.lagSmoothing(500, 33);
      else gsap.ticker.lagSmoothing(0);
      return () => {
        gsap.ticker.remove(raf);
        instance.destroy();
        lenis.current = null;
      };
    });

    // In-page links glide to their section and keep the URL and focus correct.
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const anchor = (event.target as Element).closest?.<HTMLAnchorElement>('a[href^="#"]');
      const target = anchor && document.querySelector<HTMLElement>(anchor.hash);
      if (!anchor || !target) return;
      event.preventDefault();
      history.pushState(null, "", anchor.hash);
      scrollTo(target, { offset: Number(target.dataset.offset ?? 0) });
      target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
    };
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("click", onClick);
      mm.revert();
    };
  }, [scrollTo]);

  return <Ctx.Provider value={{ scrollTo, velocity, lock }}>{children}</Ctx.Provider>;
}
