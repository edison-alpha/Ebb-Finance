"use client";

import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { checkConnection, useOnline } from "@/lib/app/use-online";

/** How long "You are back online" stays. */
const GOOD_NEWS = 4_000;
const spring = { type: "spring", stiffness: 380, damping: 32 } as const;

/** A buoy that calls for a signal. Its light and its waves say how it goes. */
function Buoy({ back }: { back: boolean }) {
  const sea = (y: number, h: number) => `M-80 ${y}q20 ${-h} 40 0t40 0 40 0 40 0 40 0 40 0V120H-80Z`;
  return (
    <svg aria-hidden viewBox="0 0 120 120" className={`size-[92px] shrink-0 overflow-hidden rounded-[18px] ${back ? "bg-[#0f2c20]" : "bg-[#1b1740]"} transition-colors duration-700`}>
      <circle cx="96" cy="22" r="7" fill="#f7f7f7" opacity={back ? 0.9 : 0.35} />
      <g className="sea sea-far"><path d={sea(84, 9)} fill={back ? "#0e7a56" : "#3223a8"} /></g>
      <g transform="translate(9 17) scale(.85)">
      <g className="buoy">
        {/* The signal: it keeps trying, and stays once somebody answers. */}
        {[11, 19, 27].map((r, i) => (
          <path key={r} d={`M${60 - r * 0.72} ${34 - r * 0.7}A${r} ${r} 0 0 1 ${60 + r * 0.72} ${34 - r * 0.7}`} fill="none" stroke={back ? "#62e0a0" : "#ffb35c"} strokeWidth="4" strokeLinecap="round" className={back ? "" : "signal"} style={{ animationDelay: `${i * 0.22}s` }} />
        ))}
        <circle cx="60" cy="36" r="5" fill={back ? "#62e0a0" : "#ffb35c"} />
        <path d="M60 41V54" stroke="#f7f7f7" strokeWidth="4" strokeLinecap="round" />
        <path d="M51 54H69L74 76H46Z" fill="#f7f7f7" />
        <path d="M49 63H71L72.6 70H47.4Z" fill="#4a36f0" />
        <path d="M38 76H82Q80 94 60 94T38 76Z" fill="#ff7a59" />
      </g>
      </g>
      <g className="sea sea-near"><path d={sea(90, 11)} fill={back ? "#0e9f6e" : "#4a36f0"} /></g>
    </svg>
  );
}

/** Floats over every page while the internet is away, and says so when it is back. */
export function Connection() {
  const online = useOnline();
  const was = useRef(true);
  const [cheer, setCheer] = useState(false);
  const [small, setSmall] = useState(false);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    if (online === was.current) return;
    was.current = online;
    setSmall(false);
    setCheer(online);
    if (!online) return;
    const id = setTimeout(() => setCheer(false), GOOD_NEWS);
    return () => clearTimeout(id);
  }, [online]);

  const again = async () => {
    setAsking(true);
    // Long enough to see that something was tried.
    await Promise.all([checkConnection(), new Promise((done) => setTimeout(done, 700))]);
    setAsking(false);
  };
  const show = !online || cheer;

  return (
    <MotionConfig reducedMotion="user">
      {/* Above the bar at the bottom of a phone. */}
      <div role="status" className="pointer-events-none fixed inset-x-3 bottom-[max(104px,calc(env(safe-area-inset-bottom)+104px))] z-[90] flex justify-center lg:bottom-6">
        <AnimatePresence mode="wait">
          {show && (small && !online ? (
            <motion.button
              key="small"
              type="button"
              onClick={() => setSmall(false)}
              initial={{ opacity: 0, y: 20, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.12 } }}
              transition={spring}
              className="pointer-events-auto flex min-h-11 items-center gap-2.5 rounded-full border border-white/15 bg-[#161616] px-5 text-[14px] font-medium text-white shadow-[0_16px_40px_#00000080]"
            >
              <span aria-hidden className="signal size-2 rounded-full bg-amber" /> You are offline
            </motion.button>
          ) : (
            <motion.div
              key="card"
              initial={{ opacity: 0, y: 48, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 32, scale: 0.96, transition: { duration: 0.18 } }}
              transition={spring}
              className="pointer-events-auto flex w-full max-w-[440px] items-center gap-4 rounded-[26px] border border-white/15 bg-[#161616] p-3 pr-4 text-white shadow-[0_24px_60px_#000000a6]"
            >
              <Buoy back={online} />
              <div className="min-w-0 flex-1">
                <p className="text-[17px] font-medium leading-snug tracking-[-0.01em]">{online ? "You are back online" : "No internet connection"}</p>
                <p className="pt-0.5 text-[14px] leading-snug text-[#b9b9b9]">{online ? "The figures are being read again." : "The figures may be old. We keep looking for a signal."}</p>
                {!online && (
                  <div className="flex gap-1 pt-1.5">
                    <button type="button" disabled={asking} onClick={again} className="min-h-11 min-w-[92px] rounded-full bg-white px-4 text-[14px] font-medium text-[#0d0d0d] transition-[scale,opacity] active:scale-[0.97] disabled:opacity-70">{asking ? "Looking…" : "Try now"}</button>
                    <button type="button" onClick={() => setSmall(true)} className="min-h-11 rounded-full px-4 text-[14px] font-medium text-[#b9b9b9] transition-colors hover:text-white">Hide</button>
                  </div>
                )}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
