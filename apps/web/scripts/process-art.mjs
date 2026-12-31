// Prepares the Figma illustrations for animation.
// Input: art-src/*.png (untouched Figma exports). Output: public/art/*
//
// hero-plate / clock-plate are the same pictures with the moving parts (coins,
// clock hand) painted out, because the page draws those parts itself.
// The hero and coins stills come from scripts/stills.mjs.
import sharp from "sharp";
import { mkdir } from "node:fs/promises";

const SRC = "art-src";
const OUT = "public/art";
await mkdir(OUT, { recursive: true });

async function load(name) {
  const { data, info } = await sharp(`${SRC}/${name}.png`).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { px: Float32Array.from(data), w: info.width, h: info.height };
}

const save = (px, w, h, name, quality = 90) =>
  sharp(Buffer.from(Uint8ClampedArray.from(px)), { raw: { width: w, height: h, channels: 3 } })
    .webp({ quality, smartSubsample: true })
    .toFile(`${OUT}/${name}.webp`);

function dilate(mask, w, h, r) {
  const out = new Uint8Array(mask.length);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const X = x + dx, Y = y + dy;
          if (dx * dx + dy * dy <= r * r && X >= 0 && Y >= 0 && X < w && Y < h) out[Y * w + X] = 1;
        }
    }
  return out;
}

// Harmonic fill: every masked pixel relaxes to the mean of its neighbours.
function inpaint({ px, w, h }, mask, iterations) {
  const idx = [];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (mask[y * w + x]) idx.push(y * w + x);
  for (const i of idx) {
    let j = i;
    while (j >= w && mask[j]) j -= w;
    for (let c = 0; c < 3; c++) px[i * 3 + c] = px[j * 3 + c];
  }
  for (let n = 0; n < iterations; n++)
    for (const i of idx)
      for (let k = i * 3; k < i * 3 + 3; k++)
        px[k] += 1.8 * ((px[k - 3] + px[k + 3] + px[k - w * 3] + px[k + w * 3]) / 4 - px[k]);
  for (const i of idx) {
    const g = (Math.random() - 0.5) * 5;
    for (let c = 0; c < 3; c++) px[i * 3 + c] += g;
  }
}

async function hero() {
  const img = await load("hero");
  const { px, w, h } = img;
  const orig = px.slice();
  const coins = [[403, 185], [577, 132], [765, 108], [951, 151], [1118, 222], [1287, 303], [1464, 380]];
  const mask = new Uint8Array(w * h);
  for (const [cx, cy] of coins)
    for (let y = cy - 58; y <= cy + 58; y++)
      for (let x = cx - 58; x <= cx + 58; x++) {
        const k = (y * w + x) * 3;
        if (orig[k + 2] - orig[k + 1] < 120 && !(y > 424 && x > 1494)) mask[y * w + x] = 1;
      }
  // Dotted flight line: faint light specks close to the coin path.
  const knots = [[322, 222], ...coins, [1580, 446]];
  const specks = new Uint8Array(w * h);
  for (let i = 0; i < knots.length - 1; i++)
    for (let t = 0; t <= 1; t += 0.002) {
      const x = Math.round(knots[i][0] + (knots[i + 1][0] - knots[i][0]) * t);
      const y = Math.round(knots[i][1] + (knots[i + 1][1] - knots[i][1]) * t);
      if (x <= 341 || y > 430) continue;
      for (let dy = -24; dy <= 16; dy++) {
        const k = (y + dy) * w + x;
        const local = (orig[(k - w * 6) * 3 + 1] + orig[(k + w * 6) * 3 + 1]) / 2;
        if (orig[k * 3 + 1] > local + 9) specks[k] = 1;
      }
    }
  // Leftovers of the same line on the door, beside it, and at the bowl's rim.
  for (const [from, to] of [[272, 314], [326, 341]]) for (let x = from; x <= to; x++) for (let dy = -4; dy <= 4; dy++) specks[(Math.round(246 - (x - 272) * 0.49) + dy) * w + x] = 1;
  const all = dilate(mask, w, h, 8);
  const spots = dilate(specks, w, h, 3);
  for (let i = 0; i < all.length; i++) if (spots[i]) all[i] = 1;
  inpaint(img, all, 500);
  // The rim runs level here, so bridge each row across the last speck.
  for (let y = 430; y < 456; y++)
    for (let x = 1538; x < 1568; x++)
      for (let c = 0; c < 3; c++) {
        const a = px[(y * w + 1536) * 3 + c], b = px[(y * w + 1569) * 3 + c];
        px[(y * w + x) * 3 + c] = a + ((b - a) * (x - 1536)) / 33 + (Math.random() - 0.5) * 3;
      }
  await save(px, w, h, "hero-plate", 92);

  // The vault wheel turns on the page. Left half: the door without spokes, its
  // shadows kept. Right half: a matte of the turning metal.
  const spokes = [[242.5, 288], [217, 308], [275, 304], [296, 369], [275, 435], [218, 441], [195, 376]];
  const draw = async (width, disc, blur) => {
    const lines = spokes.map(([x, y]) => `<path d="M251 371L${x} ${y}" stroke-width="${width}"/>`).join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" fill="#fff" stroke="#fff" stroke-linecap="round"><rect width="${w}" height="${h}" fill="#000" stroke="none"/>${lines}${disc}</svg>`;
    const { data, info } = await sharp(Buffer.from(svg)).blur(blur).toColourspace("b-w").removeAlpha().raw().toBuffer({ resolveWithObject: true });
    return data.filter((_, i) => i % info.channels === 0);
  };
  const matte = await draw(9.5, '<ellipse cx="251" cy="371.4" rx="29.6" ry="46.8" stroke="none"/>', 0.6);
  const holes = await draw(15, "", 0.3);
  inpaint(img, Uint8Array.from(holes, (v) => (v > 100 ? 1 : 0)), 700);
  const D = { x: 170, y: 256, w: 160, h: 230 };
  const door = Buffer.alloc(D.w * 2 * D.h * 3);
  for (let y = 0; y < D.h; y++)
    for (let x = 0; x < D.w; x++) {
      const from = (y + D.y) * w + x + D.x, to = (y * D.w * 2 + x) * 3;
      for (let c = 0; c < 3; c++) {
        door[to + c] = Math.max(0, Math.min(255, px[from * 3 + c]));
        door[to + D.w * 3 + c] = matte[from];
      }
    }
  await sharp(door, { raw: { width: D.w * 2, height: D.h, channels: 3 } }).webp({ quality: 95 }).toFile(`${OUT}/hero-door.webp`);
}

async function clock() {
  const img = await load("clock");
  const { px, w, h } = img;
  await save(px.slice(), w, h, "clock");
  const mask = new Uint8Array(w * h);
  for (let y = 440; y < 490; y++)
    for (let x = 346; x < 532; x++) {
      const k = (y * w + x) * 3;
      if (px[k] + px[k + 1] + px[k + 2] < 560) mask[y * w + x] = 1;
    }
  inpaint(img, dilate(mask, w, h, 8), 600);
  // The hand's reflection: rows are horizontal streaks, so bridge each row.
  for (let y = 546; y < 616; y++)
    for (let c = 0; c < 3; c++) {
      const avg = (from) => {
        let s = 0;
        for (let i = 0; i < 14; i++) s += px[(y * w + from + i) * 3 + c];
        return s / 14;
      };
      const a = avg(333), b = avg(534);
      for (let x = 347; x < 534; x++)
        px[(y * w + x) * 3 + c] = a + ((b - a) * (x - 347)) / 187 + (Math.random() - 0.5) * 4;
    }
  await save(px, w, h, "clock-plate", 92);
}

async function grain() {
  const n = 220, buf = Buffer.alloc(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const v = Math.random(), light = v > 0.5;
    buf[i * 4] = buf[i * 4 + 1] = light ? 150 : 4;
    buf[i * 4 + 2] = light ? 255 : 40;
    buf[i * 4 + 3] = Math.round(Math.abs(v - 0.5) * 88);
  }
  await sharp(buf, { raw: { width: n, height: n, channels: 4 } }).png({ palette: true, colours: 64 }).toFile(`${OUT}/grain.png`);
}

const plain = (name) => sharp(`${SRC}/${name}.png`).webp({ quality: 90 }).toFile(`${OUT}/${name}.webp`);
await Promise.all([hero(), clock(), grain(), plain("path"), plain("wave"), plain("foot")]);
