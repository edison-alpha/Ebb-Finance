import { chromium } from "playwright-core";
const out = process.argv[2]; const b = await chromium.launch({ channel: "chrome" });
await Promise.all([["desk", 1360, 900], ["phone", 390, 844], ["short", 1280, 620]].map(async ([n, width, height]) => {
  const p = await (await b.newContext({ viewport: { width, height } })).newPage();
  p.on("pageerror", (e) => console.log(n, "ERR", String(e).slice(0, 200)));
  await p.goto("http://localhost:4000/exit", { waitUntil: "domcontentloaded" });
  await p.getByRole("button", { name: /^Fund: / }).click({ timeout: 40000 });
  const d = p.getByRole("dialog"); await p.waitForTimeout(2500);
  const box = await d.boundingBox(); const ul = d.locator("ul");
  console.log(n, "dialog", Math.round(box.width), "x", Math.round(box.height), await ul.evaluate((e) => `list ${e.clientHeight} of ${e.scrollHeight}, rows ${e.children.length}`), "dialog scrolls:", await d.evaluate((e) => e.scrollHeight > e.clientHeight + 1));
  await p.screenshot({ path: `${out}/picker-${n}.png` });
  await ul.hover(); await p.mouse.wheel(0, 2000); await p.waitForTimeout(400);
  console.log(n, "scrolled to", await ul.evaluate((e) => e.scrollTop), "search visible:", await d.getByRole("searchbox").isVisible());
}));
await b.close();
