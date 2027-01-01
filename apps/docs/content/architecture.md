# Architecture

The app talks to the contracts directly. The server signs prices and runs the demo buyers, and never touches a visitor's money.

## The parts

| Part | What it does | Folder |
| --- | --- | --- |
| Web app | The site and the app, in Next.js | `apps/web` |
| SDK | Every call the app and the server make to the contracts | `packages/sdk` |
| Server | Signs prices, keeps demo buyers in line, keeps history | `apps/api` |
| Contracts | Matching, settlement, the price check and payouts | `contracts` |
| Docs | This site | `apps/docs` |

## Who calls whom

| From | To | What for |
| --- | --- | --- |
| Web app, through the SDK | `ebb_book`, `payout_desk` | Trades, signed by the visitor |
| Web app | Server | History, and a test buyer or seller |
| Server | `nav_guard` | Signed prices |
| `ebb_book` | `nav_guard` | The price and how long the fund stays closed |
| `ebb_book` | The fund | Redeems what nobody bought |
| `payout_desk` | Circle CCTP V2 | Sends USDC to another network |

## If the server is down

Selling, buying, cancelling and redeeming still work, as long as the last price is fresh and buyers are in line. History comes straight from the network and goes back about 7 days. New prices and reserve refills stop.

## Why Stellar

- **Real funds are here.** BENJI, USDY, USTRY, CETES and TESOURO are Stellar assets.
- **A sale is one transaction.** Shares, money, fee and even the payment to another network happen together or not at all.
- **Quantum-safe signatures in contracts.** Since Protocol 30 a contract can check ML-DSA-65.
- **Circle's own bridge.** CCTP V2 runs on Stellar, so USDC moves without a wrapped token.
