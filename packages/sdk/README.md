# Ebb SDK

**Every call to the Ebb contracts, from a browser or a server, in plain numbers.** The web app and the server use nothing else to reach them.

You pass 100 shares and get 99.99 USDC back. The SDK does the 7 decimals, the token allowance, the simulation, the fee and the waiting, and turns every refusal into a sentence a visitor can act on.

[**Main README**](../../README.md) · [**What the contracts do**](../../contracts/README.md) · [**Which screen calls what**](../../docs/API-CONTRACT.md)

| [Read](#read) | [Trade](#trade) | [Send](#pay-out-on-another-network) | [Check](#check-instead-of-believe) |
| --- | --- | --- | --- |
| Prices, quotes, lines, balances. Nothing is signed | One signature per action | USDC on Base, Ethereum and four more | Who signed a price, and seven rules to try |

It is a package inside this repository, `@ebb/sdk`, and not on npm.

## Contents

1. [Sell in ten lines](#sell-in-ten-lines)
2. [How a call travels](#how-a-call-travels)
3. [Read](#read)
4. [Trade](#trade)
5. [Pay out on another network](#pay-out-on-another-network)
6. [For lenders](#for-lenders)
7. [When Ebb says no](#when-ebb-says-no)
8. [Check instead of believe](#check-instead-of-believe)
9. [What you can import](#what-you-can-import)
10. [Run it](#run-it)
11. [Folder structure](#folder-structure)

## Sell in ten lines

A new testnet account that gets test money and sells 100 BENJI. It needs no wallet and no key of ours.

```ts
import { type Deployment, Ebb, keySigner, newSecret } from "@ebb/sdk";
import deployment from "@ebb/sdk/deployment.json" with { type: "json" };

const ebb = new Ebb(deployment as Deployment);
const me = keySigner(newSecret(), ebb.at.network.passphrase);
await ebb.openAccount(me);                                   // test XLM, shares and USDC

const quote = await ebb.quote(100, me.address);              // free, nothing signed
const sale = await ebb.exit(me, quote, quote.out * 0.999);   // the least you accept
console.log(sale.value.out, ebb.txUrl(sale.hash));
```

We ran exactly this: [99.99 USDC](https://stellar.expert/explorer/testnet/tx/be3b7580a1ed5fc3f8644bca4d496a963698769158cfa870243efae1e412c484).

- **A quote is good for 60 seconds.** If `quote.short` is more than 0, buyers want less than that and `exit` would be refused.
- **Another fund:** `ebb.in("USDY")` is the same Ebb for that fund. `ebb` itself is BENJI.
- **A wallet instead of a key:** a `Signer` is an `address` and a `sign` function that takes and returns a transaction as base64 XDR.

## How a call travels

```mermaid
sequenceDiagram
  participant A as Your code
  participant K as SDK
  participant N as Stellar RPC
  participant W as Signer

  A->>K: exit(signer, quote, minUsdc)
  K->>N: Simulate
  alt The contract would refuse
    N-->>K: Refused, with its code
    K-->>A: EbbError, nothing was signed
  else
    N-->>K: Limits and fee
    K->>W: sign
    W-->>K: Signed transaction
    Note over K: Checks that it was signed for this account and network
    K->>N: Send, then wait until it is settled
    N-->>K: Result
    K-->>A: hash, at, value
  end
```

*Figure 1. One signature, and only for something that would work.*

The line can change between the check and the settlement. The network then refuses, nothing moves, and you get a `RefusedLate`. A signer made with `keySigner` tries again by itself, a wallet is asked only once.

## Read

Methods of `Ebb`. None needs a signature.

| Call | Gives |
| --- | --- |
| `price()` | The fund's price, when it was set and until when it counts |
| `line()` | Everyone waiting to buy and to sell, with what they can still pay or deliver |
| `quote(shares, seller?)` | Who would buy, the cost in bps, the fee and what you get |
| `balances(who)` | Shares of this fund, and USDC |
| `holdings(who, codes?)` | USDC, and the shares in every fund. `null` means the account was never set up for it |
| `events(cursor?)` | What happened in the contracts. The network keeps about 7 days |
| `trades(events, account)` | The same as one account's sales and purchases, newest first |

`txUrl`, `accountUrl` and `contractUrl` give links to the explorer.

## Trade

Methods of `Ebb`. Each asks the signer once and answers with `{ hash, at, value }`.

| Call | What it does |
| --- | --- |
| `openAccount(signer)` | Test money, trustlines and the approval of every fund. Call it again to refill |
| `exit(signer, quote, minUsdc)` | Sells everything now, or nothing |
| `placeAsk(signer, shares, days?, toFund?)` | Waits for full-price buyers, 7 days by default. With `toFund` the fund pays for what is left at the end |
| `placeBid(signer, usdc, base, rate, days?)` | Waits to buy for 1, 7 or 30 days. `base` and `rate` are the discount in bps, 0 and 0 is the full price |
| `cancelAsk(signer, id)`, `cancelBid(signer, id)` | Takes your order out of the line |
| `cashIn(signer, id)` | Lets the fund pay for an order that has ended. The seller is paid, whoever signs |
| `cross(signer, ask, bid)` | Matches two orders at the full price |
| `redeem(signer, shares)` | Hands shares back to the fund |

An order needs an allowance that covers all your open orders until the last one ends. The SDK works it out and it goes along in the same signature.

## Pay out on another network

Base, Ethereum, Arbitrum, Optimism, Polygon and Avalanche, through Circle's CCTP V2.

```ts
import { delivery, deliveryFee, sellAndSend } from "@ebb/sdk";

const fee = await deliveryFee("base");
const sold = await sellAndSend(ebb, me, quote, quote.out * 0.999, { network: "base", to: "0x...", fee });
const where = await delivery(sold.hash);                     // ask again until `arrived` is a transaction
```

| Call | What it does |
| --- | --- |
| `sellAndSend(ebb, signer, quote, minUsdc, going)` | Sells and sends in one transaction. If either half is refused, neither happens |
| `sendAway(ebb, signer, amount, going)` | Sends USDC that is already in the wallet |
| `deliveryFee(network)` | What Circle takes right now. The signer allows a fifth more, because gas prices move |
| `payoutReserve(ebb)` | The most one payment can be on testnet |
| `delivery(hash)` | Whether it has arrived, with the transaction on the other network |
| `evmAddress(text)` | The address as bytes, or `null` when it has a typo |

## For lenders

```ts
import { depth } from "@ebb/sdk";

const now = await depth(ebb, 10_000, 50);                    // at most 0.5% off
console.log(now.sellable, now.atNav, now.out);               // shares that would sell, USDC at full price, what you get
```

The rest talks to our **DEMO** lending market, which lives on testnet only:

| Call | What it does |
| --- | --- |
| `lendTerms(ebb)`, `borrowLimit(ebb, shares)` | The market's rules, and the most it lends right now |
| `borrow(ebb, signer, shares, usdc)` | Leaves the shares with the market. The value is the loan's number |
| `loanOf(ebb, id)`, `isHealthy(ebb, id)` | The loan, or `null` once it has ended, and whether it is still within its limit |
| `repay(ebb, signer, id, max)` | Pays it back. What is left of `max` comes back at once |
| `liquidate(ebb, signer, id)` | Sells a bad loan's shares through Ebb. Anybody may sign |

## When Ebb says no

Every refusal is an `EbbError`. The message is ready to show to a visitor.

```ts
try {
  await ebb.exit(me, quote, quote.out * 0.999);
} catch (e) {
  if (e instanceof EbbError && e.code === 300) { /* get a new quote */ }
}
```

| Field | Example |
| --- | --- |
| `message` | This price ran out. Get a new one. |
| `code` | `300`, or nothing when it was not one of our contracts |
| `reason` | `QuoteExpired` |

All codes are in [the contract guide](../../docs/API-CONTRACT.md#5-errors), all sentences in [`src/errors.ts`](src/errors.ts).

## Check instead of believe

| Call | What the network says |
| --- | --- |
| `lastReport(ebb)` | The last price, and what each registered key signed for it |
| `codeHashes(ebb, ids)` | The fingerprint of the program each contract runs |
| `lastSale(ebb)` | The newest sale of all |
| `attempt(ebb, kind)` | Runs one of six bad sales against the live contract, without sending it, and returns the refusal |
| `tryPastFrozen(ebb)`, `sellPastFrozen(ebb, signer)` | Sells while the first buyer in line is frozen by the fund, as a test or for real. It throws if the frozen one bought |

## What you can import

| Path | What is in it |
| --- | --- |
| `@ebb/sdk` | Everything above |
| `@ebb/sdk/deployment.json` | The addresses on testnet |
| `@ebb/sdk/story.json` | The transactions on the Proof page |
| `@ebb/sdk/funds` | The 19 funds: who runs them, what they own, where the price comes from |
| `@ebb/sdk/networks` | The six networks and the payout calls |
| `@ebb/sdk/orders` | Real BENJI orders that wait on Stellar mainnet, read only |

## Run it

Needs Node 26. There is no build step. From the root of the repository:

```sh
npm ci
npm test -w @ebb/sdk             # 87 tests, without a network
npm run typecheck -w @ebb/sdk
```

`src/specs.json` holds the contracts' interfaces. `npm run contracts` writes it, so don't edit it by hand. `deployment.json` and `story.json` come from [the server's scripts](../../apps/api/README.md#your-own-ebb-on-testnet).

## Folder structure

```text
src/
  ebb.ts          the Ebb class: read and trade
  chain.ts        simulate, sign, send and wait
  networks.ts     payouts on other networks
  errors.ts       every refusal, in words
  trades.ts       from events to one account's history
  funds.ts        the 19 funds, and what the demo buyers bid
  orders.ts       real BENJI orders on mainnet
  proof.ts        what the network itself says
  lab.ts          the six bad sales, and the frozen buyer
  lend.ts         depth, and the demo lending market
  units.ts        from numbers to 7 decimals and back
test/
```
