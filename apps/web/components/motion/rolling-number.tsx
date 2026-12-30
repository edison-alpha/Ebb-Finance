"use client";

import { useRef, useState } from "react";
import { gsap, MOTION_OK, useGSAP } from "@/lib/gsap";

/** Runs from the last value to the new one whenever the value changes. */
export function RollingNumber({ value, format, className }: { value: number; format: (n: number) => string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const state = useRef({ n: value });

  useGSAP(
    () => {
      const write = () => void (ref.current!.textContent = format(state.current.n));
      gsap.to(state.current, {
        n: value,
        duration: matchMedia(MOTION_OK).matches ? 0.7 : 0,
        overwrite: true,
        onUpdate: write,
        onComplete: write,
      });
    },
    { dependencies: [value] },
  );

  // React keeps the first text; GSAP owns it from then on.
  const [first] = useState(() => format(value));
  return (
    <span ref={ref} className={className}>
      {first}
    </span>
  );
}
