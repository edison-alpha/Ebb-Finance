"use client";

import { CheckIcon } from "@moebicon/pro/icons/check";
import { CloseIcon } from "@moebicon/pro/icons/close";
import { CopyIcon } from "@moebicon/pro/icons/copy";
import { DownloadIcon } from "@moebicon/pro/icons/download";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { EbbMark, markPaths } from "@/components/icons/brand";
import { LiveMark } from "@/components/icons/live-mark";
import { BlurText } from "@/components/motion/text";
import { TideEdge } from "@/components/motion/tide-edge";
import { Button, Logo, SectionHeader } from "@/components/ui/primitives";
import { appColours, colours, fileOf, type Form, forms, type Ink, inks, NAME_X, namePath, words } from "@/lib/brand";
import { links } from "@/lib/site";

const sections = [
  { label: "Story", href: "#story" },
  { label: "Logos", href: "#logos" },
  { label: "Rules", href: "#rules" },
  { label: "Colours", href: "#colours" },
  { label: "Type and words", href: "#type" },
];

/** The logo as it is in the files, in the colour of the text around it. */
function Drawing({ form, className = "", style }: { form: Form; className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox={forms[form].box.join(" ")} fill="currentColor" aria-hidden className={className} style={style}>
      {form !== "name" && markPaths.map((d) => <path key={d} d={d} />)}
      {form !== "mark" && <path transform={`translate(${NAME_X})`} d={namePath} />}
    </svg>
  );
}

/** Copies on a press, and says so for a moment. */
function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async (key: string, text: string | Promise<string>) => {
    try {
      await navigator.clipboard.writeText(await text);
    } catch {
      return;
    }
    setCopied(key);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(null), 1_800);
  };
  return { copied, copy };
}

const readFile = async (path: string) => {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${path} is not there`);
  return res.text();
};

function Header() {
  return (
    <header className="shell relative flex min-h-[76px] items-center justify-between gap-6">
      {/* A full load, so the landing page starts its scenes from the top. */}
      <a href="/" aria-label="Ebb Finance, home" className="flex min-h-11 items-center rounded-lg"><Logo size={34} /></a>
      <nav aria-label="On this page" className="hidden gap-1 lg:flex">
        {sections.map((s) => (
          <a key={s.href} href={s.href} className="flex min-h-11 items-center rounded-[12px] px-4 text-[15px] text-white/75 transition-colors hover:text-white">{s.label}</a>
        ))}
      </nav>
      <Button href={links.app} size="sm" arrow className="max-sm:!px-4">Open the app</Button>
    </header>
  );
}

function Hero() {
  return (
    <section className="grain relative isolate overflow-hidden bg-ultra pb-32 text-white lg:pb-40">
      <Header />
      <div className="shell relative grid items-center gap-x-16 gap-y-14 pt-14 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:pt-20">
        <div>
          <BlurText as="h1" when="load" className="display text-[clamp(48px,7vw,104px)]">Ebb brand kit</BlurText>
          <p className="max-w-[44ch] pt-6 text-[clamp(17px,1.35vw,20px)] leading-[1.5] text-white/80">Every version of our logo, where it comes from, and the few rules for using it. For press, partners, and anyone who writes or builds around Ebb.</p>
          <div className="flex flex-wrap gap-3 pt-9">
            <a href="/brand/ebb-brand-kit.zip" download className="btn btn-white inline-flex min-h-[50px] items-center gap-2.5 rounded-control bg-white px-6 text-[16px] font-medium text-brand hover:bg-[#e8e6ff]">
              <DownloadIcon size={20} /> Download everything
            </a>
            <Button href="#logos" variant="outline" className="!min-h-[50px]">Pick one file</Button>
          </div>
          <p className="pt-4 text-[14px] text-white/70">One ZIP, 1 MB: SVG, PNG and JPG.</p>
        </div>
        <button type="button" aria-label="Play with the mark" className="mx-auto grid w-full max-w-[460px] cursor-default place-items-center py-4 max-lg:max-w-[260px]">
          <LiveMark size="100%" className="!h-auto" />
        </button>
      </div>
    </section>
  );
}

const currents = [
  { name: "Crest", text: "The wave on top. It rises on one side and tips over to the other." },
  { name: "Left", text: "Water going out: someone leaves a fund and wants dollars." },
  { name: "Right", text: "Water coming in: someone else wants to be in that fund." },
];

/** The mark on the grid it was drawn on. Each of its three pieces can be picked. */
function Construction() {
  const [on, setOn] = useState<number | null>(null);
  return (
    <div className="grid items-center gap-x-16 gap-y-10 pt-14 lg:grid-cols-2 lg:pt-20">
      <svg viewBox="-1.5 -1.5 33 33" role="img" aria-label="The mark on its grid of 30 by 30 units" className="w-full max-w-[560px] text-brand max-lg:mx-auto">
        <g stroke="currentColor" strokeWidth=".05" opacity=".28">
          {Array.from({ length: 11 }, (_, i) => <path key={i} d={`M${i * 3} 0V30M0 ${i * 3}H30`} />)}
        </g>
        {markPaths.map((d, i) => (
          <path key={d} d={d} fill="currentColor" className="transition-opacity duration-300" opacity={on === null || on === i ? 1 : 0.16} onPointerEnter={() => setOn(i)} onPointerLeave={() => setOn(null)} />
        ))}
      </svg>
      <div>
        <h3 className="display text-[clamp(28px,3vw,40px)]">Three currents around an open middle</h3>
        <p className="max-w-[54ch] pt-4 text-[17px] leading-[1.6] text-muted">An ebb is the tide going out. The same water comes in on another shore, and Ebb does that with funds: every exit is someone’s entry. So the mark is not a closed ring. The space between the pieces is the channel where both sides meet.</p>
        <ul className="pt-7">
          {currents.map((c, i) => (
            <li key={c.name} className="border-t border-line last:border-b">
              <button type="button" aria-pressed={on === i} onClick={() => setOn(on === i ? null : i)} onPointerEnter={(e) => e.pointerType === "mouse" && setOn(i)} onPointerLeave={(e) => e.pointerType === "mouse" && setOn(null)} className="grid min-h-14 w-full grid-cols-[72px_minmax(0,1fr)] items-baseline gap-x-4 py-4 text-left">
                <span className={`text-[17px] font-medium transition-colors ${on === i ? "text-brand" : ""}`}>{c.name}</span>
                <span className="text-[16px] leading-[1.5] text-muted">{c.text}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const source = "https://github.com/edison-alpha/Ebb-Finance";
const past: { when: string; title: string; text: string; link?: { label: string; href: string }; picture: ReactNode; ground: string }[] = [
  {
    when: "30 December 2026",
    title: "Ebb Current",
    text: "The first file has that name. Three white shapes, already called crest, left and right, on a square of 240 units.",
    link: { label: "Open the first file", href: `${source}/blob/main/Ebb-Current-White.svg` },
    ground: "bg-ink text-white",
    picture: <EbbMark className="size-[72%]" />,
  },
  {
    when: "30 December 2026",
    title: "Blue, and small",
    text: "For the first website the same curves were scaled down to 30 units and put on Ebb blue. The name joined them in Geologica.",
    link: { label: "See that version", href: `${source}/commit/64b0efb` },
    ground: "bg-[#e4e1f6]",
    picture: <img src="/brand/ebb-icon.svg" alt="" width={180} height={180} className="size-[66%]" />,
  },
  {
    when: "30 December 2026",
    title: "It starts to move",
    text: "On the site the three currents are loose. They slip away from the pointer, and circle each other when you press them. Try it.",
    ground: "bg-ultra text-white",
    picture: <button type="button" aria-label="Move the mark" className="grid size-full cursor-default place-items-center"><LiveMark size="46%" className="!h-auto" /></button>,
  },
  {
    when: "31 December 2026",
    title: "Struck into silver",
    text: "The coins on the home page got the mark as a raised relief, inside a ring of beads.",
    ground: "bg-[#02020c]",
    picture: <img src="/art/coins.webp" alt="A stack of silver coins with the Ebb mark on their faces" loading="lazy" className="size-full object-cover" />,
  },
  {
    when: "31 December 2026",
    title: "Out at sea",
    text: "A breaking wave and one small boat became the picture you see when somebody shares a link to Ebb.",
    ground: "bg-[#00007a]",
    picture: <img src="/brand/ebb-cover-mark.jpg" alt="The white mark on deep blue, with a sailing boat and a large wave" loading="lazy" className="size-full object-cover" />,
  },
];

function Story() {
  return (
    <section id="story" className="on-paper section-pad relative bg-paper">
      <TideEdge color="var(--color-paper)" fromRest />
      <div className="shell">
        <SectionHeader title="Where the logo comes from" body="It is a young logo. Its curves have not changed since the first file, only their size and what they are made of." />
        <Construction />
        <ol className="grid gap-x-6 gap-y-10 pt-20 sm:grid-cols-2 lg:grid-cols-6 lg:pt-28">
          {past.map((p, i) => (
            <li key={p.title} className={`flex min-w-0 flex-col ${i < 2 ? "lg:col-span-3" : "lg:col-span-2"} ${i === 4 ? "sm:max-lg:col-span-2" : ""}`}>
              <div className={`grid h-[280px] place-items-center overflow-hidden rounded-card [&>img]:max-h-full [&>:where(svg,img)]:object-contain ${p.ground} ${i < 2 ? "lg:h-[340px]" : ""}`}>
                {i < 2 ? <div className="grid size-[260px] place-items-center">{p.picture}</div> : p.picture}
              </div>
              <p className="pt-5 text-[14px] text-muted">{p.when}</p>
              <h3 className="pt-1 text-[21px] tracking-[-0.03em]">{p.title}</h3>
              <p className="max-w-[48ch] pt-2 text-[16px] leading-[1.55] text-muted">{p.text}</p>
              {p.link && <a href={p.link.href} target="_blank" rel="noreferrer" className="flex min-h-11 items-center self-start text-[15px] text-link underline underline-offset-4">{p.link.label}</a>}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const tool = "inline-flex min-h-11 items-center gap-1.5 rounded-[10px] px-2.5 text-[14px] font-medium text-link hover:bg-paper";

/** One file: what it looks like, and the ways to take it along. */
function Tile({ name, svg, png, jpg, ground, children }: { name: string; svg?: string; png?: string; jpg?: string; ground: string; children: ReactNode }) {
  const { copied, copy } = useCopy();
  return (
    <li className="flex min-w-0 flex-col overflow-hidden rounded-card border border-line bg-white">
      <div className="grid h-[200px] place-items-center overflow-hidden" style={{ background: ground }}>{children}</div>
      <div className="flex flex-wrap items-center justify-between gap-x-2 border-t border-line px-2.5 py-1.5">
        <h4 className="px-2 text-[15px]">{name}</h4>
        <div className="flex">
          {svg && <a href={svg} download aria-label={`Download ${name} as SVG`} className={tool}>SVG</a>}
          {png && <a href={png} download aria-label={`Download ${name} as PNG`} className={tool}>PNG</a>}
          {jpg && <a href={jpg} download aria-label={`Download ${name} as JPG`} className={tool}>JPG</a>}
          {svg && (
            <button type="button" aria-label={copied ? "Copied" : `Copy the SVG code of ${name}`} title="Copy the SVG code" onClick={() => void copy(svg, readFile(svg))} className={tool}>
              {copied ? <CheckIcon size={18} /> : <CopyIcon size={18} />}
            </button>
          )}
          <span role="status" className="sr-only">{copied ? "Copied" : ""}</span>
        </div>
      </div>
    </li>
  );
}

const rows: { form: Form; when: string; size: string }[] = [
  { form: "logo", when: "The mark and the name. Use this one first.", size: "w-[62%]" },
  { form: "mark", when: "The three currents alone, for places where the name is already there.", size: "h-[84px]" },
  { form: "name", when: "The name alone, for places where the mark is already there.", size: "w-[56%]" },
];

function Logos() {
  return (
    <section id="logos" className="on-paper section-pad relative bg-white">
      <TideEdge color="#ffffff" />
      <div className="shell">
        <SectionHeader title="Pick a logo" body="SVG stays sharp at any size. PNG is for tools that cannot open SVG, and has no background." />
        <div className="flex flex-col gap-14 pt-14">
          {rows.map(({ form, when, size }) => (
            <section key={form} aria-label={forms[form].label}>
              <div className="flex flex-wrap items-baseline gap-x-4 pb-4"><h3 className="text-[22px] tracking-[-0.03em]">{forms[form].label}</h3><p className="text-[16px] text-muted">{when}</p></div>
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {(Object.keys(inks) as Ink[]).map((ink) => (
                  <Tile key={ink} name={`${inks[ink].label} ${form}`} svg={fileOf(form, ink, "svg")} png={fileOf(form, ink, "png")} ground={inks[ink].on}>
                    <Drawing form={form} className={size} style={{ color: inks[ink].hex }} />
                  </Tile>
                ))}
              </ul>
            </section>
          ))}
          <section aria-label="Icons and covers">
            <div className="flex flex-wrap items-baseline gap-x-4 pb-4"><h3 className="text-[22px] tracking-[-0.03em]">Icons and covers</h3><p className="text-[16px] text-muted">For apps, profiles, and the top of a post or a page.</p></div>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Tile name="App icon" svg="/brand/ebb-icon.svg" png="/brand/ebb-icon.png" ground="#f3f2fa"><img src="/brand/ebb-icon.svg" alt="" width={112} height={112} /></Tile>
              <Tile name="Avatar" svg="/brand/ebb-avatar.svg" png="/brand/ebb-avatar.png" ground="#f3f2fa"><img src="/brand/ebb-avatar.svg" alt="" width={112} height={112} className="rounded-full" /></Tile>
              <Tile name="Cover" jpg="/brand/ebb-cover-logo.jpg" ground="#00007a"><img src="/brand/ebb-cover-logo.jpg" alt="The Ebb Finance logo on deep blue, with a boat and a wave" loading="lazy" className="w-full" /></Tile>
              <Tile name="Cover, mark" jpg="/brand/ebb-cover-mark.jpg" ground="#00007a"><img src="/brand/ebb-cover-mark.jpg" alt="The Ebb mark on deep blue, with a boat and a wave" loading="lazy" className="w-full" /></Tile>
            </ul>
          </section>
        </div>
      </div>
    </section>
  );
}

const grounds: { name: string; ink: Ink; style: CSSProperties }[] = [
  { name: "Light: blue", ink: "blue", style: { background: "#f3f2fa" } },
  { name: "Ebb blue: white", ink: "white", style: { background: "#1501a6" } },
  { name: "Dark: white", ink: "white", style: { background: "#07061a" } },
  { name: "Dark picture: white", ink: "white", style: { background: "url(/art/foot.webp) 50% 60% / cover" } },
];

const wrongs: { name: string; ground?: string; art: ReactNode }[] = [
  { name: "Don’t stretch it", art: <Drawing form="logo" className="w-[62%] text-brand" style={{ transform: "scale(1.15, .6)" }} /> },
  { name: "Don’t tilt it", art: <Drawing form="logo" className="w-[62%] text-brand" style={{ transform: "rotate(-14deg)" }} /> },
  { name: "Don’t change its colours", art: <Drawing form="logo" className="w-[62%]" style={{ color: "#e0532f" }} /> },
  { name: "Don’t add shadows or outlines", art: <Drawing form="logo" className="w-[62%] text-brand" style={{ filter: "drop-shadow(5px 6px 3px #07061a99)" }} /> },
  {
    name: "Don’t move its pieces",
    art: (
      <svg viewBox="-4 -4 38 38" fill="currentColor" aria-hidden className="h-[112px] text-brand">
        {markPaths.map((d, i) => <path key={d} d={d} transform={["translate(3 -3) rotate(24 16 7)", "translate(-4 2)", "translate(4 3) rotate(-30 23 20)"][i]} />)}
      </svg>
    ),
  },
  { name: "Don’t put it where it gets lost", ground: "#4a36f0", art: <Drawing form="logo" className="w-[62%] text-brand" /> },
];

function Rules() {
  return (
    <section id="rules" className="on-paper section-pad relative bg-paper">
      <TideEdge color="var(--color-paper)" />
      <div className="shell">
        <SectionHeader title="A few rules, so it stays the same logo" body="If something here does not fit your case, keep it simple: one colour, enough room, nothing added." />

        <div className="grid gap-4 pt-14 lg:grid-cols-2">
          <figure className="flex flex-col rounded-card bg-white p-6 sm:p-8">
            <div className="grid flex-1 place-items-center py-6">
              {/* A quarter of the mark's 27.4 units on each side. */}
              <svg viewBox="-6.2 -6.2 167.3 43.1" role="img" aria-label="The logo with a quarter of the mark’s height kept free on every side" className="w-full max-w-[520px] text-brand">
                <rect x="-5.2" y="-5.2" width="165.3" height="41.1" fill="#1501a6" opacity=".09" />
                <rect x="1.625" y="1.625" width="151.6" height="27.4" fill="#fff" />
                {markPaths.map((d) => <path key={d} d={d} fill="currentColor" />)}
                <path transform={`translate(${NAME_X})`} d={namePath} fill="currentColor" />
                {[[-5.2, 11.9], [153.25, 11.9], [74, -5.2], [74, 29.05]].map(([x, y]) => <g key={`${x} ${y}`}><rect x={x} y={y} width="6.85" height="6.85" fill="currentColor" opacity=".22" /><text x={x + 3.42} y={y + 4.9} textAnchor="middle" fontSize="4.2" fill="currentColor">¼</text></g>)}
              </svg>
            </div>
            <figcaption><h3 className="text-[21px] tracking-[-0.03em]">Give it room</h3><p className="pt-2 text-[16px] leading-[1.55] text-muted">Keep a quarter of the mark’s height free on every side. More is better.</p></figcaption>
          </figure>
          <figure className="flex flex-col rounded-card bg-white p-6 sm:p-8">
            <div className="flex flex-1 flex-wrap items-end justify-center gap-x-14 gap-y-8 py-10 text-brand">
              <div className="flex flex-col items-center gap-4"><Drawing form="logo" style={{ width: "calc(80px / var(--scale))" }} /><span className="text-[14px] text-muted">80 px, or 20 mm</span></div>
              <div className="flex flex-col items-center gap-4"><Drawing form="mark" style={{ width: "calc(16px / var(--scale))" }} /><span className="text-[14px] text-muted">16 px, or 4 mm</span></div>
            </div>
            <figcaption><h3 className="text-[21px] tracking-[-0.03em]">Don’t go smaller than this</h3><p className="pt-2 text-[16px] leading-[1.55] text-muted">Below 80 pixels wide, drop the name and use the mark. Below 16, the gaps between the currents close up.</p></figcaption>
          </figure>
        </div>

        <h3 className="pt-16 text-[24px] tracking-[-0.03em]">Which colour on which background</h3>
        <p className="max-w-[62ch] pt-2 text-[16px] text-muted">Blue on light, white on everything else. Black is only for print in one colour.</p>
        <ul className="grid gap-4 pt-6 sm:grid-cols-2 lg:grid-cols-4">
          {grounds.map((g) => (
            <li key={g.name}>
              <div className="grid h-[168px] place-items-center rounded-card border border-line" style={g.style}><Drawing form="logo" className="w-[62%]" style={{ color: inks[g.ink].hex }} /></div>
              <p className="flex items-center gap-2 pt-3 text-[15px]"><CheckIcon size={18} className="shrink-0 text-good" /> {g.name}</p>
            </li>
          ))}
        </ul>

        <h3 className="pt-16 text-[24px] tracking-[-0.03em]">Please don’t</h3>
        <ul className="grid gap-4 pt-6 sm:grid-cols-2 lg:grid-cols-3">
          {wrongs.map((w) => (
            <li key={w.name}>
              <div className="grid h-[190px] place-items-center overflow-hidden rounded-card border border-line bg-white" style={{ background: w.ground }}>{w.art}</div>
              <p className="flex items-center gap-2 pt-3 text-[15px]"><CloseIcon size={18} className="shrink-0 text-bad" /> {w.name}</p>
            </li>
          ))}
        </ul>
        <p className="max-w-[70ch] pt-12 text-[16px] leading-[1.6] text-muted">You may use the logo to write about Ebb, link to it, or show that your product works with it. Please don’t use it as your own logo, or in a way that looks as if we made or approved something we did not.</p>
      </div>
    </section>
  );
}

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const dark = (hex: string) => {
  const [r, g, b] = channels(hex);
  return r * 0.299 + g * 0.587 + b * 0.114 < 140;
};

type Colour = { name: string; hex: string; use: string };
function Swatch({ colour, copied, onCopy, className = "" }: { colour: Colour; copied: boolean; onCopy: () => void; className?: string }) {
  return (
    <li className={`flex min-w-0 ${className}`}>
      <button type="button" aria-label={`Copy ${colour.hex}, ${colour.name}`} onClick={onCopy} style={{ background: colour.hex }} className={`group flex w-full flex-col justify-between gap-10 rounded-card border border-white/15 p-5 text-left sm:p-6 ${dark(colour.hex) ? "text-white" : "text-[#0b0a1f]"}`}>
        <span className="flex w-full items-start justify-between gap-3">
          <span className="text-[19px] tracking-[-0.02em]">{colour.name}</span>
          {copied ? <CheckIcon size={20} className="shrink-0" /> : <CopyIcon size={20} className="shrink-0" />}
        </span>
        <span className="flex flex-col gap-1.5">
          <span className="text-[14px] leading-[1.45]">{colour.use}</span>
          <span className="font-mono text-[14px]">{copied ? "Copied" : colour.hex}</span>
          <span className="font-mono text-[13px]">rgb {channels(colour.hex).join(" ")}</span>
        </span>
      </button>
    </li>
  );
}

function Colours() {
  const { copied, copy } = useCopy();
  const swatch = (c: Colour, className?: string) => <Swatch key={c.hex} colour={c} className={className} copied={copied === c.hex} onCopy={() => void copy(c.hex, c.hex)} />;
  return (
    <section id="colours" className="section-pad relative bg-ink text-white">
      <TideEdge color="var(--color-ink)" />
      <div className="shell">
        <SectionHeader tone="light" title="Mostly blue" body="One strong blue does the work, with calm light and dark around it. Press a colour to copy it." />
        <ul className="grid gap-3 pt-14 sm:grid-cols-2 lg:grid-cols-6 lg:grid-rows-2">
          {colours.map((c, i) => swatch(c, i === 0 ? "min-h-[260px] sm:col-span-2 lg:row-span-2 lg:min-h-[460px]" : "min-h-[190px] lg:col-span-2"))}
        </ul>
        <h3 className="pt-14 text-[24px] tracking-[-0.03em]">In the app</h3>
        <p className="max-w-[62ch] pt-2 text-[16px] text-white/70">The app is black, and its blue is a little brighter so it can be read there.</p>
        <ul className="grid gap-3 pt-6 sm:grid-cols-3">{appColours.map((c) => swatch(c, "min-h-[180px]"))}</ul>
        <span role="status" className="sr-only">{copied ? `${copied} copied` : ""}</span>
      </div>
    </section>
  );
}

const say: [string, string][] = [
  ["Ebb Finance", "The first time you name us."],
  ["Ebb", "After that. One capital letter, because it is a word and not an abbreviation."],
  ["Not EBB, ebb or EbbFi", "Those are not our names."],
];

function TypeAndWords() {
  const { copied, copy } = useCopy();
  return (
    <section id="type" className="on-paper section-pad relative bg-paper">
      <TideEdge color="var(--color-paper)" />
      <div className="shell">
        <SectionHeader title="Type and words" body="Two typefaces, both free on Google Fonts, and a plain way of talking." />
        <div className="grid gap-x-16 gap-y-12 pt-14 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <div>
            <p aria-hidden className="text-[clamp(64px,11vw,168px)] font-light leading-none tracking-[-0.05em]">Geologica</p>
            <p className="max-w-[56ch] pt-6 text-[16px] leading-[1.6] text-muted">For everything you read. Light and 4% tighter for headlines, Regular for text, Medium for buttons. The name in the logo is Regular, 5% tighter.</p>
            <a href="https://fonts.google.com/specimen/Geologica" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-[15px] text-link underline underline-offset-4">Get Geologica</a>
          </div>
          <div className="lg:self-end">
            <p aria-hidden className="font-mono text-[clamp(34px,4vw,56px)] leading-none tracking-[-0.04em]">Geist Mono</p>
            <p className="max-w-[44ch] pt-6 text-[16px] leading-[1.6] text-muted">Only for addresses, codes and transactions.</p>
            <a href="https://fonts.google.com/specimen/Geist+Mono" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-[15px] text-link underline underline-offset-4">Get Geist Mono</a>
          </div>
        </div>

        <div className="grid gap-x-16 gap-y-12 pt-20 lg:grid-cols-2">
          <div>
            <h3 className="text-[24px] tracking-[-0.03em]">Our name</h3>
            <dl className="pt-5">
              {say.map(([name, text]) => (
                <div key={name} className="border-t border-line py-4 last:border-b"><dt className="text-[18px]">{name}</dt><dd className="pt-1 text-[16px] text-muted">{text}</dd></div>
              ))}
            </dl>
          </div>
          <div>
            <h3 className="text-[24px] tracking-[-0.03em]">What is Ebb?</h3>
            <div className="pt-5">
              {([["short", "In one sentence"], ["long", "In a paragraph"]] as const).map(([key, label]) => (
                <div key={key} className="border-t border-line py-4 last:border-b">
                  <div className="flex items-center justify-between gap-4">
                    <p className="text-[14px] text-muted">{label}</p>
                    <button type="button" aria-label={`Copy the text: ${label.toLowerCase()}`} onClick={() => void copy(key, words[key])} className="-mr-2.5 inline-flex min-h-11 items-center gap-1.5 rounded-[10px] px-2.5 text-[14px] font-medium text-link hover:bg-white">{copied === key ? <CheckIcon size={18} /> : <CopyIcon size={18} />}{copied === key ? "Copied" : "Copy"}</button>
                  </div>
                  <p className="max-w-[60ch] text-[17px] leading-[1.6]">{words[key]}</p>
                </div>
              ))}
              <span role="status" className="sr-only">{copied ? "Copied" : ""}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Everything someone needs to show Ebb the way it is. */
export function BrandPage() {
  return (
    <main id="main" data-brand>
      <Hero />
      <Story />
      <Logos />
      <Rules />
      <Colours />
      <TypeAndWords />
    </main>
  );
}
