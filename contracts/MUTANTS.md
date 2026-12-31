# Do the tests notice a broken contract?

[cargo-mutants](https://mutants.rs) 27.1.0 changes the contracts in one place at a time, for example `<` into `<=`, and runs the tests. A change that no test notices is a bug that could slip in.

| Contract | Caught | Did not compile |
| --- | ---: | ---: |
| `ebb_book` | 350 of 354 (98.9%) | 15 |
| `payout_desk` | 31 of 32 (96.9%) | 3 |
| **Together** | **381 of 386 (98.7%)** | 18 |

Measured on 31 December 2026. A change that makes a test run forever counts as caught.

The first run on `ebb_book` caught 296 of 354. The tests in [`edges.rs`](tests/src/edges.rs) were written for the rest: exact limits, events, and how long the ledger keeps an order. The changes that had slipped through were then tried again, and those already caught were not.

## Not caught

We looked at each of these. None changes what anybody pays or receives:

- `ebb_book/src/lib.rs:329:21: replace > with >= in EbbBook::exit`: sends a payment of 0 where nothing was due.
- `ebb_book/src/lib.rs:410:13: delete match arm Err(Ok(e)) in Desk<'a>::nav`: `nav_guard` only ever answers this call with `NavStale`, which is what the next line returns anyway.
- `ebb_book/src/settle.rs:131:23: replace > with >= in Desk<'_>::fill`: one more turn of a loop that finds nothing left to sell.
- `ebb_book/src/settle.rs:213:16: replace > with >= in Desk<'_>::meet`: sends a payment of 0 where nothing was due.
- `payout_desk/src/lib.rs:132:16: replace > with >= in PayoutDesk::sell_and_send`: sends a payment of 0 where nothing was due.

## Run it

```sh
cargo install cargo-mutants --version 27.1.0
npm run test:mutants
```

This takes about an hour. [GitHub runs it every day](../.github/workflows/mutants.yml) and fails when fewer than 95% are caught. The settings are in [`.cargo/mutants.toml`](.cargo/mutants.toml). The long random markets in [`many.rs`](tests/src/many.rs) are left out here to save time. They run with every push.
