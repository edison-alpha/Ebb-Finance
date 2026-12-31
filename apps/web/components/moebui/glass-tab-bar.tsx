"use client";

import { animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useSpring, useTransform, useVelocity } from "motion/react";
import {
  type ComponentProps,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { WalletIcon } from "@moebicon/pro/icons/wallet";
import Link from "next/link";
import { canBend, type GlassMap, glassMap } from "@/lib/glass";

type IconComponent = typeof WalletIcon;

export type GlassTab = {
  value: string;
  label: string;
  icon: IconComponent;
  /** Makes the tab a link to this address. */
  href?: string;
};

export interface GlassTabBarProps extends Omit<ComponentProps<"nav">, "onChange" | "children"> {
  /** Two to five tabs, left to right. */
  items: GlassTab[];
  /** The current tab, when you keep it yourself. A value no tab has marks none of them. */
  value?: string;
  /** The tab it starts on. Default: the first. */
  defaultValue?: string;
  /** Called with the tab that was picked, by press or by drag. */
  onValueChange?: (value: string) => void;
  /** Show the names under the icons. Without them they are read out only. */
  labels?: boolean;
  /** How much the lens enlarges what it passes over, 0 to 100. */
  magnify?: number;
  /** How hard the edge of the glass bends the page, 0 to 100. */
  bend?: number;
  /** How far the lens swells while it travels, 0 to 100. */
  swell?: number;
  /** How frosted the bar is, 0 to 100. */
  frost?: number;
}

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Space between the bar's edge and the tabs, px. */
const PAD = 4;
/** How far a pointer moves before a press becomes a drag, px. */
const SLOP = 5;

type Size = { w: number; h: number };
const joined = (...values: string[]) => values.filter(Boolean).join(" ");

/**
 * MoebUI's Glass Tab Bar.
 *
 * A bar of glass that floats over the page. The lens marks the current tab,
 * swells into a magnifier on its way to another one, and can be dragged there.
 */
export function GlassTabBar({
  items,
  value,
  defaultValue,
  onValueChange,
  labels = true,
  magnify = 50,
  bend = 60,
  swell = 50,
  frost = 25,
  className,
  "aria-label": ariaLabel = "Main",
  ...props
}: GlassTabBarProps) {
  const still = useReducedMotion() ?? false;
  const id = `glass-${useId().replace(/[^\w-]/g, "")}`;
  const [own, setOwn] = useState(defaultValue ?? items[0]?.value);
  const current = value ?? own;
  const found = items.findIndex((item) => item.value === current);
  const none = found < 0;
  const index = Math.max(0, found);

  const bar = useRef<HTMLElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [maps, setMaps] = useState<{ bar: GlassMap | null; lens: GlassMap | null } | null>(null);
  const lensMap = useRef<SVGFEDisplacementMapElement>(null);
  const [held, setHeld] = useState(false);
  const [under, setUnder] = useState(index);
  const grip = useRef<{ id: number; from: number; at: number; moved: boolean } | null>(null);
  const placed = useRef(false);

  const tab = size ? (size.w - PAD * 2) / items.length : 0;
  const lens = size ? { w: Math.round(tab), h: Math.round(size.h - PAD * 2) } : null;

  const x = useMotionValue(0);
  const speed = useVelocity(x);
  const moving = useTransform(speed, (v) => (still ? 0 : clamp(Math.abs(v) / 500, 0, 1)));
  /** 0 is a quiet pill behind the current tab, 1 a full magnifier. */
  const lift = useSpring(0, { stiffness: 420, damping: 38, mass: 0.7 });
  useMotionValueEvent(moving, "change", (v) => lift.set(held ? 1 : v));
  useEffect(() => lift.set(held && !still ? 1 : 0), [held, still, lift]);

  const grow = 0.1 + (clamp(swell, 0, 100) / 100) * 0.3;
  const stretch = useTransform(moving, (v) => v * 0.1);
  const scaleX = useTransform([lift, stretch], ([l, s]: number[]) => 1 + grow * l + s);
  const scaleY = useTransform([lift, stretch], ([l, s]: number[]) => 1 + grow * l - s);
  const tint = useTransform(lift, [0, 1], [1, 0.15]);
  const edge = useTransform(lift, [0, 1], [0.35, 1]);
  useMotionValueEvent(lift, "change", (v) => {
    lensMap.current?.setAttribute("scale", String((maps?.lens?.scale ?? 0) * clamp(v, 0, 1)));
  });

  useMotionValueEvent(x, "change", (v) => {
    if (tab) setUnder(clamp(Math.round(v / tab), 0, items.length - 1));
  });

  useIsoLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    const read = () => {
      const w = Math.round(el.offsetWidth);
      const h = Math.round(el.offsetHeight);
      if (w && h) setSize((was) => (was?.w === w && was.h === h ? was : { w, h }));
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const lensW = lens?.w ?? 0;
  const lensH = lens?.h ?? 0;
  useEffect(() => {
    if (!size || !lensW || !canBend()) return;
    const depth = (clamp(bend, 0, 100) / 100) * 34;
    const zoom = (clamp(magnify, 0, 100) / 100) * 0.36;
    setMaps({
      bar: glassMap({ ...size, radius: size.h / 2, rim: 16, depth }),
      lens: glassMap({ w: lensW, h: lensH, radius: lensH / 2, rim: 18, depth: depth * 0.38, zoom }),
    });
  }, [size, lensW, lensH, bend, magnify]);

  // The lens follows the current tab, except while a hand is on it.
  useEffect(() => {
    if (!tab || held) return;
    const to = index * tab;
    if (!placed.current || still) {
      placed.current = true;
      x.jump(to);
      setUnder(index);
      return;
    }
    const run = animate(x, to, { type: "spring", stiffness: 300, damping: 33, mass: 0.9 });
    return () => run.stop();
  }, [index, tab, held, still, x]);

  const pick = (next: number) => {
    const item = items[next];
    if (!item || item.value === current) return;
    setOwn(item.value);
    onValueChange?.(item.value);
  };

  const down = (event: ReactPointerEvent) => {
    if (event.button || !tab || none) return;
    const at = event.clientX - (bar.current?.getBoundingClientRect().left ?? 0) - PAD;
    // Only the tab under the lens can be dragged. The others are pressed.
    if (Math.floor(at / tab) !== index) return;
    grip.current = { id: event.pointerId, from: event.clientX, at: x.get(), moved: false };
  };
  const move = (event: ReactPointerEvent) => {
    const g = grip.current;
    if (!g || g.id !== event.pointerId) return;
    const by = event.clientX - g.from;
    if (!g.moved) {
      if (Math.abs(by) < SLOP) return;
      g.moved = true;
      bar.current?.setPointerCapture(event.pointerId);
      setHeld(true);
    }
    x.set(clamp(g.at + by, 0, tab * (items.length - 1)));
  };
  const up = (event: ReactPointerEvent) => {
    const g = grip.current;
    if (!g || g.id !== event.pointerId) return;
    grip.current = null;
    if (!g.moved) return;
    setHeld(false);
    if (event.type === "pointercancel") return;
    const next = clamp(Math.round(x.get() / tab), 0, items.length - 1);
    const link = bar.current?.querySelectorAll<HTMLElement>("[data-tab]")[next];
    // A link goes where a press would take it.
    if (items[next].href && next !== index) link?.click();
    else pick(next);
  };

  const keys = (event: React.KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    const tabs = [...(bar.current?.querySelectorAll<HTMLElement>("[data-tab]") ?? [])];
    const at = tabs.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    const next = step ? (at + step + tabs.length) % tabs.length : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : -1;
    if (next < 0) return;
    event.preventDefault();
    tabs[next].focus();
  };

  const blur = (clamp(frost, 0, 100) / 100) * 24;
  const barFilter = maps?.bar ? joined(`url(#${id}-bar)`, blur ? `blur(${blur}px)` : "", "saturate(1.4)") : `blur(${Math.max(12, blur)}px) saturate(1.4)`;

  return (
    <nav
      ref={bar}
      aria-label={ariaLabel}
      className={`isolate inline-grid h-16 touch-pan-y select-none auto-cols-[minmax(0,1fr)] grid-flow-col rounded-full p-1 ${className ?? ""}`}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={keys}
      {...props}
    >
      {maps && size && lens ? (
        <svg aria-hidden="true" className="absolute size-0">
          <title>Glass</title>
          <defs>
            {maps.bar ? (
              <filter id={`${id}-bar`} filterUnits="userSpaceOnUse" x="0" y="0" width={size.w} height={size.h} colorInterpolationFilters="sRGB">
                <feImage href={maps.bar.url} x="0" y="0" width={size.w} height={size.h} preserveAspectRatio="none" result="map" />
                <feDisplacementMap in="SourceGraphic" in2="map" scale={maps.bar.scale} xChannelSelector="R" yChannelSelector="G" />
              </filter>
            ) : null}
            {maps.lens ? (
              <filter id={`${id}-lens`} filterUnits="userSpaceOnUse" x="0" y="0" width={lens.w} height={lens.h} colorInterpolationFilters="sRGB">
                <feImage href={maps.lens.url} x="0" y="0" width={lens.w} height={lens.h} preserveAspectRatio="none" result="map" />
                <feDisplacementMap
                  ref={lensMap}
                  in="SourceGraphic"
                  in2="map"
                  scale={maps.lens.scale * clamp(lift.get(), 0, 1)}
                  xChannelSelector="R"
                  yChannelSelector="G"
                />
              </filter>
            ) : null}
          </defs>
        </svg>
      ) : null}

      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-full bg-[#212121]/88 shadow-[inset_0_0_0_1px_#ffffff1f,inset_0_1px_1px_#ffffff2e,0_14px_34px_-12px_#000000b3]"
        style={{ backdropFilter: barFilter, WebkitBackdropFilter: barFilter }}
      />
      {lens && !none ? (
        <motion.span
          aria-hidden="true"
          className="pointer-events-none absolute top-1 left-1 rounded-full bg-white/14"
          style={{ x, width: lens.w, height: lens.h, opacity: tint }}
        />
      ) : null}

      {items.map((item, i) => {
        const Icon = item.icon;
        const here = !none && i === index;
        const lit = !none && i === under;
        const shared = {
          "data-tab": "",
          "aria-current": here ? ("page" as const) : undefined,
          "aria-label": labels ? undefined : item.label,
          draggable: false,
          className: [
            "relative flex min-w-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full px-1 text-[0.6875rem] font-medium leading-4 outline-none transition-colors duration-150",
            "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-link",
            lit ? "text-text" : "text-muted hover:text-text",
          ].join(" "),
        };
        const content = (
          <>
            <Icon size={22} variant={lit ? "solid" : "outline"} animate={false} aria-hidden="true" />
            {labels ? <span className="max-w-full truncate">{item.label}</span> : null}
          </>
        );
        return item.href ? (
          <Link key={item.value} href={item.href} {...shared} onClick={() => pick(i)}>
            {content}
          </Link>
        ) : (
          <button key={item.value} type="button" {...shared} onClick={() => pick(i)}>
            {content}
          </button>
        );
      })}

      {lens && !none ? (
        <motion.span
          aria-hidden="true"
          className="pointer-events-none absolute top-1 left-1 rounded-full"
          style={{ x, scaleX, scaleY, width: lens.w, height: lens.h, backdropFilter: maps?.lens ? `url(#${id}-lens)` : undefined }}
        >
          <motion.span
            className="absolute inset-0 rounded-full shadow-[inset_0_0_0_1px_rgb(255_255_255/0.22),inset_0_2px_3px_rgb(255_255_255/0.4),inset_0_-3px_6px_rgb(255_255_255/0.14),0_6px_18px_-4px_rgb(0_0_0/0.35)]"
            style={{ opacity: edge }}
          />
        </motion.span>
      ) : null}
    </nav>
  );
}
