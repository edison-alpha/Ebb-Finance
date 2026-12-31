// Leaves proof on testnet: one full run of the product, and bad sales that the network itself refused.
// Writes the transactions to packages/sdk/src/story.json, which the safety page links to.
// `npm run story -- refused` keeps the run from last time and only sends the bad sales again.
// `npm run story -- lend` keeps all of that, and only runs a loan and a sale past a frozen buyer again.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import deployment from "@ebb/sdk/deployment.json" with { type: "json" };
import { type Attempt, attemptArgs, attempts, type Deployment, Ebb, keySigner, type Liquidation, newSecret, RefusedLate, sellPastFrozen, type Sent, toUnits } from "@ebb/sdk";
import { Address, Asset, Keypair, rpc, SorobanDataBuilder, scValToNative, TransactionBuilder, xdr } from "@stellar/stellar-sdk";
import { keyOf, navKeys, secretOf } from "../src/keys.ts";
import { labPrice } from "../src/nav.ts";
import { loanGoneBad } from "./loan.ts";

const ebb = new Ebb(deployment as Deployment);
const { chain } = ebb;
const { passphrase } = ebb.at.network;
const { book } = ebb.at.contracts;
const { main } = ebb.at.tokens;

type Refused = { kind: Attempt; code: number; tx: string };
type Story = { book: string; at: string; steps: { title: string; tx: string }[]; refused: Refused[]; /** A sale past a buyer the fund froze. */ passedOver?: string; /** A loan that went bad, and how it ended. */ loan?: { borrowed: string; tx: string; at: number; liquidation: Liquidation } };
const file = join(import.meta.dirname, "../../../packages/sdk/src/story.json");
const save = (story: Omit<Story, "book" | "at">) => writeFileSync(file, `${JSON.stringify({ book, at: new Date().toISOString(), ...story }, null, 2)}\n`);

const steps: Story["steps"] = [];
async function step<T>(title: string, job: Promise<Sent<T>>) {
  const sent = await job;
  steps.push({ title, tx: sent.hash });
  console.log(`- ${title}: ${sent.hash}`);
  return sent.value;
}

async function run() {
  const me = keySigner(newSecret(), passphrase);
  const buyer = keySigner(secretOf("buyer"), passphrase);
  const seller = keySigner(secretOf("seller"), passphrase);
  await Promise.all([ebb.openAccount(buyer), ebb.openAccount(seller), ebb.giveXlm(me.address)]);

  await step("A new holder gets approved and funded", ebb.openAccount(me));
  const quote = await ebb.quote(10_000, me.address);
  const firms = quote.fills.some((f) => f.bps > 0) ? " and trading firms" : "";
  await step(`They sell 10,000 BENJI, to a waiting investor${firms}`, ebb.exit(me, quote, quote.out * 0.999));
  const ask = await step("They offer 9,000 more at the full price", ebb.placeAsk(me, 9_000));
  if (ask.waiting > 0) await step("An investor buys the waiting shares", ebb.placeBid(buyer, ask.waiting, 0, 0));
  const order = await step("They place an order to buy for 2,000 USDC", ebb.placeBid(me, 2_000, 0, 0));
  const filled = order.waiting > 0 ? await step("Someone else sells, and that fills the order", ebb.placeAsk(seller, 2_000)) : order;
  assert.ok(filled.shares > 0, "the order bought nothing");
  await step("They redeem those shares at the fund", ebb.redeem(me, filled.shares));
  const last = await step("They offer 5,000 to buyers until a set time, and to the fund after that", ebb.placeAsk(me, 5_000, 1 / 1_440, true));
  assert.ok(last.id, "buyers took all of it");
  await new Promise((r) => setTimeout(r, 70_000));
  await step("Nobody else came, so the fund pays for the rest", ebb.cashIn(buyer, last.id));
}

/** What lenders and the last line of the slip need to show. */
async function lending(): Promise<Pick<Story, "passedOver" | "loan">> {
  const me = keySigner(newSecret(), passphrase);
  await labPrice(ebb, navKeys(), keySigner(secretOf("admin"), passphrase));
  await ebb.openAccount(me);
  const past = await sellPastFrozen(ebb, me);
  console.log(`- sold past a frozen buyer: ${past.hash}`);
  const { opened, end } = await loanGoneBad(ebb, me);
  assert.equal(end.liquidation.badDebt, 0, "the loan was not paid back in full");
  console.log(`- a loan was liquidated: ${end.hash}`, end.liquidation);
  return { passedOver: past.hash, loan: { borrowed: opened.hash, tx: end.hash, at: end.at, liquidation: end.liquidation } };
}

if (process.argv.includes("lend")) {
  const last: Story = JSON.parse(readFileSync(file, "utf8"));
  assert.equal(last.book, book, "the last run was on another deployment");
  save({ steps: last.steps, refused: last.refused, ...(await lending()) });
  process.exit();
}
if (process.argv.includes("refused")) {
  const last: Story = JSON.parse(readFileSync(file, "utf8"));
  assert.equal(last.book, book, "the last run was on another deployment");
  steps.push(...last.steps);
} else {
  await run();
  save({ steps, refused: [] });
}

// The network client refuses to prepare a sale that will fail. So each one borrows the
// preparation of a good sale, swaps in the bad details, and goes out signed like any other.
const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString("hex");
const accountHex = (address: string) => hex(Keypair.fromPublicKey(address).rawPublicKey());
const contractHex = (id: string) => hex(new Address(id).toBuffer());
/** How a trustline names an asset: type, code, then the issuer. */
async function assetHex(token: string) {
  const [code, issuer] = String(scValToNative(await chain.simulate(chain.tokenCall(token, "name")))).split(":");
  return new Asset(code, issuer).toTrustLineXDRObject().toXdr("hex");
}

function callHex(op: xdr.Operation) {
  assert.ok(op.body.type === "invokeHostFunction" && op.body.invokeHostFunctionOp.hostFunction.type === "hostFunctionTypeInvokeContract");
  return op.body.invokeHostFunctionOp.hostFunction.invokeContract.toXdr("hex");
}

const refused: Refused[] = [];
for (const kind of ["oldPrice", "notApproved", "expiredQuote", "belowMinimum", "tooMuch"] as const) {
  const bad = await attemptArgs(ebb, kind);
  // Asking for too much goes past every buyer, so its good twin has to reach all of them.
  const all = await ebb.quote(5_000_000, ebb.at.lab.seller);
  const shares = toUnits(kind === "tooMuch" ? Math.floor((all.gross - all.short) * 0.99) : 100);
  const good = { ...bad, seller: ebb.at.lab.seller, to: ebb.at.lab.seller, fund: main, shares, min_usdc_out: 0n, expires_at: BigInt(Math.floor(Date.now() / 1000)) + 30n };
  const build = async (source: string, args: object) =>
    new TransactionBuilder(await chain.server.getAccount(source), { fee: "10000", networkPassphrase: passphrase }).addOperation(chain.call("book", book, "exit", args)).setTimeout(90);

  const sim = await chain.server.simulateTransaction((await build(good.seller, good)).build());
  assert.ok(rpc.Api.isSimulationSuccess(sim), `the good sale failed: ${JSON.stringify(sim)}`);
  const swaps = [
    [accountHex(good.seller), accountHex(bad.seller)],
    [contractHex(main), contractHex(bad.fund)],
    [await assetHex(main), await assetHex(bad.fund)],
  ];
  const swapped = swaps.reduce((data, [from, to]) => data.replaceAll(from, to), sim.transactionData.build().toXdr("hex"));

  const op = chain.call("book", book, "exit", bad);
  assert.ok(op.body.type === "invokeHostFunction");
  // The seller approves the sale and, below it, the shares leaving their wallet.
  const pull = chain.tokenCall(bad.fund, "transfer", bad.seller, book, bad.shares);
  const none = "00000000";
  const one = "00000001";
  const auth = [none, none, callHex(op), one, none, callHex(pull), none].join("");
  op.body.invokeHostFunctionOp.auth.push(xdr.SorobanAuthorizationEntry.fromXdr(auth, "hex"));

  const resources = new SorobanDataBuilder(Buffer.from(swapped, "hex").toString("base64"));
  // Room to spare, so the rule stops the sale and not a resource limit.
  const { instructions, diskReadBytes, writeBytes } = resources.build().resources;
  const fee = Number(sim.minResourceFee) * 4;
  resources.setResources(instructions * 2, diskReadBytes * 2, writeBytes * 2).setResourceFee(fee);
  if (bad.fund !== main) {
    // Another token also reads entries of its own, so its transfer is prepared too.
    const move = await chain.server.simulateTransaction(
      new TransactionBuilder(await chain.server.getAccount(bad.seller), { fee: "10000", networkPassphrase: passphrase }).addOperation(pull).setTimeout(90).build(),
    );
    assert.ok(rpc.Api.isSimulationSuccess(move));
    const has = new Set([...resources.getReadOnly(), ...resources.getReadWrite()].map((k) => k.toXdr("hex")));
    const missing = (keys: xdr.LedgerKey[]) => keys.filter((k) => !has.has(k.toXdr("hex")));
    resources.appendFootprint(missing(move.transactionData.getReadOnly()), missing(move.transactionData.getReadWrite()));
  }

  const tx = new TransactionBuilder(await chain.server.getAccount(bad.seller), { fee: String(10_000 + fee), networkPassphrase: passphrase })
    .addOperation(op)
    .setSorobanData(resources.build())
    .setTimeout(90)
    .build();
  tx.sign(keyOf(kind === "notApproved" ? "stranger" : "lab"));
  const no = await chain.submit(tx.toXDR()).then(
    () => assert.fail(`${kind} went through`),
    (e) => e,
  );
  assert.ok(no instanceof RefusedLate, `${kind}: ${no.reason ?? no}`);
  assert.equal(no.code, attempts[kind], `${kind}, ${no.hash}: ${no.reason}`);
  refused.push({ kind, code: attempts[kind], tx: no.hash });
  console.log(`- refused with ${no.code}: ${kind}, ${no.hash}`);
}

// The broken fund only keeps something back from the account it is told to. While that is somebody else, the sale can be prepared.
// Then it is told to keep from Ebb, and the prepared sale goes out.
{
  const { leakyFund, seller, stranger } = ebb.at.lab;
  const admin = keySigner(secretOf("admin"), passphrase);
  const keepFrom = (who: string) => ebb.actOn("leaky", leakyFund, "short", { who }, admin);
  await labPrice(ebb, navKeys(), admin);
  await keepFrom(stranger);
  let ready;
  try {
    const args = await attemptArgs(ebb, "keepsMoney");
    const tx = new TransactionBuilder(await chain.server.getAccount(seller), { fee: "10000", networkPassphrase: passphrase }).addOperation(chain.call("book", book, "exit", args)).setTimeout(90).build();
    const sim = await chain.server.simulateTransaction(tx);
    assert.ok(rpc.Api.isSimulationSuccess(sim), `the good sale failed: ${JSON.stringify(sim)}`);
    ready = rpc.assembleTransaction(tx, sim).build();
  } finally {
    await keepFrom(book);
  }
  ready.sign(keyOf("lab"));
  const no = await chain.submit(ready.toXDR()).then(() => assert.fail("keepsMoney went through"), (e) => e);
  assert.ok(no instanceof RefusedLate, `keepsMoney: ${no.reason ?? no}`);
  assert.equal(no.code, attempts.keepsMoney, `keepsMoney, ${no.hash}: ${no.reason}`);
  refused.push({ kind: "keepsMoney", code: attempts.keepsMoney, tx: no.hash });
  console.log(`- refused with ${no.code}: keepsMoney, ${no.hash}`);
}

save({ steps, refused, ...(await lending()) });
console.log("Wrote packages/sdk/src/story.json");
