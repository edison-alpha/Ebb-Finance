# Do the tests notice a broken contract?

**We broke the contracts in 496 places, one at a time. The tests noticed 490.** The other six change nothing that anybody pays or receives.

[**Contracts**](README.md) · [**Tests**](tests/src) · [**Daily runs on GitHub**](https://github.com/edison-alpha/Ebb-Finance/actions/workflows/mutants.yml)

| Contract | Caught | Did not compile |
| --- | ---: | ---: |
| `ebb_book` | 361 of 365 (98.9%) | 16 |
| `payout_desk` | 31 of 32 (96.9%) | 3 |
| `lend_demo` (DEMO) | 98 of 99 (99.0%) | 9 |
| **Together** | **490 of 496 (98.8%)** | 28 |

Measured on GitHub on 1 January 2027, in [this run](https://github.com/edison-alpha/Ebb-Finance/actions/runs/53018840506).

## Contents

1. [How it works](#how-it-works)
2. [What it found](#what-it-found)
3. [Not caught](#not-caught)
4. [Run it](#run-it)

## How it works

[cargo-mutants](https://mutants.rs) 27.1.0 changes one thing, for example `<` into `<=`, and runs the tests. A change that no test notices is a bug that could slip in. A change that makes a test run forever counts as caught.

## What it found

The first run on `ebb_book` caught 296 of 354. The tests in [`edges.rs`](tests/src/edges.rs) were written for the rest: exact limits, events, and how long the ledger keeps an order. The changes that had slipped through were then tried again, and those already caught were not.

## Not caught

We looked at each of these:

| Where | Change | Why it does no harm |
| --- | --- | --- |
| `ebb_book/src/lib.rs:349:21`, `exit` | `>` into `>=` | Sends a payment of 0 where nothing was due |
| `ebb_book/src/lib.rs:430:13`, `nav` | Without the arm `Err(Ok(e))` | `nav_guard` only ever answers this call with `NavStale`, which is what the next line returns anyway |
| `ebb_book/src/settle.rs:133:23`, `fill` | `>` into `>=` | One more turn of a loop that finds nothing left to sell |
| `ebb_book/src/settle.rs:215:16`, `meet` | `>` into `>=` | Sends a payment of 0 where nothing was due |
| `payout_desk/src/lib.rs:132:16`, `sell_and_send` | `>` into `>=` | Sends a payment of 0 where nothing was due |
| `lend_demo/src/lib.rs:248:21`, `liquidate` | `>` into `>=` | Sends a payment of 0 where nothing was due |

## Run it

From the root of the repository:

```sh
cargo install cargo-mutants --version 27.1.0
npm run test:mutants
```

This takes about an hour. [GitHub runs it every day](../.github/workflows/mutants.yml) and fails when fewer than 95% are caught. The settings are in [`.cargo/mutants.toml`](.cargo/mutants.toml).

The long random markets in [`many.rs`](tests/src/many.rs) are left out here to save time. They run with every push.
