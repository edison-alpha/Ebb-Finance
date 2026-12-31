// Adds up the results of one or more runs of cargo-mutants. Fails when fewer than 95% are caught.
// Usage: node contracts/mutants.mjs <folder with mutants.out folders>
import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";

const under = process.argv[2] ?? "contracts";
const lines = (name) => globSync(`**/${name}.txt`, { cwd: under }).flatMap((f) => readFileSync(join(under, f), "utf8").split("\n").filter(Boolean));
// A change that never ends is noticed too.
const caught = lines("caught").length + lines("timeout").length;
const missed = lines("missed");
const all = caught + missed.length;
if (!all) throw new Error(`No results under ${under}.`);
console.log(`${caught} of ${all} mutants caught (${((caught / all) * 100).toFixed(1)}%). ${lines("unviable").length} more did not compile.`);
if (missed.length) console.log(`\nNot caught:\n\n${missed.map((m) => `- \`${m}\``).join("\n")}`);
if (caught / all < 0.95) process.exitCode = 1;
