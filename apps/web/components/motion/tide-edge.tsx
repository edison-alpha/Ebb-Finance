"use client";

import { type CSSProperties, useRef } from "react";
import { gsap, MOTION_OK, useGSAP } from "@/lib/gsap";

/** A seamless swell: it repeats every `period`, so sliding it by that much loops. */
function swell(period: number, mean: number, height: number) {
  const half = period / 2;
  let curve = "";
  let y = mean + height;
  for (let x = 0; x < 1440 + period; x += half) {
    const next = y > mean ? mean - height : mean + height;
    curve += `C${x + half * 0.36} ${y} ${x + half * 0.64} ${next} ${x + half} ${next}`;
    y = next;
  }
  const end = Math.ceil((1440 + period) / half) * half;
  return { fill: `M0 90V${mean + height}${curve}L${end} 90Z`, crest: `M0 ${mean + height}${curve}` };
}

// Back to front: each nearer swell is lower, and runs at its own pace and direction.
const layers = [
  { ...swell(480, 34, 26), period: 480, seconds: 7, reverse: false, opacity: 0.3 },
  { ...swell(720, 46, 22), period: 720, seconds: 13, reverse: true, opacity: 0.55 },
  { ...swell(720, 62, 18), period: 720, seconds: 9, reverse: false, opacity: 1 },
];

/** The same tide as a small edge. It runs while something is under way, or always and slower when `calm`. */
export function TideRim({ running, calm, color = "var(--color-card)", className = "" }: { running?: boolean; calm?: boolean; color?: string; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 720 90" preserveAspectRatio="none" className={`pointer-events-none absolute inset-x-0 -bottom-px w-full ${className}`}>
      {layers.map((layer, i) => (
        <g
          key={i}
          className="tide motion-reduce:![animation-play-state:paused]"
          style={
            {
              "--period": `-${layer.period}px`,
              animationDuration: `${calm ? layer.seconds : layer.seconds / 2}s`,
              animationDirection: layer.reverse ? "reverse" : "normal",
              animationPlayState: running || calm ? "running" : "paused",
            } as CSSProperties
          }
        >
          <path d={layer.fill} fill={color} fillOpacity={layer.opacity} />
          {/* Light on the water, or grey on grey would hide that it moves. */}
          {calm && <path d={layer.crest} fill="none" stroke="var(--color-link)" strokeOpacity={[0.18, 0.32, 0.75][i]} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />}
        </g>
      ))}
    </svg>
  );
}

/** The next section arrives as a rolling tide that flattens as it climbs the
 *  screen. Sits on top of the section above. `fromRest` keeps it flat until
 *  the scroll starts, for the edge the first screen ends on. */
export function TideEdge({ color, fromRest = false }: { color: string; fromRest?: boolean }) {
  const ref = useRef<SVGSVGElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        const scrollTrigger = { trigger: ref.current!.parentElement!, start: "clamp(top bottom)", end: "top 12%", scrub: 0.8 };
        gsap.fromTo(ref.current, { scaleY: fromRest ? 0 : 1 }, { keyframes: { scaleY: fromRest ? [0, 1, 0.75, 0] : [1, 0], ease: "none" }, scrollTrigger });
      });
    },
    { scope: ref },
  );

  return (
    <svg
      ref={ref}
      aria-hidden
      viewBox="0 0 1440 90"
      preserveAspectRatio="none"
      className={`pointer-events-none absolute inset-x-0 bottom-[calc(100%-2px)] z-10 w-full origin-bottom scale-y-0 overflow-hidden ${fromRest ? "h-[clamp(20px,2.6vw,40px)]" : "h-[clamp(40px,7vw,104px)]"}`}
    >
      {layers.map((layer, i) => (
        <g
          key={i}
          className="tide"
          style={
            {
              "--period": `-${layer.period}px`,
              animationDuration: `${layer.seconds}s`,
              animationDirection: layer.reverse ? "reverse" : "normal",
            } as CSSProperties
          }
        >
          <path d={layer.fill} fill={color} fillOpacity={layer.opacity} />
          {/* A lit crest on the nearest swell. */}
          {i === 2 && (
            <path d={layer.crest} fill="none" stroke="var(--color-aqua)" strokeOpacity="0.45" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          )}
        </g>
      ))}
    </svg>
  );
}
