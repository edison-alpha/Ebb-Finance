# Ebb contracts

**Five Soroban contracts that swap people who leave a fund with people who join it, at the fund's own price.** Three are Ebb, two play the funds on testnet. A sixth is broken on purpose.

Orders are promises, not deposits. Shares and USDC stay in their owners' wallets, and Ebb ends every call holding exactly what it held before.

[**Main README**](../README.md) · [**Every function, type and error**](../docs/API-CONTRACT.md) · [**Tests**](tests/src) · [**Mutants**](MUTANTS.md) · [**Live on testnet**](../README.md#deployed-contracts)

| [ebb_book](ebb_book/src/lib.rs) | [nav_guard](nav_guard/src/lib.rs) | [payout_desk](payout_desk/src/lib.rs) |
| --- | --- | --- |
| Orders, matching, settlement, and `cash_in` at the fund | Checks who signed a price, how old it is and how far it moved | Sells and pays out on another network, in one transaction |

Not audited. Testnet only.

## Contents

1. [The parts](#the-parts)
2. [How a sale settles](#how-a-sale-settles)
3. [Prices](#prices)
4. [Discount and fee](#discount-and-fee)
5. [Limits](#limits)
6. [Who may do what](#who-may-do-what)
7. [Tests](#tests)
8. [Run it](#run-it)
9. [Folder structure](#folder-structure)

## The parts

```mermaid
flowchart LR
  S([Seller or buyer])
  A([Anybody])
  BOOK["ebb_book"]
  GUARD["nav_guard"]
  DESK["payout_desk"]
  FUNDS["mock_issuer, mock_funds<br/>stand-ins for the real funds"]
  CIRCLE["Circle CCTP V2"]

  S -->|"exit, place_bid, place_ask"| BOOK
  S -->|"sell_and_send, send"| DESK
  A -->|"cash_in, cross, prune"| BOOK
  A -->|"submit_nav, signed prices"| GUARD
  DESK -->|exit| BOOK
  DESK -->|burns USDC| CIRCLE
  BOOK -->|"nav, payout_wait"| GUARD
  BOOK -->|redeem| FUNDS
  FUNDS -->|nav| GUARD
```

*Figure 1. Who calls whom.*

| Contract | Part of Ebb? | Job |
| --- | --- | --- |
| `ebb_book` | Yes | One line of buyers and one of sellers per fund |
| `nav_guard` | Yes | Keeps each fund's price and opening hours |
| `payout_desk` | Yes | Joins a sale to a payment through Circle's CCTP V2 |
| `mock_issuer` | No, a stand-in | Plays the company behind BENJI, and hands out the test USDC |
| `mock_funds` | No, a stand-in | Plays the companies behind the other 18 funds |
| `leaky_fund` | No, broken on purpose | A token that arrives one unit short, to show that Ebb refuses it |

## How a sale settles

`exit` sells every share now or changes nothing.

```mermaid
flowchart TD
  A[exit] --> B{"Quote still valid,<br/>seller approved by the fund?"}
  B -->|No| X1(["QuoteExpired, NotEligible"])
  B -->|Yes| C[Note what the book holds, take the shares]
  C --> D{Price fresh?}
  D -->|No| X2([NavStale])
  D -->|Yes| E["Fill from the smallest discount up,<br/>at most 4 buyers"]
  E --> F{Every share sold?}
  F -->|No| X3([NoLiquidity])
  F -->|Yes| G{At least the seller's minimum?}
  G -->|No| X4([Slippage])
  G -->|Yes| H[Pay the seller, then the fee]
  H --> I{Same balances as before?}
  I -->|No| X5([BalanceChanged])
  I -->|Yes| J([Sold])
```

*Figure 2. Selling now. Every refusal undoes the whole transaction.*

- **Among equal discounts, the oldest bid goes first.**
- **A buyer cannot block a sale.** If a wallet has no money left or cannot take the shares, the contract passes it over and goes to the next.
- **Nobody trades with themselves.** A seller's own bids do not count.

`cash_in` is the other way out. When an order placed with `to_fund` has ended, anyone can hand what is left to the fund. The contract measures what arrived, undoes everything under 99% of the price, and passes on the rest without a fee.

## Prices

`submit_nav` can be called by anyone. What counts is who signed.

| Check | Rule | Refused with |
| --- | --- | --- |
| Signers | At least 2 known ones, none twice, each with Ed25519 **and** ML-DSA-65 | `BadSignature #204` |
| Order | Newer than the last report, and not from the future | `NavOrder #203` |
| Agreement | Every signer within 1% of the median | `NavDisagree #202` |
| Step | At most 2% from the last price | `NavStep #201` |
| Age, when it is used | Until 2 hours after the next closing, and never more than 96 hours | `NavStale #200` |

A signature covers the network, the guard's address, the fund, the number of the report, its time and the price. It is worthless anywhere else. A wrong signature by a known signer is stopped by the Stellar host itself, so that one has no code of ours.

## Discount and fee

A bid has two numbers: a part it always takes, and a yearly rate over the time the fund stays closed.

```text
discount = base_bps + rate_bps × wait ÷ one year
```

**Example.** A firm bids 1 bps plus 300 bps a year. On a Friday evening the fund pays in 88 hours, so the discount is 1 + 300 × 88 ÷ 8,760 = 4.01 bps. For 10,000 shares at $1 the firm pays 9,995.99 USDC.

Ebb keeps 0.01% of what the shares are worth. Discounts round up and payments round down, so a buyer never pays more than the bid says.

## Limits

| Limit | Value | Why |
| --- | --- | --- |
| Orders in line, per side and fund | 16 | Bounds what one sale has to read |
| Buyers per sale | 4 | Bounds what one sale costs |
| Orders per person, side and fund | 3 | Below 4, so nobody can fill the front of the line alone |
| Life of a quote | 60 seconds | The discount moves with time |
| Life of an order | 30 days | |
| Time for `cash_in` after an order has ended | 7 days | Nobody can clear the order away before it is paid |
| Fixed part of a discount | 10% | |
| Yearly part of a discount | 50% | |
| Smallest order | 10 USDC or 10 shares | Set at deployment, against tiny orders that fill the line |
| Smallest remainder | 0.01 | Less than that is dropped from the line |

When a line of buyers is full, a better bid takes the place of the worst one.

## Who may do what

| Who | Can | Cannot |
| --- | --- | --- |
| Owner of an order | Place and cancel it | Touch anybody else's |
| Anybody | `cash_in`, `cross` two full-price orders, clear orders that ended or are empty, deliver a signed price | Send the money anywhere but to the seller |
| Admin of `ebb_book` | List a fund | Change a listing, move money, stop trading |
| Admin of `nav_guard` | Add a fund, replace its price sources and hours | Set a price without their signatures |
| `payout_desk` | Has no admin | |

**What this leaves:** whoever may replace the price sources can also choose who sets the price. On testnet that is us, and all three sources are our own keys.

## Tests

520 tests, in one package of their own.

| File | Tests | What it checks |
| --- | ---: | --- |
| [`many.rs`](tests/src/many.rs) | 384 | The same promises against many different inputs, and long random markets |
| [`mainnet.rs`](tests/src/mainnet.rs) | 41 | Ebb against copies of eight real funds and Circle's USDC, with their issuers' own rules |
| [`book.rs`](tests/src/book.rs) | 25 | Orders, matching and selling |
| [`edges.rs`](tests/src/edges.rs) | 20 | The exact place where each rule starts and stops |
| [`desk.rs`](tests/src/desk.rs) | 15 | Payouts on other networks |
| [`cash_in.rs`](tests/src/cash_in.rs) | 13 | Orders that end at the fund |
| [`guard.rs`](tests/src/guard.rs) | 12 | Signatures, age and steps of a price |
| [`funds.rs`](tests/src/funds.rs) | 7 | Several funds side by side, none can touch another |
| [`issuer.rs`](tests/src/issuer.rs) | 2 | The stand-in for the first fund |
| [`leaky.rs`](tests/src/leaky.rs) | 1 | A broken fund is refused |

To see whether the tests would notice a mistake, we break `ebb_book` and `payout_desk` in one place at a time: **381 of 386 are caught**. The five that are not are explained in [MUTANTS.md](MUTANTS.md).

## Run it

Needs Rust with the `wasm32v1-none` target. Building also needs the Stellar CLI and Node 26. From the root of the repository, after `npm ci`:

```sh
npm run test:contracts           # all tests
npm run contracts                # build the wasm, and write the interfaces the SDK reads
npm run test:mutants             # break the contracts and see that a test notices. Takes about an hour
node contracts/mainnet.mjs       # take a fresh copy of the real tokens (only reads mainnet)
```

Putting them on testnet is a job of the server: see [`apps/api`](../apps/api/README.md#your-own-ebb-on-testnet).

## Folder structure

```text
ebb_book/src/
  lib.rs          every call, and the rules for an order
  settle.rs       everything that moves money
  math.rs         discount, cost, and what a bid can afford
  types.rs        orders, quotes, events
nav_guard/        the price check
payout_desk/      sell and pay out on another network
mock_issuer/      stand-in for the first fund, and the test USDC
mock_funds/       stand-in for the other funds
leaky_fund/       the broken token
types/            numbers, errors and the calls between contracts
tests/            the tests, and the copies of mainnet tokens
build.mjs         builds everything, writes packages/sdk/src/specs.json
mainnet.mjs       copies the real tokens for the tests
mutants.mjs       adds up the mutant runs, fails under 95%
```
