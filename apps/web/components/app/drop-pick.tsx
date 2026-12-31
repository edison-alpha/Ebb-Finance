"use client";

import { CheckIcon } from "@moebicon/pro/icons/check";
import { ChevronDownIcon } from "@moebicon/pro/icons/chevron-down";
import { type ReactNode, useRef, useState } from "react";
import { Drop } from "@/components/app/moves";
import { useDismiss } from "@/components/app/use-dismiss";

/** A button that shows what is picked and drops the other choices down under it. */
export function DropPick<T extends string>({ label, icon, value, options, onPick }: { label: string; icon: ReactNode; value: T; options: { value: T; label: string }[]; onPick: (value: T) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useDismiss(box, open, () => setOpen(false));
  const pick = (next: T) => {
    onPick(next);
    setOpen(false);
    box.current?.querySelector("button")?.focus();
  };
  return (
    <div ref={box} className="relative">
      <button type="button" aria-label={`${label}: ${options.find((o) => o.value === value)?.label}`} aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 items-center gap-2 whitespace-nowrap rounded-[13px] border border-line bg-card px-3.5 text-[14px] font-medium transition-colors hover:bg-paper">
        <span aria-hidden className="text-muted">{icon}</span>
        {options.find((o) => o.value === value)?.label}
        <ChevronDownIcon size={16} className={`text-muted transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      <Drop open={open} from="left" role="group" aria-label={label} className="z-20 min-w-[200px] p-1.5">
          {options.map((o) => (
            <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => pick(o.value)} className="flex min-h-11 w-full items-center justify-between gap-6 whitespace-nowrap rounded-[12px] px-3 text-left text-[14px] transition-colors hover:bg-paper">
              {o.label}
              {o.value === value && <CheckIcon size={16} className="text-link" />}
            </button>
          ))}
      </Drop>
    </div>
  );
}
