"use client";

import { CloseIcon } from "@moebicon/pro/icons/close";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Action, Dialog, Notice, Row } from "@/components/app/ui";
import { EbbMark } from "@/components/icons/brand";
import { LiveMark } from "@/components/icons/live-mark";
import { TideRim } from "@/components/motion/tide-edge";
import { money } from "@/lib/app/model";
import { useDemo } from "@/lib/app/store";
import { askAddress, type Connector, connectors } from "@/lib/app/wallets";

const Logo = ({ src }: { src: string }) => (
  <Image src={src} alt="" width={44} height={44} className="size-11 shrink-0 rounded-[13px] bg-white ring-1 ring-ink/10" />
);

const tile = "flex min-h-[76px] w-full items-center gap-3 rounded-[18px] bg-paper p-3 text-left transition-colors duration-200";

/** The visitor's own Stellar wallets. Only the public address is read. */
function Wallets({ asking, setAsking, onDone }: { asking: string; setAsking: (name: string) => void; onDone: () => void }) {
  const demo = useDemo();
  const [found, setFound] = useState<Record<string, boolean>>({});
  const [failed, setFailed] = useState("");
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    for (const c of connectors) {
      c.installed?.().catch(() => false).then((yes) => live.current && setFound((f) => ({ ...f, [c.name]: yes })));
    }
    return () => {
      live.current = false;
      setAsking("");
    };
  }, [setAsking]);

  const ask = async (c: Connector) => {
    setAsking(c.name);
    setFailed("");
    try {
      const wallet = await askAddress(c);
      if (!live.current) return;
      demo.connectWallet(wallet);
      onDone();
    } catch {
      if (live.current) setFailed(c.name);
    }
    if (live.current) setAsking("");
  };

  return (
    <section aria-label="Stellar wallets" className="flex flex-col gap-2.5">
      <ul className="grid grid-cols-2 gap-2.5">
        {connectors.map((c) => {
          const missing = c.install && found[c.name] === false;
          const looking = !!c.install && found[c.name] === undefined;
          const status = asking === c.name ? "Waiting…" : looking ? "Looking…" : missing ? "Install" : c.install ? "Ready" : "Web wallet";
          const inside = (
            <>
              <Logo src={c.logo} />
              <span className="min-w-0">
                <span className="block text-[15px] font-medium">{c.name}</span>
                <span className={`block text-[13px] leading-tight ${missing ? "text-brand underline underline-offset-3" : status === "Ready" ? "text-[#06734f]" : "text-muted"}`}>{status}</span>
              </span>
            </>
          );
          return (
            <li key={c.name}>
              {missing ? (
                <a href={c.install} target="_blank" rel="noreferrer" aria-label={`Install ${c.name}`} className={`${tile} hover:bg-brand/10`}>{inside}</a>
              ) : (
                <button
                  type="button"
                  aria-label={`Connect ${c.name}`}
                  aria-busy={asking === c.name}
                  disabled={!!asking || looking}
                  onClick={() => ask(c)}
                  className={`${tile} enabled:hover:bg-brand/10 enabled:active:bg-brand/15 disabled:cursor-default ${asking === c.name ? "ring-2 ring-inset ring-brand" : asking ? "opacity-45" : ""}`}
                >
                  {inside}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {failed && <Notice tone="bad">{failed} did not share an address. Try again and approve Ebb in the wallet. If no window opened, allow pop-ups for this page.</Notice>}
    </section>
  );
}

function Cover({ title, body, busy, onClose }: { title: string; body: string; busy: boolean; onClose: () => void }) {
  return (
    <header className="grain relative isolate overflow-hidden bg-ultra px-6 pb-16 pt-6 text-white">
      {/* The key to your own money, coming up out of the tide. */}
      <Image
        src="/art/key.webp"
        alt=""
        width={567}
        height={640}
        sizes="170px"
        loading="eager"
        className="surface-key absolute -bottom-2 right-1 h-[132px] w-auto max-[359px]:h-[112px] max-w-none sm:right-6 sm:h-[176px]"
      />
      <div className="relative flex items-start justify-between">
        <LiveMark size={40} />
        <button type="button" onClick={onClose} aria-label="Close" className="-mr-1.5 -mt-1.5 grid size-11 place-items-center rounded-full bg-ink/45 hover:bg-ink/70 focus-visible:!outline-aqua">
          <CloseIcon size={18} />
        </button>
      </div>
      <h2 className="display relative pt-5 text-[34px]">{title}</h2>
      <p className="relative max-w-[20ch] pt-2 max-[379px]:max-w-[15ch] sm:max-w-[23ch] text-[15px] leading-[1.45]">{body}</p>
      <TideRim running={busy} className="h-9" />
    </header>
  );
}

export function ConnectDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const demo = useDemo();
  const [asking, setAsking] = useState("");
  const title = !demo.connected ? "Connect a wallet" : demo.wallet ? "Your wallet" : "Demo account";
  const body = !demo.connected
    ? "Ebb only reads your public address. Nothing is signed."
    : demo.wallet ? `Connected with ${demo.wallet.name}.` : "Test money, kept in this browser.";

  return (
    <Dialog open={open} onClose={onClose} title={title} cover={<Cover title={title} body={body} busy={!!asking} onClose={onClose} />}>
      {demo.connected ? (
        <>
          {demo.wallet && (
            <div className="flex items-center gap-3 rounded-[18px] bg-paper p-3">
              <Logo src={connectors.find((c) => c.name === demo.wallet!.name)!.logo} />
              <p className="min-w-0 break-all font-mono text-[12px] leading-[1.5]">{demo.wallet.address}</p>
            </div>
          )}
          <div>
            <dl className="divide-y divide-line">
              <Row label="Fund shares (LXF)" strong>{money(demo.lxf)}</Row>
              <Row label="Digital dollars (USDC)" strong>{money(demo.usdc)}</Row>
            </dl>
            {demo.wallet && <p className="pt-2 text-[13px] text-muted">These balances are test money, not what your wallet holds.</p>}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <Action tone="paper" onClick={demo.reset}>Reset demo</Action>
            <Action tone="paper" onClick={() => { demo.disconnect(); onClose(); }}>Disconnect</Action>
          </div>
        </>
      ) : (
        <>
          <Wallets asking={asking} setAsking={setAsking} onDone={onClose} />
          <div className="flex flex-col gap-3 border-t border-line pt-5">
            <button
              type="button"
              onClick={() => { demo.connect(); onClose(); }}
              className="btn btn-brand flex min-h-[68px] items-center gap-3.5 rounded-[18px] bg-brand px-4 py-3 text-left text-white hover:bg-[#2a10d0]"
            >
              <EbbMark size={30} className="shrink-0" />
              <span>
                <span className="block text-[16px] font-medium">Demo account</span>
                <span className="block text-[13px]">No wallet needed, ready in one click</span>
              </span>
            </button>
            <p className="text-center text-[13px] text-muted">Either way, you trade with test money.</p>
          </div>
        </>
      )}
    </Dialog>
  );
}
