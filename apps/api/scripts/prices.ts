// Brings the price of every fund on testnet to the real one at once, however far away it is.
// The server does this by itself in small parts. Needs the price keys in .env: npm run prices -w @ebb/api
import deployment from "@ebb/sdk/deployment.json" with { type: "json" };
import { type Deployment, Ebb, keySigner, newSecret, toUnits } from "@ebb/sdk";
import { navKeys } from "../src/keys.ts";
import { movePrice } from "../src/nav.ts";
import { realPrice } from "../src/sources.ts";

const ebb = new Ebb(deployment as Deployment);
const keys = navKeys();
const only = process.argv.slice(2);

const done = await Promise.allSettled(ebb.at.funds.filter((f) => !only.length || only.includes(f.code)).map(async ({ code }) => {
  const there = ebb.in(code);
  const target = toUnits(await realPrice(code));
  const last = await there.read<{ price: bigint; seq: bigint; as_of: bigint }>("guard", "nav", { fund: there.fund.token });
  if (last.price === target) return `${code} is at ${Number(target) / 1e7} already`;
  // Anybody may deliver a price, so each fund gets a courier of its own and they do not wait for each other.
  const courier = keySigner(newSecret(), ebb.at.network.passphrase);
  await ebb.giveXlm(courier.address);
  await movePrice(there, last, target, last.as_of, keys, courier, 500);
  return `${code} went from ${Number(last.price) / 1e7} to ${Number(target) / 1e7}`;
}));
for (const d of done) console.log(d.status === "fulfilled" ? d.value : d.reason);
if (done.some((d) => d.status === "rejected")) process.exitCode = 1;
