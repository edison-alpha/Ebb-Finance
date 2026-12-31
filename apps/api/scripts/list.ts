// Adds every fund that is in `demoLines` but not on testnet yet. Everything that is there already stays as it is.
// Needs the keys in .env: npm run list -w @ebb/api. Then restart the API, which puts the first buyers in line.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { demoLines, type Deployment, Ebb, EbbError, keySigner } from "@ebb/sdk";
import { keyOf, navKeys, navSigner } from "../src/keys.ts";
import { OFFICE_HOURS } from "../src/nav.ts";
import { firstPrice, makeToken } from "./funds.ts";

const file = join(import.meta.dirname, "../../../packages/sdk/src/deployment.json");
const at: Deployment = JSON.parse(readFileSync(file, "utf8"));
const ebb = new Ebb(at);
const admin = keySigner(keyOf("admin").secret(), at.network.passphrase);
const { book, funds } = at.contracts;
const wanted = process.argv.slice(2);
const missing = Object.keys(demoLines).filter((code) => !at.funds.some((f) => f.code === code) && (!wanted.length || wanted.includes(code)));

/** The API that is running uses the same admin account, so now and then one of the two comes too late. Every step may be repeated. */
async function insist<T>(job: () => Promise<T>): Promise<T> {
  for (let tries = 1; ; tries++) {
    try {
      return await job();
    } catch (e) {
      // A contract that refuses will refuse again.
      if (tries === 6 || (e instanceof EbbError && e.code !== undefined)) throw e;
      await new Promise((r) => setTimeout(r, 1_500 * tries));
    }
  }
}

// Each has a maker of its own, so they do not wait for each other.
const made = await Promise.all(missing.map(async (code) => ({ code, maker: await makeToken(ebb, code, funds) })));
console.log(`- ${made.length} tokens are made`);
for (const { code, maker } of made) {
  const fund = maker.token;
  await insist(() => ebb.act("guard", "add_fund", { fund, signers: navKeys().map(navSigner), hours: OFFICE_HOURS }, admin));
  await insist(() => firstPrice(ebb, code, maker));
  await insist(() => ebb.act("book", "add_fund", { fund, door: funds }, admin));
  // From here on every new account gets shares of it, so this comes after all that can go wrong.
  await insist(() => ebb.act("funds", "add_fund", { fund }, admin));
  at.funds.push({ code, name: demoLines[code].name, token: fund });
  writeFileSync(file, `${JSON.stringify(at, null, 2)}\n`);
  await insist(() => ebb.act("funds", "set_holder", { fund, who: book, allowed: true }, admin));
  console.log(`- ${code} is at ${fund}`);
}
