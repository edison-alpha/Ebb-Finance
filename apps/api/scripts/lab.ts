// Keeps the broken fund of the Proof page tradeable, so that Ebb refuses it for the money it keeps back and not for an old price.
// The API does this by itself from then on. Usage: npm run lab -w @ebb/api
import deployment from "@ebb/sdk/deployment.json" with { type: "json" };
import { attempt, type Deployment, Ebb, keySigner } from "@ebb/sdk";
import { navKeys, navSigner, secretOf } from "../src/keys.ts";
import { LAB_HOURS, labPrice } from "../src/nav.ts";

const ebb = new Ebb(deployment as Deployment);
const admin = keySigner(secretOf("admin"), ebb.at.network.passphrase);
await ebb.act("guard", "add_fund", { fund: ebb.at.lab.leakyFund, signers: navKeys().map(navSigner), hours: LAB_HOURS }, admin);
console.log("price published:", await labPrice(ebb, navKeys(), admin));
const no = await attempt(ebb, "keepsMoney");
console.log(`the contract refuses it with ${no.code} ${no.reason}`);
