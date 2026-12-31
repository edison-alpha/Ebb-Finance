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
const of = (list, name) => list.filter((l) => l.startsWith(`${name}/`)).length;
const noticed = [...lines("caught"), ...lines("timeout")];
const each = ["ebb_book", "payout_desk", "lend_demo"].map((name) => `${name}: ${of(noticed, name)} of ${of(noticed, name) + of(missed, name)}, ${of(lines("unviable"), name)} did not compile`);
console.log(`\n${each.map((e) => `- ${e}`).join("\n")}`);
// Shown on the run's page, where nobody has to sign in to read it.
if (process.env.GITHUB_ACTIONS) console.error(`::notice title=Mutants::${[`${caught} of ${all} caught`, ...each, ...missed.map((m) => `Not caught: ${m}`)].join("%0A")}`);
if (missed.length) console.log(`\nNot caught:\n\n${missed.map((m) => `- \`${m}\``).join("\n")}`);
if (caught / all < 0.95) process.exitCode = 1;
