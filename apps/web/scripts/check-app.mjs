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
  const page = await (await browser.newContext({ viewport: { width: 1360, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] })).newPage();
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
  await page.getByText("1,250,000").first().waitFor(long);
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

/** A second visitor trades another fund, and types more than they hold on the way. */
async function otherFund({ page, shot, button, go }) {
  await go("/home");
  await button("Open demo account").first().click();
  await page.getByText("1,250,000").first().waitFor(long);
  await page.getByRole("region", { name: "Funds" }).getByRole("button", { name: /^CRF/ }).click();
  await page.getByText("Who is buying CRF").waitFor(long);
  await shot("7-home-crf");
  await go("/exit?amount=2799978");
  await page.getByText("You hold 250,000 CRF").first().waitFor(long);
  await page.getByText("Who would buy your CRF").waitFor(long);
  await shot("7-too-much");
  await page.getByLabel("You sell").fill("");
  await page.getByText("Enter an amount to see what each of them takes.").waitFor(long);
  await page.getByLabel("You sell").fill("5000");
  await button("Review sale").click(long);
  await button("Confirm sale").click(long);
  await page.getByRole("dialog").getByText("In your wallet.").waitFor(long);
  await button("Take a return ticket").click();
  await page.getByText("You are in line to buy back").or(page.getByText("You bought back")).waitFor(long);
  say("5,000 CRF sold");
  await go("/earn");
  await page.getByText("Buy CRF with").first().waitFor(long);
  await button("Bring a test seller").first().click(long);
  await page.getByText(/^Done\..* CRF for/).waitFor(long);
  await button("Cash in").first().click(long);
  await page.getByText("Cashed in").first().waitFor(long);
  await shot("7-crf-cashed-in");
  say("CRF bought back and cashed in");
  await button(/^Fund: CRF/).click();
  await shot("7-picker");
  await page.getByRole("menuitemradio", { name: /^TRF/ }).click();
  await page.getByText("The line for TRF right now").waitFor(long);
  say("fund changed to TRF");
}

async function safety({ page, shot, button, go }) {
  await go("/proof");
  for (let i = 0; i < 6; i++) {
    await button("Try this bad sale").click(long);
    await page.getByText(`${i + 1} of 6`).waitFor(long);
    if (i === 0) await shot("6-refused");
    if (i < 5) await button("Spoil another line").click();
  }
  say("six bad sales refused");
  await page.getByText("3 of 3 test keys signed").waitFor(long);
  await page.getByText("code fc52…581e").waitFor(long);
  await page.getByText("Our server is up").waitFor(long);
  await button("Copy the ebb_book address").click();
  await page.getByRole("button", { name: "ebb_book address copied" }).waitFor();
  await shot("6-proof");
  say("contracts, price signers and server read");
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

await Promise.all([visit(trade), visit(otherFund), visit(safety)]);
await browser.close();
console.log(errors.length ? `\nProblems:\n${[...new Set(errors)].join("\n")}` : "\nNo problems.");
process.exitCode = errors.length ? 1 : 0;
