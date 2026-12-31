// Clicks through the whole app in a real browser, against testnet. Web and API have to be running.
// Usage: node scripts/check-app.mjs [folder for screenshots]. EBB_ONLY=trade,live runs only those visitors.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { StrKey } from "@stellar/stellar-sdk";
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
  // Circle answers 404 until it has seen a payment, and the app then asks again. GitHub does until the robot's first run.
  page.on("console", (m) => m.type() === "error" && !m.text().includes("ERR_INTERNET_DISCONNECTED") && !(/circle\.com|robot\/runs\.json/.test(m.location().url) && m.text().includes("404")) && errors.push(`${m.text()} ${m.location().url}`));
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
/** What Home says once a new account has its shares. BENJI is always worth $1. */
const { funds } = JSON.parse(readFileSync(new URL("../../../packages/sdk/src/deployment.json", import.meta.url), "utf8"));
const everything = "You hold $250,000";

/** Opens an account without a wallet. */
async function instant(page, button) {
  await button("Connect wallet").first().click();
  await page.getByRole("dialog").getByRole("button", { name: /^Instant account/ }).click(long);
}

/** The address of our first test payout. Nobody's. */
const THERE = "0xd6ae3981267d8bc76abb8c5658ac33a8ac7ea196";

/** Sells and has the money paid out on another network, with one confirmation. */
async function sellAway(page, button, shot, name) {
  await button("Receive USDC on Stellar").click(long);
  await shot("2-receive-on");
  await page.getByRole("dialog").getByRole("button", { name: new RegExp(`^${name}`) }).click();
  await button(`Receive USDC on ${name}`).waitFor(long);
  await button(`Enter your ${name} address`).waitFor(long);
  await page.getByLabel(`Your address on ${name}`).fill("0x1234");
  await page.getByText(`That is not an address on ${name}`).waitFor(long);
  if (await button("Review sale").isEnabled()) errors.push("a sale can go to an address that does not exist");
  await page.getByLabel(`Your address on ${name}`).fill(THERE);
  await page.getByText(/Circle delivers it for 0\.\d\d USDC at most/).waitFor(long);
  await shot("2-sell-away");
  await button("Review sale").click(long);
  await page.getByText("Circle’s delivery, at most").waitFor(long);
  await shot("2-review-away");
  // The other visitors here take the same buyers. Whoever comes second is asked to look at the price again.
  const travels = page.getByText(`On its way to ${name}`);
  for (let tries = 0; tries < 4; tries++) {
    await button("Sell and send").click(long);
    await travels.or(button("Get a new price")).first().waitFor(long);
    if (await travels.isVisible()) break;
    await button("Get a new price").click();
  }
  await travels.waitFor(long);
  await shot("2-travels");
  await page.getByText(`Arrived on ${name}`, { exact: true }).waitFor({ timeout: 90_000 });
  await shot("2-arrived");
  say(`sold and paid out on ${name} with one signature`);
}

/** A payment to another network has no limit of its own: 20,000 can be reviewed as it is. */
async function large(page, button, shot, go) {
  await go("/exit?amount=20000");
  await button("Receive USDC on Stellar").click(long);
  await page.getByRole("dialog").getByRole("button", { name: /^Base/ }).click();
  await page.getByLabel("Your address on Base").fill(THERE);
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent === "Review sale" && !b.disabled), null, long);
  await shot("2-large-away");
  say("20,000 can be sent to another network");
}

/** Sends 2 USDC on from a finished sale and waits until Circle has delivered it. */
async function sendOn(page, button, shot) {
  await button("Send it to another network").click(long);
  // The address used last is still there, and so is its network.
  await page.getByRole("radio", { name: "Arbitrum", checked: true }).waitFor({ ...long, state: "attached" });
  await page.getByRole("dialog").getByText("Base", { exact: true }).click();
  await page.getByLabel("Your address on Base").waitFor(long);
  if ((await page.getByLabel("Your address on Base").inputValue()) !== THERE) errors.push("the last address is forgotten");
  await page.getByLabel("You send", { exact: true }).fill("2");
  await shot("2-send-form");
  await button("Send 2.00 USDC").click(long);
  await page.getByText("Arrived on Base", { exact: true }).waitFor({ timeout: 90_000 });
  await button("Done").click();
  // Back at the sale, which now shows the payment too.
  await page.getByText(/^1\.\d\d USDC arrived on Base$/).waitFor(long);
  await page.getByText("In your wallet. Nothing to repay.").waitFor(long);
  await shot("2-send-back");
  say("2 USDC sent on to Base");
}

/** Picks in the settings how long the order stays open. */
async function openFor(page, button, days) {
  await button("Trade settings").click(long);
  await page.getByRole("group", { name: "Order stays open for" }).getByRole("button", { name: days, exact: true }).click(long);
  await page.keyboard.press("Escape");
  await page.locator("#trade-settings").waitFor({ state: "detached" });
  await button(`stays open for ${days}`).waitFor(long);
}

/** Places a buy order for 1,000 USDC. */
async function buyOrder(page, button, days) {
  await page.getByLabel("You spend").fill("1000");
  await button("Ask for a discount").or(page.getByText("Ask for a discount")).first().click(long);
  await openFor(page, button, days);
  await button("Review order").click(long);
  await page.getByRole("dialog").getByText("You spend, at most").waitFor(long);
  await button("Place buy order").click(long);
  await page.getByText(/^Your order for .* USDC is open/).waitFor(long);
}

async function trade({ page, shot, button, go }) {
  await go("/home");
  await instant(page, button);
  await page.getByText("Setting up your account").first().waitFor();
  await page.getByText(/^Your test account is ready\./).waitFor(long);
  await shot("1-opening");
  await page.getByText(everything).first().waitFor(long);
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
  await menu.getByRole("button", { name: "Refill" }).click();
  await menu.getByText("Refilled").waitFor(long);
  say("account menu copies and refills");

  await large(page, button, shot, go);
  await go("/exit?amount=9000");
  await sellAway(page, button, shot, "Arbitrum");
  await page.getByRole("link", { name: "See the receipt of the sale" }).click();
  await page.getByText(/USDC arrived on Arbitrum$/).waitFor(long);
  await shot("3-receipt-away");

  await go("/exit?amount=10000");
  await button("Trade settings").click();
  await shot("2-settings");
  // A press anywhere else closes it too.
  await page.getByText("You receive", { exact: true }).click({ position: { x: 4, y: 4 } });
  await page.locator("#trade-settings").waitFor({ state: "detached" });
  await button("Review sale").click(long);
  await button("Confirm sale").click(long);
  say("10,000 BENJI sold");
  await sendOn(page, button, shot);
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
  await button("Send USDC").click(long);
  await page.getByText("Enter an amount").waitFor(long);
  await shot("4-send-from-home");
  await button("Close").click();
  say("sending from the balance opens");

  await go("/claims");
  await page.getByText("From your sales").waitFor(long);
  await button(/USDC to Arbitrum. Arrived/).first().waitFor(long);
  await button(/USDC to Base. Arrived/).first().click(long);
  await page.getByText("Arrived on Base", { exact: true }).waitFor(long);
  await button("Close").click();
  await button("Type: All types").click();
  await page.getByRole("group", { name: "Type" }).getByRole("button", { name: "Sent" }).click();
  await shot("5-activity");
  say("both payments are in Activity");

  await phone(page, shot, go, ["/claims"]);
}

/** A third visitor turns the form around and leaves a sell order. */
async function turning({ page, shot, button, go }) {
  await go("/home");
  await instant(page, button);
  await page.getByText(everything).first().waitFor(long);
  // The amount survives a turn to the other side and back, and so does the keyboard's place.
  await go("/exit?amount=1234");
  await button("Switch to buying").click(long);
  await page.waitForURL("**/earn");
  if ((await page.getByLabel("You spend").inputValue()).replace(",", "") !== "1234") errors.push("the amount is lost when the form turns");
  if (!(await button("Switch to selling").evaluate((el) => el === document.activeElement))) errors.push("the focus is lost when the form turns");
  await page.getByRole("group", { name: "Sell or buy" }).getByRole("button", { name: "Sell" }).click();
  await page.waitForURL("**/exit");
  await page.getByLabel("You sell").fill("100000");
  await page.getByText("Full price", { exact: true }).click(long);
  await button(/^(Mon|Tue|Wed|Thu|Fri) \d\d:\d\d$/).waitFor(long);
  await shot("5-sell-choice");
  await button("Never, I’ll wait").click(long);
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

/** A fourth visitor finds no buyer for all of it, and the fund pays for the rest without them. */
async function toTheFund({ page, shot, button, go }) {
  await go("/home");
  await instant(page, button);
  await page.getByText(everything).first().waitFor(long);
  await go("/exit?amount=100000");
  await page.getByText("Full price", { exact: true }).click(long);
  await button("In 2 minutes").click(long);
  await button("Review order").click(long);
  await page.getByRole("dialog").getByText("The fund pays in 2 minutes, no fee").waitFor(long);
  await shot("9-review-fund");
  await button("Place sell order").click(long);
  await page.getByText("If nobody comes, the fund pays for it at").waitFor(long);
  await button("Done").click();
  await page.getByText(/^Fund pays in \d:\d\d$/).last().waitFor(long);
  await shot("9-waiting-fund");
  say("an order that ends at the fund is open");
  await go("/claims");
  await page.getByText("Paid by the fund").first().waitFor({ timeout: 240_000 });
  await shot("9-paid-by-fund");
  await page.getByRole("link", { name: /Paid by the fund/ }).first().click();
  await page.getByText("No buyer took these shares, so the fund paid for them.").waitFor(long);
  await shot("9-receipt-fund");
  say("the fund paid for the rest, without another signature");
}

/** A second visitor trades another fund, and types more than they hold on the way. */
async function otherFund({ page, shot, button, go }) {
  await go("/home");
  await instant(page, button);
  await page.getByText(everything).first().waitFor(long);
  await page.getByRole("region", { name: "Funds" }).getByRole("button", { name: /^CETES/ }).click();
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
  await page.locator("#account-menu").getByRole("button", { name: "Disconnect" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Disconnect" }).click();
  await page.getByRole("button", { name: "Connect", exact: true }).waitFor(long);
  say("disconnected from the menu");
}

async function safety({ page, shot, button, go }) {
  await go("/proof");
  for (let i = 0; i < 7; i++) {
    await button("Try this bad sale").click(long);
    await page.getByText(`${i + 1} of 7`).waitFor(long);
    if (i === 0) await shot("6-refused");
    if (i < 6) await button("Spoil another line").click();
  }
  await page.getByText("Still sold").waitFor(long);
  await shot("6-still-sold");
  say("six bad sales refused, and one sold past a frozen buyer");
  await page.getByText("3 of 3 signed USTRY").waitFor(long);
  await page.getByText(/^code [0-9a-f]{4}…[0-9a-f]{4}$/).first().waitFor(long);
  await page.getByText("Our server is up").waitFor(long);
  await page.getByText(/Its reserve holds [\d,]+ USDC/).first().waitFor(long);
  await button("Copy the ebb_book address").click();
  await page.getByRole("button", { name: "ebb_book address copied" }).waitFor();
  await shot("6-proof");
  say("contracts, price signers and server read");
}

/** A loan from the page's own test account, until it goes bad and is liquidated. No wallet. */
async function lending({ page, shot, button, go }) {
  await go("/lenders");
  await page.getByText("Selling 10,000 BENJI shares right now would bring").waitFor(long);
  await page.getByText("100%", { exact: true }).last().waitFor(long);
  await page.getByText("All 10,000 shares have a buyer within 1% off.").waitFor(long);
  await shot("12-lenders");
  // More than anybody is bidding for, and then only at the full price.
  await button("1,000,000 shares").click();
  await page.getByText("Selling 1,000,000 BENJI shares right now would bring").waitFor(long);
  await page.getByText("with no buyer right now").waitFor(long);
  await page.getByText(/off on average/).waitFor(long);
  await page.getByText(/^Only [\d,]+ of 1,000,000 shares have a buyer within 1% off\..*Lend against at most [\d,]+ shares/).waitFor(long);
  await shot("12-lenders-million");
  await button("None").click();
  await page.getByText(/off on average/).waitFor({ state: "detached", ...long });
  await button("Borrow against 100 BENJI").click(long);
  await page.getByText("Within its limit", { exact: true }).waitFor({ timeout: 90_000 });
  if (await button("Liquidate it").isEnabled()) errors.push("a good loan can be liquidated");
  await shot("12-loan");
  // The loan has to survive a reload.
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByText("Over its limit", { exact: true }).waitFor({ timeout: 150_000 });
  await page.getByText(/^Without Ebb, this lender/).waitFor(long);
  await shot("12-loan-bad");
  await button("Liquidate it").click(long);
  await page.getByText(/^Sold 100 BENJI shares through Ebb\..*Bad debt: 0\.$/).waitFor(long);
  await shot("12-liquidated");
  await button("Try another loan").click();
  await button("Borrow against 100 BENJI").click(long);
  await page.getByText("Within its limit", { exact: true }).waitFor({ timeout: 90_000 });
  await button("Repay it").click(long);
  await page.getByText(/the 100 BENJI shares are yours again/).waitFor(long);
  say("a loan went bad and was liquidated, and another one repaid");
  await phone(page, shot, go, ["/lenders", "/proof"]);
}

/** The internet goes away and comes back, in the app and on the landing page. */
async function offline({ page, shot, button, go }) {
  await go("/home");
  const card = page.getByText("No internet connection");
  await page.context().setOffline(true);
  await card.waitFor(long);
  await page.waitForTimeout(900);
  await shot("13-offline");
  await button("Try now").click();
  await page.getByText("Looking…").waitFor(long);
  await button("Hide").click();
  await button("You are offline").click();
  await card.waitFor(long);
  await page.context().setOffline(false);
  await page.getByText("You are back online").waitFor(long);
  await shot("13-back");
  await page.getByText("You are back online").waitFor({ state: "detached", ...long });
  await page.goto(WEB, { waitUntil: "load" });
  await page.waitForTimeout(1_500);
  await page.context().setOffline(true);
  await card.waitFor(long);
  await page.context().setOffline(false);
  await page.getByText("You are back online").waitFor(long);
  say("the app says when the internet is away, and when it is back");
}

/** A server of the network still answers with what was true before the last transaction. The app must not believe it. */
async function lagging({ page, button, go }) {
  const { tokens } = JSON.parse(readFileSync(join(import.meta.dirname, "../../../packages/sdk/src/deployment.json"), "utf8"));
  const about = { balance: tokens.usdc, book: tokens.main };
  const old = {};
  const lag = { balance: 0, book: 0 };
  await page.route("https://soroban-testnet.stellar.org/**", async (r) => {
    const ask = r.request().postDataJSON();
    const tx = ask?.method === "simulateTransaction" && Buffer.from(ask.params.transaction, "base64");
    const kind = tx && Object.keys(about).find((k) => tx.includes(k) && tx.includes(Buffer.from(StrKey.decodeContract(about[k]))));
    if (!kind) return r.continue();
    if (lag[kind] > 0 && old[kind]) {
      lag[kind]--;
      return r.fulfill({ contentType: "application/json", body: JSON.stringify({ ...old[kind], id: ask.id }) });
    }
    const response = await r.fetch();
    old[kind] = await response.json();
    return r.fulfill({ response, json: old[kind] });
  });
  await go("/home");
  await instant(page, button);
  await page.getByText(everything).first().waitFor(long);
  await go("/exit?amount=6000");
  await button("Review sale").click(long);
  await button("Confirm sale").waitFor(long);
  lag.balance = 2;
  await button("Confirm sale").click(long);
  await button("Send it to another network").click(long);
  await page.getByLabel("You send", { exact: true }).waitFor(long);
  const balance = await page.getByRole("dialog").getByText(/^Balance [\d,.]+$/).innerText();
  if (balance === "Balance 50,000.00") errors.push("the send window shows the balance from before the sale");
  await go("/exit?amount=20000");
  await page.getByText("Full price", { exact: true }).click(long);
  await button("Review order").click(long);
  await button("Place sell order").click(long);
  await button("Done").click(long);
  const mine = page.getByRole("listitem").filter({ hasText: /^Sell .* BENJI/ });
  await mine.waitFor(long);
  lag.book = 1;
  await mine.getByRole("button", { name: "Cancel" }).click(long);
  await page.getByText("Order cancelled.").waitFor(long);
  if (await mine.count()) errors.push("a cancelled order is still on the list");
  await page.unrouteAll({ behavior: "ignoreErrors" });
  say(`sold while the network lags, then: ${balance}. The cancelled order left the list`);
}

/** The real fund's line, and what it does when it cannot be read. */
async function live({ page, shot, button, go }) {
  await page.route("**/api/orders", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ sellers: [], buyers: [], couldSwap: 0, recent: { sellers: 0, met: 0 }, readAt: Date.now() }) }));
  await go("/live");
  await page.getByText("Nobody at this moment.").first().waitFor(long);
  await shot("8-live-empty");
  await page.unroute("**/api/orders");
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByText(/could (change hands|swap) this minute|had a buyer waiting too\.$/).first().waitFor(long);
  for (const size of ["Up to $1,000", "Any size", "Up to $10,000"]) await page.getByRole("button", { name: size, exact: true }).click();
  await page.getByText("Sold completely: 38").waitFor(long);
  await shot("8-live");
  await go("/home");
  await page.getByText(/(Right now .* waiting to leave|In the last five days, .* to leave|everyone who was waiting for) BENJI/).waitFor(long);
  await page.getByRole("link", { name: "See who is waiting" }).click();
  await page.waitForURL("**/live");
  say("the real BENJI line is read");
  await phone(page, shot, go, ["/live", "/proof"]);
}

/** The list of every fund, and the page behind each row. */
async function everyFund({ page, shot, go }) {
  await go("/funds");
  const rows = page.getByRole("region", { name: "All funds" }).getByRole("listitem");
  await rows.first().waitFor(long);
  await page.waitForFunction(() => /[1-9]\d*(\.\d)?K/.test(document.querySelector("section[aria-label='All funds'] li")?.textContent ?? ""), null, long);
  const paths = await rows.getByRole("link").evaluateAll((all) => all.map((a) => a.getAttribute("href")));
  await shot("11-funds");
  const text = await rows.allInnerTexts();
  for (const row of text) {
    if (/\d{4,}\.\d\d%/.test(row)) errors.push(`an impossible change in the price: ${row.replace(/\s+/g, " ")}`);
    if (/\$0(?![\d.])/.test(row)) errors.push(`nobody is buying ${row.split("\n")[0]}`);
  }
  await page.getByRole("searchbox", { name: "Search funds" }).fill("nothing like this");
  await page.getByRole("button", { name: "Show every fund" }).click(long);
  if ((await rows.count()) !== paths.length) errors.push("the search on Funds does not let go");
  for (const path of paths) {
    await go(path);
    await page.getByText(/^Full price of one share/).waitFor(long);
    await page.getByRole("heading", { name: /^Market price of the real/ }).waitFor(long);
    if (await page.getByText("We can’t read the real price").isVisible()) errors.push(`${path} has no real price`);
  }
  await shot("11-last-fund");
  say(`${paths.length} funds listed, and each has its page`);
  await phone(page, shot, go, ["/funds", paths.at(-1)]);
}

/** The real price of every fund, its chart, and what happens when it cannot be read. */
async function prices({ page, shot, go }) {
  await page.route("**/api/prices", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ funds: {}, readAt: Date.now() }) }));
  await go("/home");
  const real = (code) => page.getByRole("region", { name: `The real ${code}`, exact: true });
  await real("BENJI").getByText("We can’t read the real price of BENJI").waitFor(long);
  await page.unroute("**/api/prices");
  await real("BENJI").getByRole("button", { name: "Try again" }).click();
  await real("BENJI").getByText("$1.0000").first().waitFor(long);
  for (const code of ["USTBL", "USDY", "CETES", "TESOURO", "USTRY"]) {
    await page.getByRole("region", { name: "Funds" }).getByRole("button", { name: new RegExp(`^${code}`) }).click();
    await real(code).getByText(/^(Up|Down) [\d.]+% in 1 year(, in US dollars)?$/).waitFor(long);
    await page.waitForTimeout(300);
    await shot(`10-price-${code}`);
  }
  await real("USTRY").getByRole("button", { name: "1 month" }).click();
  await real("USTRY").getByText(/ in 1 month$/).waitFor(long);
  const day = real("USTRY").getByLabel("Day of the price");
  const before = await day.getAttribute("aria-valuetext");
  await day.press("ArrowLeft");
  if ((await day.getAttribute("aria-valuetext")) === before) errors.push("the price chart does not follow the keyboard");
  say("real prices read for every fund");
  await phone(page, shot, go, ["/home"]);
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

const only = process.env.EBB_ONLY?.split(",");
await Promise.all([trade, otherFund, turning, toTheFund, lagging, safety, lending, offline, live, everyFund, prices].filter((job) => !only || only.includes(job.name)).map(visit));
await browser.close();
console.log(errors.length ? `\nProblems:\n${[...new Set(errors)].join("\n")}` : "\nNo problems.");
process.exitCode = errors.length ? 1 : 0;
