"use client";

import type { NetworkId } from "@ebb/sdk";
import { MAIN_FUND } from "@ebb/sdk/funds";
import { ArrowRightIcon } from "@moebicon/pro/icons/arrow-right";

/* eslint-disable @next/next/no-img-element */

/** Crest, left and right: the three currents of the mark, in a 30 by 30 box. */
export const markPaths = [
  "M26.25 12.5C24.125 4.75 19.75 1.625 13.625 1.625C9.25 1.625 5.875 5 5.875 8.5C5.875 10.875 7.625 12.625 10.25 12.375C13.625 12 17.25 8.25 20.5 8.25C23.125 8.25 25 9.875 26.25 12.5Z",
  "M10.25 12.375C4.75 13.25 1.625 16.25 1.625 20.75C1.625 25.375 5.25 29 10 29C14 29 17.125 26.75 17.125 24C17.125 21 13.5 20 10 19.125C7.375 18.5 5.75 17.75 5.75 16.25C5.75 14.75 7.5 13.25 10.25 12.375Z",
  "M14.375 27.875C19.875 29.625 25.625 26.625 27.625 22.125C29.625 17.5 27.625 10.625 22.125 10.625C19.875 10.625 18.375 12.25 18.375 14.75C18.375 17.125 20.375 19.875 20.375 22.5C20.375 25.375 17.875 27.375 14.375 27.875Z",
];

export function EbbMark({ size = 30, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 30 30" fill="currentColor" aria-hidden className={className}>
      {markPaths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/** Moves whenever the button or link around it is hovered or focused. */
export const ArrowIcon = () => <ArrowRightIcon size={18} strokeWidth={2} animate className="shrink-0" />;

/** Stellar, and every network a sale can be paid out on. */
export type Chain = "stellar" | NetworkId;

/** Networks are square and tokens are round, so the two are never confused. */
export function ChainIcon({ name, size = 22 }: { name: Chain | "usdc"; size?: number }) {
  return <img src={`/icons/${name === "stellar" ? "xlm" : name}.svg`} alt="" width={size} height={size} className="shrink-0 rounded-full" style={{ width: size, height: size }} />;
}

/** The issuers' own logos, from their sites and token files. Each stands for our testnet version of that fund. */
const fundLogo = (code: string) => `/icons/funds/${code.toLowerCase()}.${code === "BENJI" || code === "USTBL" ? "svg" : "webp"}`;

export function FundToken({ code, size = 24 }: { code: string; size?: number }) {
  return <img src={fundLogo(code)} alt="" width={size} height={size} className="shrink-0 rounded-full" style={{ width: size, height: size }} />;
}

/** GitHub's own mark. */
export const GithubIcon = ({ size = 18 }: { size?: number }) => (
  <svg viewBox="0 0 16 16" width={size} height={size} fill="currentColor" aria-hidden className="shrink-0">
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
  </svg>
);

export const MainToken = ({ size }: { size?: number }) => <FundToken code={MAIN_FUND} size={size} />;
