// Makes every file on the brand page, and the zip with all of them, from one drawing.
// Run it after a change to public/icons/ebb-mark.svg or lib/brand.ts: npm run brand -w @ebb/web
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { zipSync } from "fflate";
import sharp from "sharp";
import { appColours, colours, fileOf, forms, inks, NAME_X, namePath, words } from "../lib/brand.ts";

const root = new URL("../", import.meta.url);
const mark = [...readFileSync(new URL("public/icons/ebb-mark.svg", root), "utf8").matchAll(/ d="([^"]+)"/g)].map((m) => `<path d="${m[1]}"/>`).join("");
const name = `<path transform="translate(${NAME_X})" d="${namePath}"/>`;
const drawings = { logo: mark + name, mark, name };

const files = {};
const add = (path, data) => void (files[path.replace("/brand/", "")] = typeof data === "string" ? Buffer.from(data) : data);
/** Drawn large straight from the outlines, so no edge is ever enlarged. */
const png = (svg, viewWidth, width) => sharp(Buffer.from(svg), { density: Math.min(2400, (72 * width) / viewWidth) }).resize({ width }).png({ compressionLevel: 9, palette: false }).toBuffer();

const jobs = [];
for (const [form, { label, box }] of Object.entries(forms))
  for (const [ink, { hex }] of Object.entries(inks)) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(" ")}" width="${box[2] * 8}" height="${box[3] * 8}" fill="${hex}" role="img" aria-label="${form === "mark" ? "Ebb" : "Ebb Finance"}"><title>${form === "mark" ? "Ebb" : "Ebb Finance"}</title>${drawings[form]}</svg>`;
    add(fileOf(form, ink, "svg"), svg);
    jobs.push(png(svg, box[2] * 8, form === "mark" ? 1024 : 2400).then((data) => add(fileOf(form, ink, "png"), data)));
    if (!label) throw new Error(`${form} has no name`);
  }

// The round-cornered icon, and a full square for sites that cut their own circle.
for (const [file, radius, place] of [["ebb-icon", 12, "translate(9 9)"], ["ebb-avatar", 0, "translate(10.5 10.35) scale(.9)"]]) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="1024" height="1024"><title>Ebb</title><rect width="48" height="48" rx="${radius}" fill="${inks.blue.hex}"/><g transform="${place}" fill="#fff">${mark}</g></svg>`;
  add(`${file}.svg`, svg);
  jobs.push(png(svg, 1024, 1024).then((data) => add(`${file}.png`, data)));
}
for (const cover of ["cover-logo", "cover-mark"])
  jobs.push(sharp(new URL(`art-src/${cover}.png`, root).pathname.replace(/^\/(\w:)/, "$1")).jpeg({ quality: 90, mozjpeg: true, chromaSubsampling: "4:4:4" }).toBuffer().then((data) => add(`ebb-${cover}.jpg`, data)));
await Promise.all(jobs);

const list = (items) => items.map((c) => `  ${c.hex}  ${c.name}: ${c.use}`).join("\n");
const readme = `Ebb brand kit

logo   the mark and the name. Use this one first.
mark   the three currents alone, where the name is already on the page.
name   the name alone, where the mark is already on the page.
icon, avatar   for apps and profiles. cover   wide pictures.

Keep a quarter of the mark's height free on every side.
Smallest size: logo 80 px or 20 mm wide, mark 16 px or 4 mm wide.
Blue on light, white on blue, dark or a picture, black for one-colour print.
Do not stretch, tilt, recolour, outline or rebuild it, and do not use it as if we endorsed you.

Colours
${list(colours)}
In the app
${list(appColours)}

Type
  Geologica for everything, Geist Mono for addresses and codes. Both are free on Google Fonts.

About Ebb
${words.long}
`;
const out = new URL("public/brand/", root);
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const [path, data] of Object.entries(files)) writeFileSync(new URL(path, out), data);
// A fixed date, so the same files always give the same zip.
const zip = zipSync({ "Ebb brand kit": { ...files, "README.txt": Buffer.from(readme) } }, { mtime: new Date(2027, 0, 1), level: 6 });
writeFileSync(new URL("ebb-brand-kit.zip", out), zip);
console.log(`${Object.keys(files).length} files, zip ${(zip.length / 1e6).toFixed(1)} MB`);
