"use client";

import type { IconProps } from "@moebicon/pro";
import { type ComponentType, useRef } from "react";
import { gsap, MOTION_OK, ScrollTrigger, useGSAP } from "@/lib/gsap";

type Props = IconProps & { icon: ComponentType<IconProps>; delay?: number };

/** A moebIcon Pro icon that lands with a bounce when it scrolls into view,
 *  performs its own motion once, and again whenever the surrounding button,
 *  link or [data-icon-trigger] is hovered. */
export function MoebIcon({ icon: Icon, delay = 0, ...props }: Props) {
  const ref = useRef<HTMLSpanElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        const holder = ref.current!;
        const perform = () => {
          const svg = holder.querySelector("svg");
          const trigger = holder.closest("a, button, [data-icon-trigger]") ?? svg;
          trigger?.dispatchEvent(new PointerEvent("pointerenter"));
        };
        gsap.set(holder, { scale: 0, rotation: -25 });
        ScrollTrigger.create({
          trigger: holder.parentElement,
          start: "top 88%",
          once: true,
          onEnter: () =>
            gsap.to(holder, { scale: 1, rotation: 0, delay, duration: 1, ease: "elastic.out(1,.55)", clearProps: "transform", onComplete: perform }),
        });
      });
    },
    { scope: ref },
  );

  return (
    <span ref={ref} className="inline-flex shrink-0">
      <Icon animate {...props} />
    </span>
  );
}
