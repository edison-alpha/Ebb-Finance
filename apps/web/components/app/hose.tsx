"use client";

import type { NetworkId } from "@ebb/sdk";
import { CheckIcon } from "@moebicon/pro/icons/check";
import { CloseIcon } from "@moebicon/pro/icons/close";
import { animate, motion, type MotionValue, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import { type PointerEvent, useEffect } from "react";
import { ease } from "@/components/app/moves";
import { type Chain, ChainIcon } from "@/components/icons/brand";

const W = 300;
const H = 128;
/** Where the hose is fastened on both sides, and how far its bend hangs when nobody touches it. */
const LEFT = 52;
const RIGHT = W - LEFT;
const Y = 40;
const REST = { x: W / 2, y: Y + 74 };
/** Seconds one coin needs from end to end, and how many are inside at once. */
const PACE = 2.6;
const COINS = [0, 1 / 3, 2 / 3];

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
/** A point on the bend, `t` of the way along. */
const along = (t: number, a: number, bend: number, b: number) => (1 - t) ** 2 * a + 2 * (1 - t) * t * bend + t ** 2 * b;

/** USDC inside the hose, which swells where it passes. */
function Coin({ flow, phase, bx, by }: { flow: MotionValue<number>; phase: number; bx: MotionValue<number>; by: MotionValue<number> }) {
  const t = useTransform(flow, (f) => (f + phase) % 1);
  const x = useTransform(() => along(t.get(), LEFT, bx.get(), RIGHT));
  const y = useTransform(() => along(t.get(), Y, by.get(), Y));
  return (
    <motion.g style={{ x, y }}>
      <circle r={14} fill="#4a4a4a" />
      <circle r={11.5} fill="var(--color-brand)" />
      <image href="/icons/usdc.svg" x={-9} y={-9} width={18} height={18} />
    </motion.g>
  );
}

function Stop({ chain, side, pop }: { chain: Chain; side: "left" | "right"; pop?: boolean }) {
  return (
    <motion.span
      className={`absolute top-2 grid size-16 place-items-center rounded-full border border-line bg-paper ${side === "left" ? "left-0" : "right-0"}`}
      animate={pop ? { scale: [1, 1.16, 0.96, 1] } : { scale: 1 }}
      transition={pop ? { duration: 0.6, delay: 0.7, ease } : undefined}
    >
      <ChainIcon name={chain} size={34} />
    </motion.span>
  );
}

/** A payment as water in a hose between two networks. It bends towards the pointer and swings back.
 *  Coins run through it for as long as the payment travels, and it turns green from end to end on arrival. */
export function Hose({ to, state }: { to: NetworkId; state: "travels" | "arrived" | "failed" }) {
  const still = useReducedMotion() ?? false;
  const flow = useMotionValue(0);
  const swing = { stiffness: 170, damping: 9, mass: 0.7 };
  const bx = useSpring(REST.x, swing);
  const by = useSpring(REST.y, swing);
  const d = useTransform(() => `M${LEFT} ${Y}Q${bx.get()} ${by.get()} ${RIGHT} ${Y}`);

  useEffect(() => {
    if (still || state !== "travels") return;
    const run = animate(flow, 1, { duration: PACE, ease: "linear", repeat: Infinity });
    return () => run.stop();
  }, [flow, state, still]);
  useEffect(() => {
    if (still || state === "travels") return;
    // The last of it comes through with a jolt.
    const id = setTimeout(() => {
      by.jump(REST.y - 46);
      by.set(REST.y);
    }, 620);
    return () => clearTimeout(id);
  }, [by, state, still]);

  const pull = (e: PointerEvent<HTMLDivElement>) => {
    if (still) return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * W;
    const y = ((e.clientY - box.top) / box.height) * H;
    bx.set(clamp(REST.x + (x - REST.x) * 0.7, LEFT + 20, RIGHT - 20));
    // The bend passes halfway to this point, so it needs twice the distance to reach the pointer.
    by.set(clamp(Y + (y - Y) * 2, Y - 50, Y + 130));
  };
  const letGo = () => {
    bx.set(REST.x);
    by.set(REST.y);
  };

  const tube = { fill: "none", d } as const;
  const drawn = (part: number, delay = 0) => ({ initial: { pathLength: still ? part : 0 }, animate: { pathLength: part }, transition: { duration: 0.8, delay, ease } });
  const arrived = state === "arrived";
  return (
    <div aria-hidden onPointerMove={pull} onPointerDown={pull} onPointerLeave={letGo} onPointerCancel={letGo} className="relative touch-pan-y select-none" style={{ width: W, height: H }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 size-full overflow-visible">
        <motion.path {...tube} stroke="#4a4a4a" strokeWidth={20} />
        <motion.path {...tube} stroke="var(--color-ink)" strokeWidth={15} />
        <motion.path {...tube} {...drawn(state === "failed" ? 0.5 : 1)} stroke={state === "failed" ? "#a3211b" : "var(--color-brand)"} strokeWidth={11} />
        {state === "travels" && !still && COINS.map((phase) => <Coin key={phase} flow={flow} phase={phase} bx={bx} by={by} />)}
        {arrived && <motion.path {...tube} {...drawn(1)} stroke="var(--color-mint)" strokeWidth={11} />}
        {/* Light along the top makes it round. */}
        <motion.path {...tube} stroke="#ffffff" strokeOpacity={0.28} strokeWidth={2} strokeLinecap="round" transform="translate(0 -5)" />
      </svg>
      {arrived && !still && <motion.span className="absolute right-0 top-2 size-16 rounded-full border-2 border-mint" initial={{ scale: 1, opacity: 0 }} animate={{ scale: 1.7, opacity: [0, 0.9, 0] }} transition={{ duration: 0.9, delay: 0.7, ease }} />}
      <Stop chain="stellar" side="left" />
      <Stop chain={to} side="right" pop={arrived && !still} />
      {state !== "travels" && (
        <motion.span
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 420, damping: 16, delay: still ? 0 : 0.8 }}
          className={`absolute -right-1 top-[50px] grid size-7 place-items-center rounded-full text-white ring-4 ring-card ${arrived ? "bg-[#0b7a54]" : "bg-[#a3211b]"}`}
        >
          {arrived ? <CheckIcon size={16} strokeWidth={2.8} /> : <CloseIcon size={16} strokeWidth={2.8} />}
        </motion.span>
      )}
    </div>
  );
}
