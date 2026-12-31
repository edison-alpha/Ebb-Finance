// Builds every contract with the Stellar CLI, then writes their interfaces where the SDK reads them.
// Run from anywhere: node contracts/build.mjs
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { contract } from "@stellar/stellar-sdk";

const here = import.meta.dirname;
const installed = "C:/Program Files (x86)/Stellar CLI/stellar.exe";
const stellar = existsSync(installed) ? installed : "stellar";
const crates = { book: "ebb-book", guard: "nav-guard", issuer: "mock-issuer", funds: "mock-funds", leaky: "leaky-fund", desk: "payout-desk", lend: "lend-demo" };

const specs = {};
for (const [name, crate] of Object.entries(crates)) {
  const run = spawnSync(stellar, ["contract", "build", "--package", crate, "--out-dir", "target/wasm"], { cwd: here, encoding: "utf8" });
  if (run.status !== 0) throw new Error(run.stderr || String(run.error));
  const wasm = readFileSync(join(here, `target/wasm/${crate.replace("-", "_")}.wasm`));
  specs[name] = contract.Spec.fromWasm(wasm).entries.map((e) => e.toXdr("base64"));
  console.log(`${crate}: ${wasm.length} bytes, ${specs[name].length} interface entries`);
}
writeFileSync(join(here, "../packages/sdk/src/specs.json"), JSON.stringify(specs, null, 1) + "\n");
