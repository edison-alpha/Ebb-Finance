"use client";

import { useRef } from "react";
import { markPaths } from "@/components/icons/brand";
import { gsap, MOTION_OK, useGSAP } from "@/lib/gsap";

// Where each current sits in the 30 by 30 box, and which way it turns when pushed.
const seats = [
  { x: 16, y: 7, spin: 1 },
  { x: 9, y: 20.5, spin: -1 },
  { x: 23, y: 20, spin: 1 },
];

/** The Ebb mark as three loose currents. Each one slips away from the pointer on
 *  its own, and a press sends them once around each other. The whole link or
 *  button around the mark listens. */
export function LiveMark({ size = 32, className = "" }: { size?: number | string; className?: string }) {
  const ref = useRef<SVGSVGElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        const svg = ref.current!;
        const host = svg.closest<HTMLElement>("a, button") ?? svg;
        const parts = gsap.utils.toArray<SVGPathElement>("path", svg);
        const orbits = gsap.utils.toArray<SVGGElement>("[data-orbit]", svg);

        gsap.set(parts, { transformOrigin: "50% 50%" });
        gsap.set(orbits, { svgOrigin: "15 15" });

        const move = (e: Event) => {
          const { clientX, clientY } = e as PointerEvent;
          const box = svg.getBoundingClientRect();
          const px = ((clientX - box.left) / box.width) * 30;
          const py = ((clientY - box.top) / box.height) * 30;
          seats.forEach((seat, i) => {
            const dx = seat.x - px;
            const dy = seat.y - py;
            const far = Math.hypot(dx, dy) || 1;
            const push = 4.5 * Math.exp(-((far / 11) ** 2));
            gsap.to(parts[i], { x: (dx / far) * push, y: (dy / far) * push, rotation: seat.spin * push * 7, duration: 0.45, overwrite: true });
          });
        };
        const enter = () => gsap.to(orbits, { keyframes: { y: [0, -2.4, 0] }, duration: 0.6, ease: "power1.inOut", stagger: 0.08 });
        const leave = () => gsap.to(parts, { x: 0, y: 0, rotation: 0, duration: 1.2, ease: "elastic.out(1, 0.4)", stagger: 0.04, overwrite: true });
        const press = () => gsap.fromTo(orbits, { rotation: 0 }, { rotation: 360, duration: 1.1, ease: "power3.inOut", stagger: 0.07, overwrite: true, y: 0 });

        const events = [["pointermove", move], ["pointerenter", enter], ["pointerleave", leave], ["pointerdown", press]] as const;
        events.forEach(([name, fn]) => host.addEventListener(name, fn));
        return () => events.forEach(([name, fn]) => host.removeEventListener(name, fn));
      });
    },
    { scope: ref },
  );

  return (
    <svg ref={ref} viewBox="0 0 30 30" fill="currentColor" aria-hidden className={`shrink-0 overflow-visible ${className}`} style={{ width: size, height: size }}>
      {markPaths.map((d) => (
        <g key={d} data-part>
          <g data-orbit>
            <path d={d} />
          </g>
        </g>
      ))}
    </svg>
  );
}
