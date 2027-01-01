# Contracts

Soroban contracts in Rust. Three are Ebb, two play the funds on testnet, and two more serve the Proof page.

## The contracts

| Contract | Part of Ebb | Job |
| --- | --- | --- |
| `ebb_book` | Yes | One line of buyers and one of sellers per fund |
| `nav_guard` | Yes | Keeps each fund's price and opening hours |
| `payout_desk` | Yes | Joins a sale to a payment through Circle's CCTP V2 |
| `mock_issuer` | Stand-in | Plays the company behind BENJI and hands out test USDC |
| `mock_funds` | Stand-in | Plays the companies behind the other 18 funds |
| `lend_demo` | Demo | A small lending market that uses `depth` and `exit` |
| `leaky_fund` | Broken on purpose | A token that arrives one unit short, to show that Ebb refuses it |

## Main calls

```rust
fn quote(fund: Address, shares: i128, seller: Option<Address>) -> Quote;
fn exit(seller: Address, fund: Address, shares: i128, min_usdc_out: i128,
        expires_at: u64, to: MuxedAddress) -> Quote;
fn place_bid(buyer: Address, fund: Address, max_usdc: i128, base_bps: u32,
             rate_bps: u32, expires_at: u64, allow: Allow) -> Placed;
fn place_ask(seller: Address, fund: Address, shares: i128, expires_at: u64,
             to_fund: bool, allow: Allow) -> Placed;
fn cash_in(fund: Address, ask_id: u64) -> i128;
fn depth(fund: Address, shares: i128, max_discount_bps: u32) -> Depth;
```

Every function, type and event is in [the contract guide](https://github.com/edison-alpha/Ebb-Finance/blob/main/docs/API-CONTRACT.md).

## How a sale settles

1. Check that the quote is still valid and the fund approved the seller.
2. Note what the book holds, then take the shares.
3. Check that the price is fresh.
4. Fill from the smallest discount up, at most 4 buyers.
5. Check that every share sold and the seller gets the minimum.
6. Pay the seller, then the fee, and check the balances are the same as before.

Any failure undoes the whole transaction.

## Run the tests

```sh
npm run test:contracts    # all contract tests
npm run contracts         # build the wasm
npm run test:mutants      # break the contracts and see that a test notices
```
