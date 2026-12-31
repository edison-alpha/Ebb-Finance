"use client";

import { animate, stagger, useReducedMotion } from "motion/react";
import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import { ease } from "@/components/app/moves";

/** The page the visit starts on is already drawn by the server, so only later ones move in. */
let started = false;

/** Next makes a new one for every page, so its parts come up one after another each time. */
export default function Template({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();

  useLayoutEffect(() => {
    if (!started || still) return;
    const top = [...box.current!.children] as HTMLElement[];
    const parts = top.length === 1 ? ([...top[0].children] as HTMLElement[]) : top;
    if (!parts.length) return;
    // Hidden before the first frame, or the page would flash.
    parts.forEach((el) => (el.style.opacity = "0"));
    const run = animate(parts, { opacity: [0, 1], y: [14, 0] }, { duration: 0.45, ease, delay: stagger(0.05) });
    return () => run.complete();
    // Once, when the page appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const id = setTimeout(() => (started = true));
    return () => clearTimeout(id);
  }, []);

  return <div ref={box} className="flex flex-1 flex-col gap-5">{children}</div>;
}
