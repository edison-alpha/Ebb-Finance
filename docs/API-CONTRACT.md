# How the app talks to the contracts

**Which screen calls what, every function and type, and every error.** For work on the web app, the contracts, the SDK and the server.

If the code and this page disagree, one of them is wrong and has to be fixed.

[**Main README**](../README.md) · [**Contracts**](../contracts/README.md) · [**SDK**](../packages/sdk/README.md) · [**Server**](../apps/api/README.md)

## Contents

1. [The whole picture](#1-the-whole-picture)
2. [Units](#2-units)
3. [Screens and actions](#3-screens-and-actions)
4. [Contracts](#4-contracts)
5. [Errors](#5-errors)
6. [Server](#6-server)

## 1. The whole picture

```mermaid
flowchart LR
  WEB["apps/web"] --> SDK["packages/sdk"]
  SDK --> RPC["Stellar RPC"]
  RPC --> EBB["ebb_book, nav_guard, payout_desk"]
  RPC --> MOCK["mock_issuer, mock_funds"]
  WEB -.->|"history, test buyer or seller"| API["apps/api"]
  API --> SDK
```

*Figure 1. Solid lines are needed for a trade, the dotted one is not.*

- **The web app never calls the RPC itself.** Everything goes through `@ebb/sdk`.
- **Money never passes through the server.** The user signs every movement and a contract carries it out.
- **The server may be down.** Selling, buying, cancelling and redeeming still work. What is missing then: history older than 7 days, the "Fill with a test account" button, new prices and refills of the payout reserve.

## 2. Units

| What | Contract | Web app | Conversion |
| --- | --- | --- | --- |
| Shares, USDC | `i128`, 7 decimals | `number` | `toUnits`, `fromUnits` |
| Fund price (NAV) | `i128`, 7 decimals | `number` | the same |
| Fixed discount, yearly rate | `u32` bps | bps | none |
| Resulting discount | `i128`, 1 = 10^-10 | bps, may have a fraction | `/ 1_000_000` |
| Time | `u64` seconds | ms | `* 1000` |
| Wait | `u64` seconds | days | `/ 86_400` |
| Limit of a token allowance | `u32` ledger number | not shown | SDK: 5 seconds per ledger, plus 10% |

Rounding never makes a buyer pay more than the bid: discounts round up, payments round down.

## 3. Screens and actions

### Reading (no signature)

| Screen | Data in the app | Source |
| --- | --- | --- |
| All | fund balances, `usdc` | `balance` on each token |
| `/home`, `/exit`, the week chart | other people's `bids` | `ebb_book.book(fund)`, using `usable`, not `left` |
| `/exit` | `Quote` | `ebb_book.quote(fund, shares, seller)` |
| `/exit`, to another network | the most one payment can be | `payoutReserve`: Circle's USDC held by `payout_desk`. Read as soon as a network is picked |
| `/earn`, `/claims` | `orders` | `ebb_book.book(fund)`, filtered by owner |
| `/earn`, `/claims`, receipts | `trades` | the events `sold`, `filled` and `cashed_in` |
| Fund clock, "wait until" | `waitDays` | `nav_guard.payout_wait(fund)`, worked out again in the app for the countdown |
| Full price | `NAV` | `nav_guard.nav(fund)` |
| `/proof` | contract addresses, reserve | `packages/sdk/src/deployment.json`, `payoutReserve` |
| `/lenders` | what shares of any fund would fetch now | `ebb_book.depth(fund, shares, max_discount_bps)`, every 15 seconds and after every change |
| `/lenders` | the limit, and whether a loan is still good | `lend_demo.limit(fund, shares)`, `loan(loan_id)`, `healthy(loan_id)` |

### Writing (one signature per row)

| Button | Action in the app | Call |
| --- | --- | --- |
| Instant account | `connect()` | Friendbot, then `mock_funds.open_account(user)`, which also calls `mock_issuer` |
| Connect a wallet | `connectWallet(w)`, then `fill()` | the same, if the wallet has no fund account yet |
| Refill | `fill()` | `mock_funds.open_account(user)`: fills every balance up to where it started |
| Confirm sale | `exit(quote)` | `ebb_book.exit(...)` |
| Place sell order | `queueSell(shares, days, toFund)` | `ebb_book.place_ask(...)`: sells what matches, the rest waits. With `toFund`, the fund pays for the rest when the time is up |
| Collect it myself | `cashIn(order)` | `ebb_book.cash_in(fund, ask_id)`. Our server usually does this within a minute |
| Place buy order | `placeBid(usdc, base, rate, days)` | `ebb_book.place_bid(...)`, open for 1, 7 or 30 days. The USDC allowance follows the open order that lasts longest |
| Sell and send | `sellAndSend(quote, minUsdc, going)` | `payout_desk.sell_and_send(...)`: sells and sends, or does nothing. Then `delivery(hash)` asks Circle's API every 4 seconds until it has arrived |
| Send USDC | `sendAway(trade, amount, going)` | `payout_desk.send(from, amount, payout)`, then the same `delivery(hash)` |
| Cancel | `cancel(order)` | `cancel_ask` or `cancel_bid` |
| Redeem at the fund | `redeem(fund, shares)` | BENJI: `mock_issuer.redeem(holder, shares)`. Other funds: `mock_funds.redeem(holder, fund, shares)` |
| Fill with a test account | `meet(order)` | `POST /demo/meet`, a demo account trades |
| Try this bad sale (`/proof`) | `attempt(kind)`, and `tryPastFrozen()` for the frozen buyer | simulated against the real contract, never sent |
| Borrow against 100 BENJI (`/lenders`) | `borrow(ebb, signer, shares, usdc)` | `lend_demo.borrow(...)`, signed by a test account that the page makes |
| Liquidate it | `liquidate(ebb, signer, id)` | `lend_demo.liquidate(loan_id, 0)`. The contract itself keeps to its largest discount |
| Repay it | `repay(ebb, signer, id, max)` | `lend_demo.repay(...)`. What is left of `max` comes back in the same transaction |

## 4. Contracts

### `ebb_book`

```rust
fn __constructor(admin: Address, guard: Address, usdc: Address, treasury: Address, min_order: i128);
fn add_fund(fund: Address, door: Option<Address>);           // admin only. door = where the fund takes shares back, can never change

fn place_bid(buyer: Address, fund: Address, max_usdc: i128, base_bps: u32, rate_bps: u32,
             expires_at: u64, allow: Allow) -> Placed;
fn place_ask(seller: Address, fund: Address, shares: i128, expires_at: u64, to_fund: bool, allow: Allow) -> Placed;
fn cash_in(fund: Address, ask_id: u64) -> i128;                             // anyone, once a to_fund order has ended
fn cancel_bid(buyer: Address, fund: Address, bid_id: u64);
fn cancel_ask(seller: Address, fund: Address, ask_id: u64);
fn cross(fund: Address, ask_id: u64, bid_id: u64) -> i128;                  // anyone, only bids without a discount
fn prune_bid(fund: Address, bid_id: u64);                                   // anyone, a bid that ended or is empty
fn prune_ask(fund: Address, ask_id: u64);
fn exit(seller: Address, fund: Address, shares: i128, min_usdc_out: i128,
        expires_at: u64, to: MuxedAddress) -> Quote;

fn quote(fund: Address, shares: i128, seller: Option<Address>) -> Quote;   // read
fn depth(fund: Address, shares: i128, max_discount_bps: u32) -> Depth;     // read, for lenders
fn book(fund: Address) -> Book;                                            // read
fn config() -> Config;                                                     // read
```

Why it looks like this:

| Choice | Reason |
| --- | --- |
| `allow` in `place_*` | The `approve` happens inside the call, so there is one signature and not two. The SDK works out the figure, so a signature stays valid while other bids are being filled. |
| `place_ask` and `place_bid` match at once | The screen promises "sells right now, the rest waits". Otherwise that would take a separate `cross`. |
| `quote` takes `seller` | A seller's own bids must not count. |
| `exit` returns a `Quote` | The receipt lists every buyer. |
| At most 3 orders per person and fund | Otherwise one person could fill the 4 best places with tiny bids and block every sale. |
| `min_order` | The same reason. |
| `to_fund` and `cash_in` | The seller signs once: buyers first, then the fund pays for the rest. Ebb takes no fee for that, and a payment under 99% of the price is refused. Such an order keeps its place for 7 days after it ends, so nobody can clear it away before it is paid. |

### `nav_guard`

```rust
fn __constructor(admin: Address);
fn add_fund(fund: Address, signers: Vec<NavSigner>, hours: Hours);    // admin only, also replaces keys
fn submit_nav(fund: Address, report: NavReport, sigs: Vec<NavSig>);   // anyone, with 2 of 3 valid signers
fn nav(fund: Address) -> NavReading;                                  // fails when the price is stale
fn payout_wait(fund: Address) -> u64;                                 // seconds until the fund would pay
fn fund(fund: Address) -> FundInfo;                                   // its signers and hours
```

Each price source signs the XDR of `(network_id, nav_guard address, fund, seq, as_of, price)`. It signs the same message twice: with Ed25519 and with ML-DSA-65, which is made to withstand quantum computers (context `ebb-nav-v1`). Both have to be valid. The contract keeps only the sha256 of the ML-DSA key (`pq_hash`); the key travels with the price.

### Several funds

`deployment.json` lists 19, and `packages/sdk/src/funds.ts` says what each one owns, where its price comes from and who stands in line. `npm run list -w @ebb/api` puts a new one on testnet. Each has its own token, price and line. In the SDK, `ebb.in("USDY")` is the same Ebb for that fund.

`mock_funds` plays the issuer of the 18 funds besides BENJI: `add_fund`, `open_account`, `redeem`, `set_holder`, `grant`, `funds`, `config`.

### `mock_issuer` (a stand-in)

```rust
fn __constructor(admin: Address, guard: Address, fund: Address, usdc: Address);
fn open_account(user: Address);                  // trustline, approval and test balances, one signature
fn redeem(holder: Address, shares: i128) -> i128;
fn set_holder(who: Address, allowed: bool);      // admin only
fn grant(to: Address, shares: i128, usdc: i128); // admin only, for demo accounts
```

### `payout_desk`

```rust
fn __constructor(config: Config);
fn config() -> Config;                                                     // read
fn sell_and_send(seller: Address, fund: Address, shares: i128, min_usdc_out: i128,
                 expires_at: u64, payout: Payout) -> Paid;
fn send(from: Address, amount: i128, payout: Payout) -> i128;

struct Config { book: Address, test_usdc: Address, circle_usdc: Address, messenger: Address, domains: Vec<u32> }
struct Payout { domain: u32, to: BytesN<20>, max_fee: i128 }
struct Paid   { sale: Map<Symbol, Val>, sent: i128 }                       // sale = what `exit` on the book returned
```

`domain` is Circle's number for a network: Ethereum 0, Avalanche 1, Optimism 2, Arbitrum 3, Base 6, Polygon 7.

A payment has no limit of its own. The contract only refuses what its reserve cannot cover.

### `lend_demo` (a DEMO)

```rust
fn __constructor(config: LendConfig);
fn config() -> LendConfig;                                                 // read
fn fund_market(from: Address, amount: i128);                               // anyone, puts in USDC to lend
fn limit(fund: Address, shares: i128) -> i128;                             // read
fn borrow(owner: Address, fund: Address, shares: i128, amount: i128) -> u64;
fn loan(loan_id: u64) -> Loan;                                             // read
fn owed(loan_id: u64) -> i128;                                             // read
fn healthy(loan_id: u64) -> bool;                                          // read
fn repay(owner: Address, loan_id: u64, max_usdc: i128) -> i128;
fn liquidate(loan_id: u64, min_out: i128) -> Liquidated;                   // anyone, once the loan is bad
```

`repay` takes a maximum because the debt grows every second and a signature covers a fixed amount. If the shares can't all be sold within the market's discount, `liquidate` fails with 303 and the loan stays open.

### Types

```rust
struct Allow   { amount: i128, until: u32 }
struct Placed  { id: u64, shares: i128, usdc: i128, resting: i128 }   // id 0 = nothing is left waiting
struct Fill    { bid: u64, buyer: Address, shares: i128, usdc: i128, discount: i128 }
struct Quote   { id: u64, shares: i128, gross: i128, crossed: i128, fee: i128, out: i128, short: i128,
                 fills: Vec<Fill>, nav: i128, wait: u64, at: u64 }
struct Depth   { shares: i128, sellable: i128, at_nav: i128, discounted: i128, out: i128, nav: i128, wait: u64 }
struct Liquidated { loan: u64, shares: i128, owed: i128, out: i128, at_nav: i128, repaid: i128,
                 to_owner: i128, bad_debt: i128, sale: u64 }
struct Bid     { id: u64, owner: Address, left: i128, base_bps: u32, rate_bps: u32, expires_at: u64 }
struct Ask     { id: u64, owner: Address, left: i128, expires_at: u64, to_fund: bool }
struct Book    { bids: Vec<BidView>, asks: Vec<AskView> }             // View = the order + usable
struct FundInfo { signers: Vec<NavSigner>, hours: Hours }
struct Hours   { open: u32, close: u32, offset: i32, days: u32, settle: u64 }
struct NavReport  { seq: u64, as_of: u64 }
struct NavSigner  { key: BytesN<32>, pq_hash: BytesN<32> }
struct NavSig     { signer: BytesN<32>, price: i128, sig: BytesN<64>, pq_key: BytesN<1952>, pq_sig: BytesN<3309> }
struct NavReading { price: i128, seq: u64, as_of: u64, valid_until: u64 }
```

`exit.expires_at` = `quote.at + 60`. The contract refuses a time that has passed, and one more than 60 seconds ahead.

### Events

| Event | Topics | Data | Used for |
| --- | --- | --- | --- |
| `sold` | fund, seller | id, shares, gross, fee, usdc | the seller's history |
| `filled` | fund, buyer | bid, seller, shares, usdc, discount | the buyer's history, the details of a receipt |
| `placed` | fund, owner | id, buy, amount, base_bps, rate_bps, expires_at | the line |
| `closed` | fund, owner | id | the line |
| `cashed_in` | fund, owner | id, shares, usdc | the seller's history, "Paid by the fund" |
| `paid_out` (`payout_desk`) | from | domain, to, amount | a trace on the explorer, not read by the app |
| `redeemed` (`mock_issuer`) | holder | shares, usdc | "Redeemed" |
| `redeemed` (`mock_funds`) | holder | fund, shares, usdc | "Redeemed" |
| `borrowed`, `repaid`, `liquidated` (`lend_demo`) | see [the code](../contracts/lend_demo/src/lib.rs) | the loan's figures | a trace on the explorer, not read by the app |
| `nav_set` (`nav_guard`) | fund | seq, price, as_of | price history |

## 5. Errors

The words on screen are in [`packages/sdk/src/errors.ts`](../packages/sdk/src/errors.ts).

| Code | Name | Contract | When |
| --- | --- | --- | --- |
| 100 | `NotRegistered` | all | The fund is not listed |
| 102 | `NotFound` | book | The order was filled or cancelled, or belongs to someone else |
| 103 | `NotEligible` | book | The fund has not approved this account |
| 200 | `NavStale` | guard, book | The fund's price is too old |
| 201 | `NavStep` | guard | The new price is too far from the last one |
| 202 | `NavDisagree` | guard | The price sources disagree |
| 203 | `NavOrder` | guard | The report is not newer than the last one |
| 204 | `BadSignature` | guard | Too few known signers |
| 300 | `QuoteExpired` | book | The quote is older than 60 seconds |
| 301 | `Slippage` | book | The payout is below what the seller confirmed |
| 302 | `NotFunded` | book | The wallet holds too little |
| 303 | `NoLiquidity` | book | Buyers want less than this |
| 304 | `BookFull` | book | The line is full and this order is not better |
| 305 | `NotAtNav` | book | `cross` with a bid that asks for a discount |
| 306 | `StillGood` | book | Too early for `cash_in`, or nothing to prune |
| 307 | `TooManyOrders` | book | More than 3 orders by one person |
| 308 | `FundRefused` | book | The fund did not take the shares, or paid under 99% |
| 400 | `BadInput` | all | An amount or a time that is not allowed |
| 500 | `BalanceChanged` | book | Something would have stayed with Ebb |
| 600 | `DeskEmpty` | desk | The reserve is too small |
| 601 | `BadAmount` | desk | The amount does not cover Circle's delivery fee |
| 602 | `BadRecipient` | desk | The zero address |
| 603 | `BadNetwork` | desk | The desk does not pay out there |
| 700 | `StillHealthy` | lend | The loan is still within its limit |
| 701 | `OverLimit` | lend | More than the shares allow right now |
| 702 | `NotOwner` | lend | Someone else's loan |
| 703 | `MarketEmpty` | lend | The demo market has too little USDC left |
| 704 | `LoanNotFound` | lend | The loan has ended |
| 705 | `TooLittle` | lend | `max_usdc` does not cover the debt |

**About 204:** signers that are unknown or listed twice give code 204. A known signer with a wrong signature is stopped by the Stellar host before the contract can answer, so the transaction is refused without that number.

## 6. Server

Its jobs, settings and commands are in [`apps/api`](../apps/api/README.md).

| Endpoint | What for |
| --- | --- |
| `GET /health` | `ok`, the last round of jobs, open problems, the contract it follows, and `reserve`: Circle's USDC left for payouts, with `low` below 100,000 |
| `GET /trades?account=G...` | One account's history, in the same form as `Trade` in the app |
| `POST /demo/meet` `{ side, id, fund }` | A demo account takes the other side of one order. Without `fund` it means BENJI |
