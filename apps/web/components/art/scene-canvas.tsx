"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { gsap } from "@/lib/gsap";

export type SceneHandle = {
  resize: (width: number, height: number) => void;
  /** Seconds since the scene started, and since the previous frame. */
  frame: (time: number, delta: number) => void;
  dispose: () => void;
};
export type SceneFactory<P> = (canvas: HTMLCanvasElement, params: P) => Promise<SceneHandle>;

type Props<P> = {
  load: () => Promise<{ default: SceneFactory<P> }>;
  params: P;
  /** Still picture for reduced motion, no WebGL, and the moment before the scene is ready. */
  still: string | ReactNode;
  alt: string;
  priority?: boolean;
  className?: string;
};

/** Hosts one WebGL scene: loads it shortly before it is seen, renders only
 *  while it is on screen, and falls back to the still picture. */
export function SceneCanvas<P>({ load, params, still, alt, priority, className = "" }: Props<P>) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [live, setLive] = useState(false);
  const latest = useRef({ load, params });

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let scene: SceneHandle | undefined;
    let cancelled = false;
    let started = false;
    let visible = false;
    let time = 0;
    let shown = false;

    const tick = (_: number, deltaMs: number) => {
      if (!scene || !visible) return;
      const delta = Math.min(deltaMs / 1000, 0.05);
      time += delta;
      scene.frame(time, delta);
      if (!shown) {
        shown = true;
        setLive(true);
      }
    };
    const size = new ResizeObserver(([entry]) => scene?.resize(entry.contentRect.width, entry.contentRect.height));
    const start = async () => {
      started = true;
      try {
        const { default: create } = await latest.current.load();
        if (cancelled) return;
        const made = await create(canvas.current!, latest.current.params);
        if (cancelled) return made.dispose();
        scene = made;
        size.observe(host.current!);
        gsap.ticker.add(tick);
      } catch (error) {
        console.warn("Scene unavailable, showing the still picture.", error);
      }
    };
    const near = new IntersectionObserver(([e]) => e.isIntersecting && !started && start(), { rootMargin: "700px 0px" });
    const seen = new IntersectionObserver(([e]) => void (visible = e.isIntersecting));
    near.observe(host.current!);
    seen.observe(host.current!);

    return () => {
      cancelled = true;
      near.disconnect();
      seen.disconnect();
      size.disconnect();
      gsap.ticker.remove(tick);
      scene?.dispose();
    };
  }, []);

  return (
    <div ref={host} role="img" aria-label={alt} className={`relative ${className}`}>
      {typeof still !== "string" ? <div className={`absolute inset-0 transition-opacity delay-500 duration-0 ${live ? "opacity-0" : ""}`}>{still}</div> : (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={still}
        alt=""
        fetchPriority={priority ? "high" : undefined}
        loading={priority ? "eager" : "lazy"}
        className={`absolute inset-0 size-full object-cover transition-opacity delay-500 duration-0 ${live ? "opacity-0" : ""}`}
      />
      )}
      <canvas ref={canvas} className={`absolute inset-0 size-full transition-opacity duration-500 ${live ? "" : "opacity-0"}`} />
    </div>
  );
}
