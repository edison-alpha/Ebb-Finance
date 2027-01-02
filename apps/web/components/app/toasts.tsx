"use client";

import { CheckIcon } from "@moebicon/pro/icons/check";
import { CloseIcon } from "@moebicon/pro/icons/close";
import { AlertTriangleIcon } from "@moebicon/pro/icons/alert-triangle";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { clearToast, useToast } from "@/lib/app/toast";

/** A failure takes longer to read, and to act on. */
const STAYS = { good: 7_000, bad: 12_000 };

/** The message in the corner, under the top bar. It leaves by itself, but not while someone is on it. */
export function Toasts() {
  const now = useToast();
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (!now || held) return;
    const id = setTimeout(clearToast, STAYS[now.tone]);
    return () => clearTimeout(id);
  }, [now, held]);
  // A message that was closed under the pointer never says that the pointer left.
  useEffect(() => setHeld(false), [now?.id]);

  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-4 top-[80px] z-50 flex justify-end sm:left-auto sm:right-6">
      <AnimatePresence mode="popLayout">
        {now && (
          <motion.div
            key={now.id}
            role={now.tone === "bad" ? "alert" : undefined}
            onPointerEnter={() => setHeld(true)}
            onPointerLeave={() => setHeld(false)}
            onFocus={() => setHeld(true)}
            onBlur={() => setHeld(false)}
            initial={{ opacity: 0, y: -24, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: 48, transition: { duration: 0.18 } }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            className="pointer-events-auto flex w-full items-start gap-3 rounded-[24px] border border-line bg-card p-3 pl-4 text-text shadow-[0_16px_40px_#000000a6] sm:w-[380px]"
          >
            <span aria-hidden className={`mt-1.5 grid size-8 shrink-0 place-items-center rounded-full ${now.tone === "good" ? "bg-mint-soft text-good" : "bg-bad-soft text-bad"}`}>
              {now.tone === "good" ? <CheckIcon size={16} strokeWidth={2.6} animate /> : <AlertTriangleIcon size={16} />}
            </span>
            <p className="tabular min-w-0 flex-1 py-3 text-[14px] leading-snug">{now.text}</p>
            <button type="button" aria-label="Close this message" onClick={clearToast} className="grid size-11 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-paper hover:text-text">
              <CloseIcon size={16} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
