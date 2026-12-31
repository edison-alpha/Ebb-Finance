// Takes the still pictures of the coin scenes from the running page, so the
// coins look the same before and after the scene loads.
// Run `npm run dev` first, then `node scripts/stills.mjs`.
import { chromium } from "playwright-core";
import sharp from "sharp";

const STILLS = [
  { name: "hero", width: 1792, height: 768 },
  { name: "coins", width: 1024, height: 1024 },
];

const browser = await chromium.launch({ channel: "chrome" });
await Promise.all(
  STILLS.map(async ({ name, width, height }) => {
    const page = await browser.newPage({ viewport: { width: 1792, height: 1000 }, deviceScaleFactor: 2 });
    // Without this the canvas reads back empty between frames.
    await page.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, options) {
        return getContext.call(this, type, type.startsWith("webgl") ? { ...options, preserveDrawingBuffer: true } : options);
      };
    });
    await page.goto(process.argv[2] ?? "http://localhost:4000", { waitUntil: "load", timeout: 60_000 });
    const still = page.locator(`img[src="/art/${name}.webp"]`);
    if (!(await still.count())) return console.warn(`${name}: not on this page, left as it was`);
    await still.scrollIntoViewIfNeeded();
    await page.waitForTimeout(9000); // the opening burst and the drop are over
    const { url, box } = await still.evaluate((img) => {
      const canvas = img.parentElement.querySelector("canvas");
      return { url: canvas.toDataURL("image/png"), box: [canvas.width, canvas.height] };
    });
    if (Math.abs(box[0] / box[1] - width / height) > 0.01) throw new Error(`${name}: the scene is ${box.join(" x ")}, not ${width} x ${height}`);
    await sharp(Buffer.from(url.split(",")[1], "base64"))
      .flatten({ background: "#02020c" })
      .resize(width, height)
      .webp({ quality: 92, smartSubsample: true })
      .toFile(`public/art/${name}.webp`);
  }),
);
await browser.close();
