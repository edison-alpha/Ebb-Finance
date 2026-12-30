// Clicks through the whole app in a real browser, against testnet. Web and API have to be running.
// Usage: node scripts/check-app.mjs [folder for screenshots]
import { join } from "node:path";
import { chromium } from "playwright-core";

const WEB = process.env.EBB_WEB ?? "http://localhost:4000";
const shots = process.argv[2];
const browser = await chromium.launch({ channel: "chrome" });
const errors = [];

const start = performance.now();
const say = (text) => console.log(`${((performance.now() - start) / 1000).toFixed(1).padStart(5)} s  ${text}`);

/** One visitor with a browser of their own. */
async function visit(job) {
  const page = await (await browser.newContext({ viewport: { width: 1360, height: 900 } })).newPage();
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  const shot = (name) => shots && page.screenshot({ path: join(shots, `${name}.png`), fullPage: true });
  const button = (name) => page.getByRole("button", { name, exact: false });
  /** The account button only gets its name once the page can react to clicks. */
  const go = async (path) => {
    await page.goto(WEB + path, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /^(Connect|Demo)/ }).and(page.locator(":enabled")).first().waitFor();
  };
  try {
    await job({ page, shot, button, go });
  } catch (e) {
    await shot(`failed-${job.name}`);
    errors.push(`${job.name}: ${String(e).slice(0, 600)}`);
  }
}
const long = { timeout: 45_000 };

async function trade({ page, shot, button, go }) {
  await go("/home");
  await button("Open demo account").first().click();
  await page.getByText("Setting up your account").first().waitFor();
  await shot("1-opening");
  await page.getByText("250,000 LXF").first().waitFor(long);
  say("demo account opened");

  await go("/exit?amount=10000");
  await button("Review sale").click(long);
  await button("Confirm sale").click(long);
  await page.getByRole("dialog").getByText("In your wallet.").waitFor(long);
  await shot("2-sold");
  say("10,000 LXF sold");
  await button("Take a return ticket").click();
  await page.getByText("You are in line to buy back").or(page.getByText("You bought back")).waitFor(long);
  say("return ticket placed");
  await page.getByRole("link", { name: "See the receipt" }).click();
  await page.getByRole("heading", { name: /^Receipt #/ }).waitFor(long);
  await shot("3-receipt");
  say("receipt opened");

  await go("/earn");
  await button("Bring a test seller").first().click(long);
  await page.getByText(/^Done\./).waitFor(long);
  say("a test seller filled the ticket");
  await button("Cash in").first().click(long);
  await page.getByText("Cashed in").first().waitFor(long);
  await shot("4-cashed-in");
  say("shares cashed in");

  await go("/claims");
  await page.getByText("From your sales").waitFor(long);
  await shot("5-activity");

  await phone(page, shot, go);
}

async function safety({ page, shot, button, go }) {
  await go("/proof");
  for (let i = 0; i < 6; i++) {
    await button("Try it").first().click(long);
    await page.getByText("Stopped.").nth(i).waitFor(long);
  }
  await shot("6-rules");
  say("six bad sales refused");
  await button("Contracts").click();
  await page.getByText("One full run").waitFor();
  await shot("7-contracts");
}

async function phone(page, shot, go) {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["/home", "/exit", "/earn", "/claims", "/proof#contracts"]) {
    await go(path);
    await page.waitForTimeout(700);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (over > 0) errors.push(`${path} is ${over} px too wide on a phone`);
    await shot(`phone${path.replace(/\W/g, "-")}`);
  }
  say("phone widths checked");
}

await Promise.all([visit(trade), visit(safety)]);
await browser.close();
console.log(errors.length ? `\nProblems:\n${[...new Set(errors)].join("\n")}` : "\nNo problems.");
process.exitCode = errors.length ? 1 : 0;
