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
  // Circle answers 404 until it has seen a payment, and the app then asks again.
  page.on("console", (m) => m.type() === "error" && !(m.location().url.includes("circle.com") && m.text().includes("404")) && errors.push(`${m.text()} ${m.location().url}`));
  page.on("pageerror", (e) => errors.push(String(e)));
  const shot = (name) => shots && page.screenshot({ path: join(shots, `${name}.png`), fullPage: true });
  const button = (name) => page.getByRole("button", { name, exact: false });
  /** The account button only gets its name once the page can react to clicks. */
  const go = async (path) => {
    await page.goto(WEB + path, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /^(Connect|Account)/ }).and(page.locator(":enabled")).first().waitFor();
  };
  try {
    await job({ page, shot, button, go });
  } catch (e) {
    await shot(`failed-${job.name}`);
    errors.push(`${job.name}: ${String(e).slice(0, 600)}`);
  }
}
const long = { timeout: 45_000 };

/** Sends 2 USDC on to Base and waits until Circle has delivered it. */
async function sendToBase(page, button, shot) {
  await page.getByText("One step left: send it to Base.").waitFor(long);
  await page.getByText("Enter your Base address").waitFor(long);
  // The whole sale fits in one payment.
  await page.getByText(/^9,99\d\.\d\d$/).first().waitFor(long);
  await shot("2-base-empty");
  await page.getByLabel("Your address on Base").fill("0x1234");
  await page.getByText("That is not an address on Base").waitFor(long);
  // The address of our first test payout.
  await page.getByLabel("Your address on Base").fill("0xd6ae3981267d8bc76abb8c5658ac33a8ac7ea196");
  await page.getByLabel("From", { exact: true }).fill("2");
  await shot("2-base-form");
  await button("Send 2.00 USDC").click(long);
  await page.getByText("On its way to Base").waitFor(long);
  await shot("2-base-travels");
  await page.getByText("Arrived on Base", { exact: true }).waitFor({ timeout: 60_000 });
  await shot("2-base-arrived");
  await button("Done").click();
  // Back at the sale, which now shows the payment too.
  await page.getByText("2.00 USDC arrived on Base").waitFor(long);
  await page.getByText("In your wallet. Nothing to repay.").waitFor(long);
  await shot("2-base-back");
  await button("Send it to Base").click();
  await page.getByLabel("Your address on Base").waitFor(long);
  await button("Close").click();
  await page.getByText("2.00 USDC arrived on Base").waitFor(long);
  say("2 USDC arrived on Base");
}

/** Picks in the settings how long the order stays open. */
async function openFor(page, button, days) {
  await button("Trade settings").click(long);
  await page.getByRole("group", { name: "Order stays open for" }).getByRole("button", { name: days, exact: true }).click(long);
  await button("Done").click();
  await button(`stays open for ${days}`).waitFor(long);
}

/** Places a buy order for 1,000 USDC. */
async function buyOrder(page, button, days) {
  await page.getByLabel("You spend").fill("1000");
  await button("Ask for a discount").or(page.getByText("Ask for a discount")).first().click(long);
  await openFor(page, button, days);
  await button("Place buy order").click(long);
  await page.getByText(/^Your order for .* USDC is open/).waitFor(long);
}

async function trade({ page, shot, button, go }) {
  await go("/home");
  await button("Open account").first().click();
  await page.getByText("Setting up your account").first().waitFor();
  await shot("1-opening");
  await page.getByText("1,500,000").first().waitFor(long);
  say("account opened");

  // The account menu closes with Escape, copies, and can add money again.
  const menu = page.locator("#account-menu");
  const account = page.getByRole("button", { name: /^Account/ });
  await account.click();
  await shot("1-menu");
  await page.keyboard.press("Escape");
  await menu.waitFor({ state: "detached" });
  await account.click();
  await menu.getByRole("button", { name: "Copy address" }).click();
  await menu.getByText("Address copied").waitFor();
  await menu.getByRole("button", { name: "Refill balance" }).click();
  await menu.getByText("Balance refilled").waitFor(long);
  say("account menu copies and refills");

  await go("/exit?amount=10000");
  await button("Receive USDC on Stellar").click(long);
  await shot("2-receive-on");
  await button("USDC on Base").click();
  await button("Receive USDC on Base").waitFor(long);
  await shot("2-sell-to-base");
  await button("Trade settings").click();
  await shot("2-settings");
  await button("Close").click();
  await button("Review sale").click(long);
  await button("Confirm sale").click(long);
  say("10,000 BENJI sold");
  await sendToBase(page, button, shot);
  await page.getByRole("link", { name: "See the receipt" }).click();
  await page.getByRole("heading", { name: /^Receipt #/ }).waitFor(long);
  await shot("3-receipt");
  say("receipt opened");

  await go("/earn");
  await buyOrder(page, button, "30 days");
  await shot("4-buy-order");
  // A shorter order beside it must leave the first one its month.
  await buyOrder(page, button, "1 day");
  await page.getByText("Ends in 30.0 days").first().waitFor(long);
  await page.getByText("Ends in 1.0 day").first().waitFor(long);
  say("orders for 30 days and for 1 day placed");
  await button("Fill with a test account").first().click(long);
  await page.getByText(/^Done\./).waitFor(long);
  say("a test seller filled the order");
  await button("Redeem").first().click(long);
  await page.getByText("All redeemed").first().waitFor(long);
  await shot("4-redeemed");
  say("shares redeemed");

  await go("/home");
  await button("Send USDC to Base").click(long);
  await page.getByText("Enter an amount").waitFor(long);
  await shot("4-send-from-home");
  await button("Close").click();
  say("sending from the balance opens");

  await go("/claims");
  await page.getByText("From your sales").waitFor(long);
  await button(/USDC.*to Base.*Arrived/).first().click(long);
  await page.getByText("Arrived on Base", { exact: true }).waitFor(long);
  await button("Close").click();
  await button("Sent").first().click();
  await shot("5-activity");
  say("the payment to Base is in Activity");

  await phone(page, shot, go, ["/claims"]);
}

/** A third visitor turns the form around and leaves a sell order. */
async function turning({ page, shot, button, go }) {
  await go("/home");
  await button("Open account").first().click();
  await page.getByText("1,500,000").first().waitFor(long);
  // The amount survives a turn to the other side and back, and so does the keyboard's place.
  await go("/exit?amount=1234");
  await button("Switch to buying").click(long);
  await page.waitForURL("**/earn");
  if ((await page.getByLabel("You spend").inputValue()).replace(",", "") !== "1234") errors.push("the amount is lost when the form turns");
  if (!(await button("Switch to selling").evaluate((el) => el === document.activeElement))) errors.push("the focus is lost when the form turns");
  await page.getByRole("group", { name: "Sell or buy" }).getByRole("button", { name: "Sell" }).click();
  await page.waitForURL("**/exit");
  await page.getByLabel("You sell").fill("100000");
  await page.getByText("Wait for full price").click(long);
  await openFor(page, button, "30 days");
  await button("Review order").click(long);
  await page.getByRole("dialog").getByText("30 days").waitFor(long);
  await shot("5-sell-order");
  await button("Place sell order").click(long);
  await page.getByText("waits for a full-price buyer").waitFor(long);
  await button("Done").click();
  await page.getByText("Ends in 30.0 days").first().waitFor(long);
  const mine = page.getByRole("listitem").filter({ hasText: /^Sell .* BENJI/ });
  await mine.getByRole("button", { name: "Cancel" }).click(long);
  await mine.waitFor({ ...long, state: "detached" });
  say("sell order for 30 days placed and cancelled");
}

/** A second visitor trades another fund, and types more than they hold on the way. */
async function otherFund({ page, shot, button, go }) {
  await go("/home");
  await button("Open account").first().click();
  await page.getByText("1,500,000").first().waitFor(long);
  await page.getByRole("region", { name: "Pairs" }).getByRole("button", { name: /^CETES \/ USDC/ }).click();
  await page.getByText("Who is buying CETES").waitFor(long);
  await shot("7-home-crf");
  await go("/exit?amount=2799978");
  await page.getByText("You hold 250,000 CETES").first().waitFor(long);
  await page.getByText("Who is buying CETES").waitFor(long);
  await shot("7-too-much");
  await page.getByLabel("You sell").fill("");
  await button("Enter an amount").waitFor(long);
  await page.getByLabel("You sell").fill("5000");
  await page.getByText("Who buys your shares").click(long);
  await page.getByText("Total cost").waitFor(long);
  await shot("7-who-buys");
  await button("Review sale").click(long);
  await button("Confirm sale").click(long);
  await page.getByRole("dialog").getByText("In your wallet.").waitFor(long);
  await shot("7-sold");
  say("5,000 CETES sold");
  await go("/earn");
  await buyOrder(page, button, "7 days");
  await page.getByText("Buy CETES with").first().waitFor(long);
  await button("Fill with a test account").first().click(long);
  await page.getByText(/^Done\..* CETES for/).waitFor(long);
  await button("Redeem").first().click(long);
  await page.getByText("All redeemed").first().waitFor(long);
  await shot("7-cetes-redeemed");
  say("CETES bought and redeemed");
  await button(/^Fund: CETES/).click();
  await page.getByPlaceholder("Search by name or address").fill("nothing");
  await page.getByText("No fund here is called").waitFor(long);
  await page.getByPlaceholder("Search by name or address").fill("etherfuse");
  await shot("7-picker-search");
  await page.getByPlaceholder("Search by name or address").fill("");
  await shot("7-picker");
  await page.getByRole("dialog").getByRole("button", { name: /^USTRY/ }).click();
  await page.getByText("Who is buying USTRY").waitFor(long);
  say("fund changed to USTRY");

  await phone(page, shot, go, ["/home", "/exit", "/earn", "/proof#contracts"]);
  await page.getByRole("button", { name: /^Account/ }).click();
  await shot("phone-menu");
  await button("Disconnect").click();
  await page.getByRole("button", { name: "Connect", exact: true }).waitFor(long);
  say("disconnected from the menu");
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
  await page.getByText(/^code [0-9a-f]{4}…[0-9a-f]{4}$/).first().waitFor(long);
  await page.getByText("Our server is up").waitFor(long);
  await button("Copy the ebb_book address").click();
  await page.getByRole("button", { name: "ebb_book address copied" }).waitFor();
  await shot("6-proof");
  say("contracts, price signers and server read");
}

async function phone(page, shot, go, paths) {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of paths) {
    await go(path);
    await page.waitForTimeout(700);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (over > 0) errors.push(`${path} is ${over} px too wide on a phone`);
    await shot(`phone${path.replace(/\W/g, "-")}`);
  }
  say(`phone widths checked: ${paths.join(" ")}`);
}

await Promise.all([visit(trade), visit(otherFund), visit(turning), visit(safety)]);
await browser.close();
console.log(errors.length ? `\nProblems:\n${[...new Set(errors)].join("\n")}` : "\nNo problems.");
process.exitCode = errors.length ? 1 : 0;
