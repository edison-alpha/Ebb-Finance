"use client";

import { AnimatePresence, type HTMLMotionProps, motion } from "motion/react";
import { type ReactNode, useState } from "react";

export const ease = [0.22, 1, 0.36, 1] as const;
const spring = { type: "spring", stiffness: 480, damping: 38 } as const;

/** Marks the picked one of a group and slides to the next pick. Its button needs `relative isolate`. */
export function Pill({ id, radius, className = "" }: { id: string; radius: number; className?: string }) {
  // Never changes, so the pill keeps still while the page around it moves. Each pill has its own, or motion would not slide between two of them.
  const [own] = useState(() => ({}));
  return <motion.span aria-hidden layoutId={id} layoutDependency={own} transition={spring} style={{ borderRadius: radius }} className={`pointer-events-none absolute inset-0 -z-10 ${className}`} />;
}

/** A panel that grows out of the button it hangs under. */
export function Drop({ open, from, className = "", children, ...props }: HTMLMotionProps<"div"> & { open: boolean; from: "left" | "right" }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          {...props}
          initial={{ opacity: 0, scale: 0.94, y: -8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: -6, pointerEvents: "none", transition: { duration: 0.14 } }}
          transition={{ duration: 0.24, ease }}
          className={`absolute top-full mt-2 rounded-[18px] border border-line bg-card shadow-[0_16px_40px_#000000a6] ${from === "left" ? "left-0 origin-top-left" : "right-0 origin-top-right"} ${className}`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Opens a space for what appears in a form, so the rest does not jump. `gap` is the gap of the column it stands in, in px. */
export const Reveal = ({ show, gap = 0, children }: { show: boolean; gap?: number; children: ReactNode }) => (
  <AnimatePresence initial={false}>
    {show && (
      <motion.div
        initial={{ height: 0, opacity: 0, marginTop: -gap, overflow: "hidden" }}
        animate={{ height: "auto", opacity: 1, marginTop: 0, transitionEnd: { overflow: "visible" } }}
        exit={{ height: 0, opacity: 0, marginTop: -gap, overflow: "hidden" }}
        transition={{ duration: 0.3, ease }}
      >
        {children}
      </motion.div>
    )}
  </AnimatePresence>
);

/** Short choices that come in one after another once someone is near. They stay reachable with the keyboard, and that shows them too. */
export const Shares = ({ show, onPick }: { show: boolean; onPick: (part: number) => void }) => (
  <motion.div role="group" aria-label="Part of your balance" initial={false} animate={show ? "on" : "off"} variants={{ on: { transition: { staggerChildren: 0.035 } }, off: { transition: { staggerChildren: 0.02, staggerDirection: -1 } } }} className="flex gap-1">
    {[0.25, 0.5, 0.75, 1].map((part) => (
      <motion.button
        key={part}
        type="button"
        onClick={() => onPick(part)}
        variants={{ on: { opacity: 1, y: 0, scale: 1 }, off: { opacity: 0, y: 6, scale: 0.9 } }}
        transition={{ duration: 0.2, ease }}
        whileTap={{ scale: 0.92 }}
        className="relative min-h-7 rounded-full border border-line bg-raised px-2.5 text-[13px] font-medium text-text transition-colors after:absolute after:-inset-x-0.5 after:-inset-y-2 hover:bg-brand"
      >
        {part === 1 ? "Max" : `${part * 100}%`}
      </motion.button>
    ))}
  </motion.div>
);

/** Text that comes up into place each time it changes. */
export const Fresh = ({ text, className = "" }: { text: string; className?: string }) => (
  <motion.span key={text} initial={{ opacity: 0.35, y: 7 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, ease }} className={`block ${className}`}>
    {text}
  </motion.span>
);
