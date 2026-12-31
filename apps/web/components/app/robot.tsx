"use client";

import { arrivalUrl, type Liquidation, type NetworkId } from "@ebb/sdk";
import { useEffect, useState } from "react";
import { Badge, Hash, Panel, Skeleton } from "@/components/app/ui";
import { useNow } from "@/lib/app/use-now";
import { links } from "@/lib/site";

/** One line of `apps/api/scripts/check.ts`. */
type Step = { name: string; seconds: number; tx?: string; network?: NetworkId; arrived?: string; liquidation?: Liquidation; passedOver?: boolean };
type Run = { at: number; ok: boolean; seconds: number; url?: string; steps: Step[]; error?: string };

const ago = (at: number, now: number) => {
  const minutes = Math.max(1, Math.round((now - at) / 60_000));
  return minutes < 60 ? `${minutes} min ago` : minutes < 2_880 ? `${Math.round(minutes / 60)} h ago` : `${Math.round(minutes / 1_440)} days ago`;
};
const when = (at: number) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(at);

let asked: Promise<Run[] | "none"> | undefined;
/** The robot's runs, the newest first. The parts of the page that show them share one reading. */
export function useRuns() {
  const [runs, setRuns] = useState<Run[] | "none" | null>(null);
  useEffect(() => {
    let here = true;
    asked ??= fetch(links.robotRuns).then(async (r) => (r.ok ? await r.json() : "none"));
    asked.catch(() => {
      asked = undefined;
      return "none" as const;
    }).then((value) => here && setRuns(value));
    return () => {
      here = false;
    };
  }, []);
  return runs;
}

/** What a robot on GitHub found when it last used Ebb as a new visitor would. Nobody on our side starts it or edits its answers. */
export function Robot() {
  const runs = useRuns();
  const now = useNow();

  const last = Array.isArray(runs) ? runs[0] : undefined;
  return (
    <Panel className="sm:!p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 id="robot" className="display scroll-mt-28 text-[clamp(28px,3vw,38px)]">A robot tries it every three hours</h2>
        {last && now && <Badge tone={last.ok ? "good" : "warn"}>{last.ok ? "Last run passed" : "Last run failed"}, {ago(last.at, now)}</Badge>}
      </div>
      <p className="max-w-[66ch] pt-2 text-[15px] text-muted">
        It runs on GitHub, not on our server. Each time it opens a new account, sells, buys, borrows until the loan goes bad, sends USDC to Base and tries every line of the slip above.{" "}
        <a href={links.robot} target="_blank" rel="noreferrer" className="relative text-link underline underline-offset-3 after:absolute after:-inset-y-3 after:inset-x-0">See its logs on GitHub</a>
      </p>

      {runs === null ? (
        <Skeleton className="mt-6 h-[180px] w-full" />
      ) : !last ? (
        <p role="status" className="pt-6 text-[15px]">We cannot read its results right now. The logs on GitHub have them.</p>
      ) : (
        <>
          <ol aria-label="Earlier runs, the newest last" className="flex gap-1 pt-6">
            {(runs as Run[]).slice(0, 40).reverse().map((r) => (
              <li key={r.at} className="min-w-0 max-w-4 flex-1">
                <a href={r.url ?? links.robot} target="_blank" rel="noreferrer" title={`${when(r.at)} WIB: ${r.ok ? "passed" : "failed"}`} aria-label={`${when(r.at)}: ${r.ok ? "passed" : "failed"}`} className={`block h-11 rounded-[4px] ${r.ok ? "bg-mint" : "bg-[#d9493f]"}`} />
              </li>
            ))}
          </ol>
          <p className="tabular pt-2 text-[13px] text-muted">{(runs as Run[]).length > 1 && `${(runs as Run[]).filter((r) => r.ok).length} of the last ${(runs as Run[]).length} runs passed. `}The latest took {Math.round(last.seconds)} seconds.</p>
          {last.error && <p role="alert" className="pt-3 text-[15px] text-bad">It stopped here: {last.error}</p>}
          <ul className="grid gap-x-12 pt-5 lg:grid-cols-2">
            {last.steps.map((s) => (
              <li key={s.name} className="flex min-h-12 items-center justify-between gap-4 border-t border-line py-2 text-[15px]">
                <span className="first-letter:uppercase">{s.name}</span>
                <span className="tabular flex shrink-0 items-center gap-4 text-[13px] text-muted">
                  {s.arrived && s.network && <a href={arrivalUrl(s.network, s.arrived)} target="_blank" rel="noreferrer" className="relative text-link underline underline-offset-3 after:absolute after:-inset-3">Arrived</a>}
                  {s.tx ? <Hash value={s.tx} /> : `${s.seconds.toFixed(1)} s`}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}
