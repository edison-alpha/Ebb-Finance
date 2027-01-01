<h1 align="center">Ebb</h1>

<p align="center"><b>Your fund is closed until Monday. Sell tonight, if a buyer is there.</b></p>

<p align="center">
  <a href="https://www.youtube.com/watch?v=DBXgy0oNJh8"><b>Watch the video</b></a> &nbsp;·&nbsp;
  <a href="https://ebb-finance-six.vercel.app"><b>Try the app</b></a> &nbsp;·&nbsp;
  <a href="https://ebb-finance-six.vercel.app/proof"><b>Attack a sale</b></a> (no wallet) &nbsp;·&nbsp;
  <a href="https://ebb-finance-six.vercel.app/live"><b>Watch mainnet orders</b></a> &nbsp;·&nbsp;
  <a href="#evidence-on-chain"><b>Check the evidence</b></a> &nbsp;·&nbsp;
  <a href="contracts/"><b>Browse the contracts</b></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/network-Stellar%20testnet-4a34f0" alt="Network: Stellar testnet">
  <a href="https://github.com/edison-alpha/Ebb-Finance/actions/workflows/tests.yml"><img src="https://github.com/edison-alpha/Ebb-Finance/actions/workflows/tests.yml/badge.svg" alt="Tests"></a>
  <a href="https://github.com/edison-alpha/Ebb-Finance/actions/workflows/mutants.yml"><img src="https://github.com/edison-alpha/Ebb-Finance/actions/workflows/mutants.yml/badge.svg" alt="Mutants"></a>
  <a href="https://github.com/edison-alpha/Ebb-Finance/actions/workflows/proof.yml"><img src="https://github.com/edison-alpha/Ebb-Finance/actions/workflows/proof.yml/badge.svg" alt="Proof"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-4a34f0" alt="License: MIT"></a>
</p>

<img width="1734" height="907" alt="Ebb Finance: a wave, and a small sailing boat" src="https://github.com/user-attachments/assets/786289c6-d351-4483-a808-aeb603a85be4" />

**Ebb lets people who leave a tokenized fund swap with people who join it, at the fund's own price, at any hour.** If you choose, the fund pays for what no buyer takes, once it opens.

Funds only pay you back in office hours. On Ebb you sell at any hour, in one signature, and get USDC on Stellar or on six other networks. *No pool, no loan, nothing to repay.*

[![The landing page: your fund is closed, get paid anyway. Coins fly from a closed vault into a bowl.](docs/images/banner.png)](https://ebb-finance-six.vercel.app)

Everything here serves that one sale:

| [Sell now](#sell-now) | [Full price](#full-price-the-fund-pays-for-the-rest) | [Buy](#buy) | [Send](#paid-out-on-another-network) | [Real prices](#real-prices) | [For lenders](#lending-against-fund-shares) |
| --- | --- | --- | --- | --- | --- |
| Paid in seconds, day or night. You see the cost before you sign | Wait for a buyer until a time you pick. After that the fund pays, without a fee | Get in at full price, or ask for a discount. Your USDC stays in your wallet until someone sells | One signature sells the shares and pays you on Base, Ethereum and four more | 19 funds at what they are really worth, each with a chart and its source | See who would buy the collateral right now, before you lend |

**Ebb is the exit layer lenders call.** Other exits keep a pool of dollars waiting for sellers. Ebb keeps a line of people waiting to buy. So a lender can see, before it lends, exactly who would buy the collateral on a Sunday, and when the loan goes bad it is repaid from that line, at the full price when a full-price buyer is there. [How lenders use it](#lending-against-fund-shares), shown on testnet with a lending market of our own.

**Why it works:** people who leave and people who join wait at the same time, for the same fund. Ebb introduces them in one transaction, so nobody has to set money aside in advance.

Live on Stellar testnet with test money. Built for Stellar Hacks: Full Orbit.

**One order, two payers.** A test seller offered 5,000 BENJI at the full price:

| Who paid | Shares | The seller received | Transaction |
| --- | ---: | ---: | --- |
| A buyer in line | 4,000 | 3,999.60 USDC, after the 0.40 fee | [`701fbf50`](https://stellar.expert/explorer/testnet/tx/701fbf5058814089065e20b615ae4ad01710c4cfaafc2daf918ebb93946c0958) |
| The fund, 75 seconds later, with no fee | 1,000 | 1,000.00 USDC | [`f94764ec`](https://stellar.expert/explorer/testnet/tx/f94764ec62be3df70124af0357eb412b2d164c5fc2778697a6dc5916ca765b13) |

Our test fund pays at once. A real one would take about a business day, would have to approve Ebb first, and could refuse.

## Contents

1. [The problem](#the-problem)
2. [How Ebb answers it](#how-ebb-answers-it)
3. [Try it in three minutes](#try-it-in-three-minutes)
4. [What you can do](#what-you-can-do)
5. [Lending against fund shares](#lending-against-fund-shares)
6. [Why a sale is safe](#why-a-sale-is-safe)
7. [Under the hood](#under-the-hood)
8. [Evidence on chain](#evidence-on-chain)
9. [Real and simulated](#real-and-simulated)
   - [Known limits](#known-limits)
10. [For judges](#for-judges)
11. [Run it](#run-it)
    - [Project structure](#project-structure)
12. [What comes next](#what-comes-next)
    - [With a real fund](#with-a-real-fund)
    - [Roadmap](#roadmap)
    - [Questions we get](#questions-we-get)
13. [How it was built](#how-it-was-built)
14. [Licence](#licence)

## The problem

A tokenized fund share moves at any hour, but the fund only settles on business days. So people who leave and people who join wait at the same time, for the same fund, and nobody introduces them.

You can watch it happen. The app's **Live** page reads Franklin Templeton's BENJI from Stellar mainnet and shows who is waiting at this moment. Our replay of about 120 days ([method and limits](evidence/README.md)) says how often it matters:

- 98 sellers had to wait. **76 of them waited at the same time as a buyer.** That is not 76 sales: 40 could have been filled completely, 27 of them at once.
- 38 of the 70 sales up to $10,000 could have been filled completely, at full price.
- By value it is only 1%, because one $25 million sale outweighs the rest. Ebb is for small and medium sales first.

**Who feels it:** somebody with cash in a tokenized fund who needs dollars on a Friday night, and would have to wait until Monday.

## How Ebb answers it

| | Exit pool | Loan against shares | Ebb |
| --- | --- | --- | --- |
| Where the dollars come from | Money set aside in advance | Money set aside in advance | A person who wants the fund anyway |
| Who has to be paid for waiting | The pool's owners | The lenders | Nobody, for the part sold at full price |
| What the seller keeps | Dollars | The shares, and a debt | Dollars, nothing to repay |
| When nobody is on the other side | Works while the pool has money | Works while the pool has money | The fund pays for the rest at the time the seller chose, at full price |

A seller first meets people who want to join, at full price minus a 0.01% fee. What is left goes to trading firms that ask for a discount, and the contract works that discount out from how long the fund stays closed.

In short, for a visitor:

```mermaid
flowchart TD
  A([Open the app]) --> B[Connect a wallet, or pick Instant account]
  B --> C[Get test shares and test USDC]
  C --> D{Sell or buy?}

  D -->|Sell| E{When do you want the money?}
  E -->|Now| F{Where?}
  F -->|Stellar| G[Sell now, paid in seconds]
  F -->|Another network| H[Sell and send, one signature]
  E -->|I can wait, for full price| I[Place a sell order]
  I --> J{Does a buyer come?}
  J -->|Yes| K[The buyer pays full price]
  J -->|No, and you set a time| L[The fund pays full price]
  J -->|No, and you set none| M[The order ends, you keep your shares]

  D -->|Buy| N[Place a buy order]
  N --> O{Does a seller come?}
  O -->|Yes| P[You get the shares]
  O -->|No| Q[The order ends, you keep your USDC]
  P --> R[Keep them, sell them, or redeem them at the fund]

  G --> S([USDC in your wallet])
  K --> S
  L --> S
  R --> S
  S -.->|send it on| H
  H --> U([USDC on the other network])
```

*Figure 1. Every path ends with USDC in your wallet, or with your shares still there.*

### What the issuer gains

Ebb needs the fund's approval, so the issuer has to want this too.

- **Fewer orders to settle.** When somebody who leaves meets somebody who joins, the shares change owner and neither order reaches the fund. In our [replay](evidence/README.md) of sales up to $10,000, that would have covered 47.5% of the waiting value, or 44.9% when larger sellers stand in the same line.
- **The rules stay the fund's.** Only wallets it has approved can trade, at its own price. If it freezes a buyer, Ebb passes over them.
- **Shares that are easier to hold.** Holders can leave on a weekend when a buyer is waiting, and a lender can see the buyers before it accepts the shares as security.

**What we would ask for:** approve one contract as a holder, and accept shares back from it. This is our own reasoning: no issuer has confirmed it yet. [More on a real fund](#with-a-real-fund).

### The sums

You can check every figure in the app with these. 1 bps is 0.01%.

| What | How | Example |
| --- | --- | --- |
| A firm's discount | fixed part + yearly rate × hours until the fund pays ÷ 8,760 | 1 + 300 × 88 ÷ 8,760 = 4.01 bps |
| What the buyer pays | shares × price × (1 − discount) | 10,000 × 1 × (1 − 0.000401) = 9,995.99 USDC |
| What the seller gets | what the buyer pays − 0.01% of shares × price | 9,995.99 − 1.00 = 9,994.99 USDC |
| The most our demo market lends | the smaller of 90% of shares × price, and what Ebb would pay for the shares now | 100 BENJI: the smaller of 90.00 and 99.99 = 90.00 USDC |
| The debt in our demo market | loan × (1 + 1% × minutes) | 89.10 passes 90.00 after 61 seconds |

Somebody who wants in at the full price has a discount of 0, so 10,000 BENJI then bring 9,999.00 USDC. The code is in [`math.rs`](contracts/ebb_book/src/math.rs) and [`lend_demo`](contracts/lend_demo/src/lib.rs).

## Try it in three minutes

1. Open [Proof](https://ebb-finance-six.vercel.app/proof). It lists the contracts, what is real and what we made up. **You see** the reserve for other networks and "Our server is up".
2. On the same page, press **Try this bad sale**. **You see** the live contract refuse it, with its reason. Nothing is signed.
3. Open [Live](https://ebb-finance-six.vercel.app/live). **You see** how many real BENJI orders wait on Stellar mainnet at this moment, and what they are worth. Just after the fund has paid, the line can be empty; the page then shows the last five days.
4. Open [Trade](https://ebb-finance-six.vercel.app/exit?amount=100), press **Connect wallet**, then **Instant account**, and sell 100 BENJI. **You see** the cost before you confirm, and the USDC in your account a few seconds later, with the transaction.
5. Sell 100 BENJI again, but pick **Base** under "You receive". Any address of yours will do. **You see** "Arrived on Base" within about 20 seconds, with a transaction on each network.

### And in one more minute: a loan that repays itself

1. Open [For lenders](https://ebb-finance-six.vercel.app/lenders). No wallet needed. **You see** what 10,000 BENJI would fetch right now, read from the contract. Move the slider or pick another fund, and the tank fills or empties.
2. Further down, press **Borrow against 100 BENJI**. **You see** the debt grow at a DEMO rate of 1% a minute.
3. After about a minute the debt passes its limit, and **Liquidate it** lights up. Press it. **You see** who bought the shares, that the debt is repaid, and what went back to the borrower.
4. Open the transaction. The same figures stand in its `liquidated` event.
5. On [Proof](https://ebb-finance-six.vercel.app/proof), pick the last line of the slip, **Buyer: frozen by the fund**. **You see** "Still sold": the contract passes over the frozen buyer.

With two more minutes, watch the fund pay. In Trade pick **USTRY**, where none of our test buyers bids the full price, then **Full price** and **In 2 minutes**. The order counts down, and Activity then shows "Paid by the fund. Full price, no fee". You sign once.

## What you can do

### Sell now

![Trade: 5,000 USDY worth $5,793.82 pay 5,793.24 USDC right away.](docs/images/trade.png)

People who want the fund buy first, at full price. Trading firms take the rest at a small discount, which grows with the time the fund stays closed. Everything after the signature is one transaction.

```mermaid
sequenceDiagram
  actor S as Seller
  participant W as Web app
  participant B as ebb_book
  participant G as nav_guard
  participant P as Buyers' wallets

  S->>W: Types an amount
  W->>B: quote (free, nothing signed)
  B->>G: nav, payout_wait
  G-->>B: Price, and how long the fund stays closed
  B-->>W: Who buys, what it costs, what you get
  S->>W: Confirms and signs, with a minimum
  W->>B: exit
  B->>G: nav, payout_wait
  Note over B,G: Refused if the price is out of date
  loop At most 4 buyers, the cheapest for the seller first
    B->>P: Shares, taken from the seller
    P->>B: USDC
  end
  B->>S: All the USDC, minus the 0.01% fee
  Note over B: Undone if not every share is sold, the seller gets less than<br/>the minimum, or the book holds more or less than before
  B-->>W: Sold
  W-->>S: Receipt with the transaction
```

*Figure 2. Selling now.*

### Full price, the fund pays for the rest

A sale does not depend on a buyer turning up. The seller places one order at full price and picks a time, normally when the fund next takes shares. Until then buyers can take it. After that `cash_in` hands what is left to the fund and pays the seller, and Ebb takes no fee for that part.

- **One signature.** Anyone can call `cash_in` once the time has come, so the seller doesn't have to return. Our server does it within about a minute, and the app has a button in case it is down.
- **The money can only go to the seller.** The contract measures what the fund really paid. Under 99% of the price it undoes everything.
- **The shares stay in the seller's wallet** until a buyer or the fund pays, and the order can be cancelled.

There is no pool. Bids are promises: the money stays in the buyer's own wallet until a sale happens, and Ebb ends every sale holding exactly what it held before.

```mermaid
sequenceDiagram
  actor S as Seller
  participant B as ebb_book
  participant P as Full-price buyers
  participant A as Anybody (normally our server)
  participant G as nav_guard
  participant F as The fund

  S->>B: place_ask, with a time to go to the fund
  Note over S,B: The shares stay in the seller's wallet
  B->>P: Meets buyers already waiting
  P-->>S: USDC at full price, minus 0.01%
  opt A buyer comes before the time is up
    P->>B: place_bid
    B-->>P: Shares
    P-->>S: USDC at full price
  end
  Note over S,F: The time has come, and some shares are left
  A->>B: cash_in
  B->>G: nav
  G-->>B: Price
  B->>F: Hands in the shares
  F-->>S: USDC at full price, no fee for Ebb
  Note over B: Undone if the fund paid less than 99% of the price
```

*Figure 3. One order, first for buyers and then for the fund.*

### Buy

A buyer names an amount and a price. The USDC stays in their own wallet until a sale happens.

```mermaid
flowchart TD
  A[Type how much USDC to spend] --> B{Which price?}
  B -->|Full price| C[place_bid]
  B -->|With a discount| D[place_bid<br/>The discount grows with the time the fund stays closed]
  C --> E{Is a seller waiting?}
  E -->|Yes| F[Meets at once, at full price]
  E -->|No| G[The order waits. The USDC stays in your wallet]
  D --> G
  G --> H{A seller sells now?}
  H -->|Yes| I[Full-price orders are served first,<br/>then the smallest discount]
  H -->|No, time is up or you cancel| J([Nothing was spent])
  F --> K([Shares in your wallet])
  I --> K
```

*Figure 4. Buying.*

### Where the liquidity comes from

Every fund has its own line of buyers, and the Funds page shows how many dollars stand ready in each. Anybody can add to it: a buy order with a discount is what a market maker does, without handing money to a pool. The USDC stays in the buyer's wallet, and one wallet can stand in line in several funds at once.

On testnet our own three accounts keep about $7.5 million of test money in line over all funds. In each fund that is more than a new account's 250,000 shares are worth, so a visitor can always sell everything. A test checks this. On mainnet the lines would be as deep as the real buyers make them.

### Paid out on another network

![8,998.43 USDC from a sale on Stellar arrived on Arbitrum, with a transaction on each side.](docs/images/arrived.png)

Pick a network, type an address there, sign once. If the network, the address, the fee or the reserve is wrong, the whole transaction fails and **the shares are not sold**.

```mermaid
sequenceDiagram
  actor S as Seller
  participant D as payout_desk
  participant B as ebb_book
  participant C as Circle CCTP V2
  participant N as Other network

  S->>D: sell_and_send: shares, minimum, network, address
  rect rgba(128, 128, 128, 0.15)
    Note over S,C: One Stellar transaction, all or nothing
    D->>B: exit, with the money going to the desk
    B-->>D: Test USDC from the buyers
    Note over D: Checks the network, address, fee and reserve,<br/>and swaps one for one into Circle's USDC
    D->>C: Burns the USDC (deposit_for_burn_with_hook)
  end
  C->>C: Signs the burn
  C->>N: Mints, and pays the gas from the fee
  N-->>S: USDC at the seller's address
```

*Figure 5. Sold on Stellar, paid out on Base, Ethereum, Arbitrum, Optimism, Polygon or Avalanche.*

- **No gas and no second wallet** on the other side: Circle delivers and takes its fee from the amount. The app shows the least that will arrive.
- **No limit of its own.** On testnet a payment cannot be more than the reserve holds. The server refills it and shows it at [`/health`](https://api.ebb.eaco1.xyz/health).
- **The reserve is only there on testnet**, because buyers pay in our own test dollar. With Circle's USDC on mainnet, the swap and the reserve go.

### Real prices

![Choosing a fund: the card for USDY shows $1.1588, its last three months and what it pays a year.](docs/images/hover.png)

Every share trades at what the real fund is worth. Each fund has a page with its price, a year of history, its figures and where the price comes from.

![The page of CETES: $0.0599, a year of prices, what it owns, what selling costs this week and who is buying.](docs/images/fund.png)

| Fund | Run by | Price comes from | Checked against |
| --- | --- | --- | --- |
| BENJI | Franklin Templeton | Always $1, by the fund's own rules | |
| USTBL | Spiko | [Chainlink's feed](https://etherscan.io/address/0x477e363c51Ab0C4D13B22CD6B57D56d4a3Cb7Abe) of the fund's price | DefiLlama |
| USDY | Ondo Finance | [Ondo's own contract](https://etherscan.io/address/0xA0219AA5B31e65Bc920B5b6DFb8EdF0988121De0) on Ethereum | DefiLlama |
| USTRY, CETES, TESOURO | Etherfuse | [Etherfuse](https://api.etherfuse.com/lookup/bonds/cost) | Reflector |
| GILTS, EUROB | Etherfuse | [Etherfuse](https://api.etherfuse.com/lookup/bonds/cost) | DefiLlama |
| SPKCC | Spiko | [Spiko's own API](https://public-api.spiko.io/v0/net-asset-values/SPKCC/latest) | DefiLlama |
| SAFO | Spiko and Amundi | [Spiko's own API](https://public-api.spiko.io/v0/net-asset-values/SAFO/latest) | DefiLlama |
| EUTBL, UKTBL, eurSPKCC | Spiko | Spiko's own API, in dollars at the European Central Bank's rate | DefiLlama |
| eurSAFO, gbpSAFO, chfSAFO | Spiko and Amundi | Spiko's own API, in dollars at the European Central Bank's rate | DefiLlama |
| deJTRSY, deJAAA | Janus Henderson and Centrifuge | [Centrifuge's API](https://api.centrifuge.io) | DefiLlama |
| WTGX | WisdomTree | Always $1, by the fund's own rules | |

We left out funds whose price we could not trust. The Nasdaq fund JQQQ is on Stellar too, but its published price was a month old.

```mermaid
flowchart LR
  subgraph FIRST["First source"]
    E1["Etherfuse<br/>USTRY, CETES, TESOURO"]
    E5["Etherfuse<br/>GILTS, EUROB"]
    E6["Spiko<br/>8 more funds"]
    E7["Centrifuge<br/>deJTRSY, deJAAA"]
    E2["Chainlink feed<br/>USTBL"]
    E3["Ondo's contract<br/>USDY"]
    E4["$1 by the fund's rules<br/>BENJI, WTGX"]
  end
  subgraph SECOND["Second source"]
    R["Reflector"]
    L["DefiLlama"]
  end

  E1 --> C
  R --> C
  E2 --> C
  E3 --> C
  E5 --> C
  E6 --> C
  E7 --> C
  L --> C
  C{"Less than<br/>1% apart?"}
  C -->|No| X([No new price])
  C -->|Yes| K["Server signs with 3 keys<br/>Ed25519 and ML-DSA-65 each"]
  E4 --> K
  K --> G{"nav_guard<br/>2 signers or more, both signatures good,<br/>newer than the last,<br/>at most 2% from the last"}
  G -->|No| X2([Refused])
  G -->|Yes| P[("Price on Stellar")]
  P --> Q["Selling, buying, cash_in<br/>and redeeming all use it"]
  P -->|Next price is overdue| Z([Nobody can trade on it])
```

*Figure 6. From the source to the contract.*

While one of the two sources is silent, the other counts alone. The server publishes after each closing, or when the real price has moved by 0.5%. A larger move takes several steps of 2%. All three signing keys are ours, so on testnet they show how the check works, not that the price is independent.

### Quantum readiness

| Part | State |
| --- | --- |
| Fund prices | Done. `nav_guard` checks signatures itself, so it was the part at risk. Every price source now signs each price with Ed25519 and with ML-DSA-65, and the contract needs both. Forging one is not enough |
| New keys | Done. The admin can replace a source's keys without a new contract |
| Selling, buying, cancelling | No change needed in `ebb_book`. It uses `require_auth`, so it leaves the kind of signature to the account. A smart account with ML-DSA keys should work, but we have not tested one |
| Ordinary wallets, and our own admin and API accounts | Not yet. They sign with Ed25519 until Stellar adds quantum-safe signers for them, planned for 2027 |

The contract keeps only a hash of each ML-DSA key, because the key itself is 1,952 bytes. The key travels with the price.

## Lending against fund shares

![Lenders: 10,000 BENJI would bring 9,999.00 USDC right now. A tank of water with fish shows that all of it has a buyer.](docs/images/lenders.png)

A lender that takes fund shares as security has one worry: on a Sunday the fund is closed, so who buys them when the loan goes bad? Ebb answers that before the loan is made.

```mermaid
sequenceDiagram
  actor O as Borrower
  actor A as Anybody
  participant L as Lending market (our DEMO)
  participant B as ebb_book
  participant P as People who want in

  O->>L: borrow, with 100 shares as security
  L->>B: depth: what would these fetch right now?
  B-->>L: At full price, from trading firms, and in total
  L-->>O: USDC, at most 90% of the full price<br/>and never more than Ebb can sell the shares for
  Note over L: Interest runs until the debt is over the limit
  A->>L: liquidate
  L->>B: exit, all the shares or none
  B->>P: Shares
  P-->>B: USDC
  B-->>L: USDC, minus the 0.01% fee
  L-->>O: Whatever is left after the debt
```

*Figure 7. One loan, from start to end.*

| | |
| --- | --- |
| **One question** | [`depth(fund, shares, max_discount_bps)`](contracts/ebb_book/src/lib.rs) reads the live line. Any contract can call it |
| **One sale** | `exit`, the same call every seller uses. The lender needs no permission from us, only the fund's approval to hold its shares |
| **Too few buyers** | The whole liquidation fails and changes nothing. The loan stays open, and anybody can try again later. It never sells in parts, and never below the market's own limit |

![A demo loan that went bad: 100 BENJI sold through Ebb, 90.14 USDC of debt repaid, 9.85 back to the borrower.](docs/images/loan.png)

The loan in this picture is [this transaction](https://stellar.expert/explorer/testnet/tx/ae6cda2d06c7aa82bf9260c2b779f7c6063cb9b7baa8f7f9dc559797eb41f800). You can run one yourself on the [Lenders page](https://ebb-finance-six.vercel.app/lenders), without a wallet.

We ran it before that too: a loan of our own went bad, and [this one transaction](https://stellar.expert/explorer/testnet/tx/610257ad517c5f631cf0be549ce7c894f295d2943a85e08ea882f09ab41a2796) sold 100 BENJI, 100.00 USDC of it at the full price, repaid 90.14 USDC and sent 9.85 back to the borrower. Bad debt: 0.

**What is real and what is not**

| Part | Status |
| --- | --- |
| `depth` and `exit` in `ebb_book` | **Real** contract on testnet, with tests |
| A sale past a buyer the fund has frozen | **Real** transaction on testnet: [`e6801ee2`](https://stellar.expert/explorer/testnet/tx/e6801ee20fbfdb23f9c51d9fdc341d076aab8b2e08f07d9f9e682d86a57ba4f1) |
| `lend_demo`, its USDC and its 1% a minute | **Demo.** A small market of our own, to show the calls. Not a product |
| Blend or another live lending market using `depth` | **Story only.** Nothing is built, and nobody has agreed to it |
| Loans that pay out on another network | **Story only.** Payouts of sales are real, loans are not connected to them |
| Real lenders, real issuers | **Story only.** There are none yet |

**The limits.** Orders are promises, so a buyer can cancel between the loan and the liquidation. Two loans at the same time count on the same buyers. And a loan that nobody liquidates in time can still end with bad debt, which the receipt then shows. [More in the contracts guide](contracts/README.md#for-lenders).

## Why a sale is safe

| What could go wrong | What stops it | Where |
| --- | --- | --- |
| Selling at an old price | Refused, `NavStale #200` | [`nav_guard`](contracts/nav_guard/src/lib.rs) |
| A forged price | At least two known signers, each with Ed25519 and ML-DSA-65. Unknown signers get `BadSignature #204` | [`nav_guard`](contracts/nav_guard/src/lib.rs) |
| A price that jumps | More than 2% from the last one is refused, `NavStep #201` | [`nav_guard`](contracts/nav_guard/src/lib.rs) |
| The seller gets less than agreed | Refused, `Slippage #301` | [`ebb_book`](contracts/ebb_book/src/lib.rs) |
| Only part of the shares is sold | Refused, `NoLiquidity #303`. All of it or nothing | [`ebb_book`](contracts/ebb_book/src/lib.rs) |
| Somebody the fund has not approved | Refused, `NotEligible #103` | [`ebb_book`](contracts/ebb_book/src/lib.rs) |
| Money stays behind in Ebb | The contract compares what it holds before and after, `BalanceChanged #500` | [`settle.rs`](contracts/ebb_book/src/settle.rs) |
| The fund pays too little | What arrived is measured. Under 99% everything is undone, `FundRefused #308` | [`settle.rs`](contracts/ebb_book/src/settle.rs) |
| The fund freezes a buyer | Ebb passes over them and sells to the next one. It holds nobody's shares or USDC, so nothing is stuck | [`freeze.rs`](contracts/tests/src/freeze.rs) |
| A payment to an address or network that cannot receive it | `BadRecipient #602` for the zero address, `BadNetwork #603` for a network we do not serve | [`payout_desk`](contracts/payout_desk/src/lib.rs) |

![Proof: a sale at a price from ten days ago is refused by the live contract with error 200, NavStale.](docs/images/proof.png)

The funds we made on testnet can freeze a wallet, but do not use clawback (taking shares back) yet. The five tests in [`freeze.rs`](contracts/tests/src/freeze.rs) run Ebb against a fund that does.

You can try seven rules yourself on the [Proof page](https://ebb-finance-six.vercel.app/proof). All error codes are in [the contract guide](docs/API-CONTRACT.md#5-errors).

### Tests

| Suite | Passing |
| --- | --- |
| [Contracts](contracts/tests/src), some against copies of eight real mainnet tokens | 549 |
| [SDK](packages/sdk/test) | 87 |
| [Server](apps/api/test) | 28 |
| [Mutants](contracts/MUTANTS.md): the contracts broken in one place at a time, and a test notices | 490 of 496 |

[Every run is on GitHub](https://github.com/edison-alpha/Ebb-Finance/actions).

## Under the hood

The app talks to the contracts directly. The server signs prices and runs the demo buyers, and never touches a visitor's money.

```mermaid
flowchart TB
  V([Visitor with a wallet or an instant account])
  WEB["Web app<br/>apps/web"]
  SDK["SDK<br/>packages/sdk"]
  API["Server<br/>apps/api"]
  SRC["Real prices<br/>Etherfuse, Chainlink, Ondo<br/>Reflector, DefiLlama"]
  MAIN["Stellar mainnet<br/>real BENJI orders, trades"]

  subgraph T["Stellar testnet"]
    BOOK["ebb_book<br/>orders, matching, settlement"]
    GUARD["nav_guard<br/>checks and keeps each price"]
    DESK["payout_desk<br/>sells and sends in one go"]
    FUNDS["mock_issuer, mock_funds<br/>stand-ins for the real funds"]
  end

  CIRCLE["Circle CCTP V2"]
  OTHER["Base, Ethereum, Arbitrum<br/>Optimism, Polygon, Avalanche"]

  V --> WEB --> SDK
  SDK -->|signed by the visitor| BOOK
  SDK -->|signed by the visitor| DESK
  WEB -.->|history, test buyer or seller| API
  WEB -.->|reads only| MAIN
  SRC --> API
  API -->|signed prices| GUARD
  API -->|demo bids, cash_in| BOOK
  BOOK -->|asks for the price| GUARD
  BOOK -->|redeems what nobody bought| FUNDS
  FUNDS -->|asks for the price| GUARD
  DESK -->|exit| BOOK
  DESK -->|burns USDC| CIRCLE --> OTHER
```

*Figure 8. The parts and who calls whom.* If the server is down, selling, buying, cancelling and redeeming still work, as long as the last price is fresh and buyers are in line. History then comes straight from the network and goes back a few days.

```mermaid
stateDiagram-v2
  [*] --> Waiting: Placed, what is left after the first match
  [*] --> Done: Filled at once
  Waiting --> Waiting: Partly filled
  Waiting --> Done: Filled
  Waiting --> Cancelled: The owner cancels
  Waiting --> Ended: Time is up
  Ended --> PaidByFund: cash_in, for a sale meant for the fund
  Ended --> Removed: Cleared from the line
  Waiting --> Removed: No money or shares behind it
  Done --> [*]
  Cancelled --> [*]
  PaidByFund --> [*]
  Removed --> [*]

  PaidByFund: Paid by the fund
```

*Figure 9. The life of an order. The contract enforces every step, not the app.*

### Why Stellar

- **Real funds are here.** BENJI, USDY, USTRY, CETES and TESOURO are Stellar assets. Our tests run against copies of them, with their issuers' own rules.
- **A sale is one transaction.** Shares, money, fee and even the payment to another network happen together or not at all.
- **Quantum-safe signatures in contracts.** Since Protocol 30 a contract can check ML-DSA-65 ([guide](https://developers.stellar.org/docs/build/quantum-readiness)). Every price on Ebb needs one.
- **Circle's own bridge.** CCTP V2 runs on Stellar, so USDC goes to other networks without a wrapped token.

## Evidence on chain

Everything below is a public transaction on Stellar testnet.

### Sold at the real price

Three sales of 5,000 shares through the live app, on 31 December 2026:

| Fund | Price of a share | Received | Transaction |
| --- | --- | --- | --- |
| USDY | $1.1588 | 5,792.81 USDC | [`973e2665`](https://stellar.expert/explorer/testnet/tx/973e266532f54c36a15341cf485e538361a2ddf773647f3380f38f58bfeb94b3) |
| USTBL | $1.1083 | 5,540.96 USDC | [`7b583e1b`](https://stellar.expert/explorer/testnet/tx/7b583e1bed11f469ff7e2422ee836f3482e28e76805be04bec20401273049727) |
| USTRY | $1.0854 | 5,424.47 USDC | [`17d0b51d`](https://stellar.expert/explorer/testnet/tx/17d0b51d67b67d24a11e4f75e6fc3ea1d95e2195d8076f71f9c664af632ffd28) |

### One holder, from start to end

| What happened | Transaction |
| --- | --- |
| A new holder gets approved and funded | [`ffe4e92c`](https://stellar.expert/explorer/testnet/tx/ffe4e92cd90059d7e2430a4f16c21ac2e20af3488d0c6228095660efd04eb5e7) |
| They sell 10,000 BENJI, to a waiting investor | [`0edf04a9`](https://stellar.expert/explorer/testnet/tx/0edf04a9889c5d628a154396e9f6d6bd7afdb6606a6549577b78149891e8cf82) |
| They offer 9,000 more at the full price | [`3a347c65`](https://stellar.expert/explorer/testnet/tx/3a347c65c9825a1461343641bee9ed05d2b4149d9092b555d608393261225903) |
| They place an order to buy for 2,000 USDC | [`f3902760`](https://stellar.expert/explorer/testnet/tx/f3902760671f775955b7d76cae68d0acb135d156dee5e6e37c6d2f0ede70461b) |
| Someone else sells, and that fills the order | [`76859548`](https://stellar.expert/explorer/testnet/tx/76859548801a4990b8ce0f67b2ef7a5b96f2934af3a0c2cd993b1b4dd3eb08d4) |
| They redeem those shares at the fund | [`c652ec5a`](https://stellar.expert/explorer/testnet/tx/c652ec5a3fb77ab8f6b1926b44a11bdc2407cd141be5ea3fc6d8884c68013b26) |
| They offer 5,000 to buyers until a set time, and to the fund after that | [`701fbf50`](https://stellar.expert/explorer/testnet/tx/701fbf5058814089065e20b615ae4ad01710c4cfaafc2daf918ebb93946c0958) |
| Nobody else came, so the fund pays for the rest | [`f94764ec`](https://stellar.expert/explorer/testnet/tx/f94764ec62be3df70124af0357eb412b2d164c5fc2778697a6dc5916ca765b13) |

### A loan that went bad

| What happened | Transaction |
| --- | --- |
| A test account borrows against 100 BENJI on our DEMO market | [`761108a2`](https://stellar.expert/explorer/testnet/tx/761108a23f26847938eaa3f1781d966fc297a796df4bc4a47a79f292d6245ecd) |
| The debt passes its limit, and the shares are sold through Ebb. Bad debt: 0 | [`610257ad`](https://stellar.expert/explorer/testnet/tx/610257ad517c5f631cf0be549ce7c894f295d2943a85e08ea882f09ab41a2796) |
| 100 shares are sold past a buyer the fund has frozen | [`e6801ee2`](https://stellar.expert/explorer/testnet/tx/e6801ee20fbfdb23f9c51d9fdc341d076aab8b2e08f07d9f9e682d86a57ba4f1) |

### Refused on purpose

The app asks the network first, so a bad sale normally never leaves your browser. These six were sent anyway:

| What we tried | Answer | Transaction |
| --- | --- | --- |
| Sell at a price from ten days ago | `NavStale #200` | [`f4b35a80`](https://stellar.expert/explorer/testnet/tx/f4b35a80bf6a048f84b78bbc81d15fdf4dae10240b5828d0b5f28887ff35ae38) |
| Sell from an account the fund has not approved | `NotEligible #103` | [`d07bf80b`](https://stellar.expert/explorer/testnet/tx/d07bf80b85127e1a1dbab4ba0ecc651388e5f48d1bd56980ce6ef5f41cabdaeb) |
| Use a quote that has run out | `QuoteExpired #300` | [`ff47509d`](https://stellar.expert/explorer/testnet/tx/ff47509d91ef86590e50c1fc5a6410d2512f70aae8157d7527b75c7e3e50fb51) |
| Pay the seller less than they agreed to | `Slippage #301` | [`eaabaa32`](https://stellar.expert/explorer/testnet/tx/eaabaa329f727375cd34b2b1569ee6951d82b38e8b5b6ea47dc054ebf8126669) |
| Sell more than the buyers want | `NoLiquidity #303` | [`e751a6fd`](https://stellar.expert/explorer/testnet/tx/e751a6fd2e8de216ad1dfd3510f0ebbb1880cb1fcf2878d9442c1b731c2940e0) |
| Leave some shares inside Ebb, with a fund that is broken on purpose | `BalanceChanged #500` | [`30d416d7`](https://stellar.expert/explorer/testnet/tx/30d416d725e587cf5168d0d2d91b9df7534521e266e52f3e718f58f2e6e88eb4) |

A robot on GitHub tries all six again [every three hours](https://github.com/edison-alpha/Ebb-Finance/actions/workflows/proof.yml), after it has opened a new account, sold, bought and sent USDC to Base. It also sells past a frozen buyer, and borrows until a loan goes bad and is liquidated. The [Proof page](https://ebb-finance-six.vercel.app/proof#robot) shows its last runs, also the failed ones.

### Paid out on six other networks

Six sales of 5,000 BENJI on 31 December 2026, one per network, at the same moment. The time is from the settled sale until Circle confirmed the delivery. Each sent between 4,998.35 and 4,999.50 USDC, and Circle may keep at most 0.10 USDC of it.

| Network | Sold and sent | Arrived | Seconds |
| --- | --- | --- | --- |
| Base | [Stellar](https://stellar.expert/explorer/testnet/tx/404066a90129f4989b43f3565d8e75bb62f51ceb4b427c022e76aea696b67829) | [Base](https://sepolia.basescan.org/tx/0x53bbb94250f65322eb67e5179d68a58fc1f40db43481b43dcb1a447de732307c) | 7 |
| Ethereum | [Stellar](https://stellar.expert/explorer/testnet/tx/15bf127000ee30b0a64031ef1131eee4c32ed8368ad83858791296fddef8452b) | [Ethereum](https://sepolia.etherscan.io/tx/0xcc0283e90b01cc6a6de00ea64f54a6c0606b2943d791e5ae94d088f2b6edd04e) | 13 |
| Arbitrum | [Stellar](https://stellar.expert/explorer/testnet/tx/735a7934d9d5a0fa17aeea077c8492c2a809e3f610b3e7788dca6f2b422e32ff) | [Arbitrum](https://sepolia.arbiscan.io/tx/0xd3833518275bd6d913c032b6745dd56a96fa9916f67973a5624d5265fbd7bae7) | 7 |
| Optimism | [Stellar](https://stellar.expert/explorer/testnet/tx/34b80acd8169e87266d73065eee07be26bf69e4763595182242e0ec63b976a0b) | [Optimism](https://sepolia-optimism.etherscan.io/tx/0xd1ef276698960ae6edc76ed71ad2706f30891fb98a12cbc060a3c8cd2fa9b0d2) | 9 |
| Polygon | [Stellar](https://stellar.expert/explorer/testnet/tx/a6e1bad79bb8b1d86ddb60e32840f48118748c56b151ec8a14b8e135525b2fb7) | [Polygon](https://amoy.polygonscan.com/tx/0x4c2d92716c45a32aefcf4efe1a7534663a425189e74732706f89a20f9f0e2051) | 9 |
| Avalanche | [Stellar](https://stellar.expert/explorer/testnet/tx/78cf2ab69f0d39a407364a10d22965718ec56e71a9e5f209adc975b120419e51) | [Avalanche](https://testnet.snowtrace.io/tx/0x7293186da022389811df8dd8858bcf0b9f66642dfc911d9a40948d6a403c8ceb) | 9 |

### Deployed contracts

<details>
<summary>All contract and fund token addresses</summary>

| Contract | Job | Address |
| --- | --- | --- |
| ebb_book | Orders, matching, settlement, `cash_in`, and `depth` for lenders | [`CBNMY6JFMUFCFEEQCRBHY53PQCFM6VVJHY4B72HICNIUXWPWK3XG6GQO`](https://stellar.expert/explorer/testnet/contract/CBNMY6JFMUFCFEEQCRBHY53PQCFM6VVJHY4B72HICNIUXWPWK3XG6GQO) |
| nav_guard | Checks who signed a price, how old it is and how far it moved | [`CCIOLEKR4J35Y7HGO2XNYDPISRRQX3H2SUJXI2RRFN2MUIGGFT6CBSV7`](https://stellar.expert/explorer/testnet/contract/CCIOLEKR4J35Y7HGO2XNYDPISRRQX3H2SUJXI2RRFN2MUIGGFT6CBSV7) |
| payout_desk | Sells and pays out on another network in one transaction | [`CDEJERCLNXYBJP4IAT5LJ4QXKBVPUHUNRQLL4PILK3GTHLXPTJJSB2PL`](https://stellar.expert/explorer/testnet/contract/CDEJERCLNXYBJP4IAT5LJ4QXKBVPUHUNRQLL4PILK3GTHLXPTJJSB2PL) |
| mock_issuer | Stand-in for the company behind BENJI, and for our test USDC | [`CDAYVUAM4J55VKAJWKWFJZRH7QY6RAI3WPZKLRBQNLHDQBWK6EIT7SL2`](https://stellar.expert/explorer/testnet/contract/CDAYVUAM4J55VKAJWKWFJZRH7QY6RAI3WPZKLRBQNLHDQBWK6EIT7SL2) |
| mock_funds | Stand-in for the other 18 funds | [`CBGCO2CJWNSW3ODPCYFC6L76SIVXPXYEPZRDIH3V7UMZVRXAH7ESEZSB`](https://stellar.expert/explorer/testnet/contract/CBGCO2CJWNSW3ODPCYFC6L76SIVXPXYEPZRDIH3V7UMZVRXAH7ESEZSB) |
| lend_demo (DEMO) | A small lending market of our own, to show how a lender uses Ebb | [`CDJAATC5FL7JMIJF7EC3MP2CT6YYRVCCLLMR5DICFXIOV3VFQJIH6ABI`](https://stellar.expert/explorer/testnet/contract/CDJAATC5FL7JMIJF7EC3MP2CT6YYRVCCLLMR5DICFXIOV3VFQJIH6ABI) |
| mock_funds, for BENJI | Where `cash_in` hands back BENJI | [`CBR2PH3CQC5JTEQYAHBGRWXLQHGP2KI2EKSWVQX6URUGDKIOQSLXMIKK`](https://stellar.expert/explorer/testnet/contract/CBR2PH3CQC5JTEQYAHBGRWXLQHGP2KI2EKSWVQX6URUGDKIOQSLXMIKK) |
| BENJI | Our test version of the fund by Franklin Templeton | [`CCUYGQCECHBUS4M5XMXTN22S34CT2QYAH7KSRR5BG7REYUI7ERYTFWC2`](https://stellar.expert/explorer/testnet/contract/CCUYGQCECHBUS4M5XMXTN22S34CT2QYAH7KSRR5BG7REYUI7ERYTFWC2) |
| USTBL | Our test version of the fund by Spiko | [`CC726B5L6KE2FB3WBEZHWCH6QMGVIKQAFGISLKI542KUVB2CDFDUKKU6`](https://stellar.expert/explorer/testnet/contract/CC726B5L6KE2FB3WBEZHWCH6QMGVIKQAFGISLKI542KUVB2CDFDUKKU6) |
| USDY | Our test version of the fund by Ondo Finance | [`CD2VD7MOOGVIMOSIPUG7WNXHBP6S2YLLSLZYL2BZLZCAE34IW4XWJJTM`](https://stellar.expert/explorer/testnet/contract/CD2VD7MOOGVIMOSIPUG7WNXHBP6S2YLLSLZYL2BZLZCAE34IW4XWJJTM) |
| USTRY | Our test version of the fund by Etherfuse | [`CBSRZ2623K2Z5KYYGDXWXSA47BRICOABFZ25EOHNAQ6UCUDCJGCTUPK6`](https://stellar.expert/explorer/testnet/contract/CBSRZ2623K2Z5KYYGDXWXSA47BRICOABFZ25EOHNAQ6UCUDCJGCTUPK6) |
| CETES | Our test version of the fund by Etherfuse | [`CDP72QE52KBPVUOERWJTYUNYFK7ECRPWIQCMZWRV2SO3R5HWWTPI5ADG`](https://stellar.expert/explorer/testnet/contract/CDP72QE52KBPVUOERWJTYUNYFK7ECRPWIQCMZWRV2SO3R5HWWTPI5ADG) |
| TESOURO | Our test version of the fund by Etherfuse | [`CDVTSMCGCGNRCNKP5JUXONUXE2GKQHGULSCEFNF7SXV7JLW7FI7V3G5T`](https://stellar.expert/explorer/testnet/contract/CDVTSMCGCGNRCNKP5JUXONUXE2GKQHGULSCEFNF7SXV7JLW7FI7V3G5T) |
| WTGX | Our test version of the fund by WisdomTree | [`CC6LWWSSIMLH3UEMSMQU7BORFQH7ZPTHOFDS7R22YHZOYZQM5TMGJS26`](https://stellar.expert/explorer/testnet/contract/CC6LWWSSIMLH3UEMSMQU7BORFQH7ZPTHOFDS7R22YHZOYZQM5TMGJS26) |
| SAFO | Our test version of the fund by Spiko and Amundi | [`CDDST6P3TE2O777WCAVRMQADBGSBJEHPJMFYCRWY334TTL2M24QAXELC`](https://stellar.expert/explorer/testnet/contract/CDDST6P3TE2O777WCAVRMQADBGSBJEHPJMFYCRWY334TTL2M24QAXELC) |
| SPKCC | Our test version of the fund by Spiko | [`CDQTHZJ6TBKLQGZO6AIY5TR3LIJRJWUHPAWGMUXQF72Z6AAUEP6AJV6M`](https://stellar.expert/explorer/testnet/contract/CDQTHZJ6TBKLQGZO6AIY5TR3LIJRJWUHPAWGMUXQF72Z6AAUEP6AJV6M) |
| EUTBL | Our test version of the fund by Spiko | [`CDXAQHOK2XIZQD4IZXHQRK6J2LJQNNEUU3UYVP5VZRJCCZDFGMOGJ7EU`](https://stellar.expert/explorer/testnet/contract/CDXAQHOK2XIZQD4IZXHQRK6J2LJQNNEUU3UYVP5VZRJCCZDFGMOGJ7EU) |
| UKTBL | Our test version of the fund by Spiko | [`CD3JZLHOLS4LIABOLOOVE3XVWP3CVVMGTBXY6YXYFDKKHY573XTF4CTQ`](https://stellar.expert/explorer/testnet/contract/CD3JZLHOLS4LIABOLOOVE3XVWP3CVVMGTBXY6YXYFDKKHY573XTF4CTQ) |
| eurSAFO | Our test version of the fund by Spiko and Amundi | [`CCX2CYXCCD6S2JGR4EXHWF6WSUAYWAGBHEONQYXBUSUQT4CTCSULZOI3`](https://stellar.expert/explorer/testnet/contract/CCX2CYXCCD6S2JGR4EXHWF6WSUAYWAGBHEONQYXBUSUQT4CTCSULZOI3) |
| gbpSAFO | Our test version of the fund by Spiko and Amundi | [`CBHRETBU4K2U4ZFWT6QFYARCZ2L3I2NWQBTCGQLMMFBG3GYCVUU2SB74`](https://stellar.expert/explorer/testnet/contract/CBHRETBU4K2U4ZFWT6QFYARCZ2L3I2NWQBTCGQLMMFBG3GYCVUU2SB74) |
| chfSAFO | Our test version of the fund by Spiko and Amundi | [`CDCSIL3TPLYXRMNELVHUUIVLE2XLKZB6E7NGI5I5BHMEVFMLNG5A6TGW`](https://stellar.expert/explorer/testnet/contract/CDCSIL3TPLYXRMNELVHUUIVLE2XLKZB6E7NGI5I5BHMEVFMLNG5A6TGW) |
| eurSPKCC | Our test version of the fund by Spiko | [`CD7ZCHG2N5NFEJY5JQS3A5RWIVJYGWXOFI7X2YOQPAZV5GMBRNUZK6A2`](https://stellar.expert/explorer/testnet/contract/CD7ZCHG2N5NFEJY5JQS3A5RWIVJYGWXOFI7X2YOQPAZV5GMBRNUZK6A2) |
| GILTS | Our test version of the fund by Etherfuse | [`CBVNIKYPGYM3ORXZ4M4T44JIM6EC7UGPSCRSPG6EHNPSOD2YGUPIMSXO`](https://stellar.expert/explorer/testnet/contract/CBVNIKYPGYM3ORXZ4M4T44JIM6EC7UGPSCRSPG6EHNPSOD2YGUPIMSXO) |
| EUROB | Our test version of the fund by Etherfuse | [`CAIDII76NEFEZ7UZ5DJUVU4MFFV3KRXEPYUG7RF3V2GIIMW6ZDEYMWM3`](https://stellar.expert/explorer/testnet/contract/CAIDII76NEFEZ7UZ5DJUVU4MFFV3KRXEPYUG7RF3V2GIIMW6ZDEYMWM3) |
| deJTRSY | Our test version of the fund by Janus Henderson and Centrifuge | [`CAD3Y7FCDAQVBABO3XCDEAZP2FUL4QNPSOLW4YA4XXLFHPGNC4MCXTWV`](https://stellar.expert/explorer/testnet/contract/CAD3Y7FCDAQVBABO3XCDEAZP2FUL4QNPSOLW4YA4XXLFHPGNC4MCXTWV) |
| deJAAA | Our test version of the fund by Janus Henderson and Centrifuge | [`CDCYQ6XPGBFXJ2ZMQX77DGGW6QMXF3WCHFMC3M5ZZQPJWWUKRODMJEHI`](https://stellar.expert/explorer/testnet/contract/CDCYQ6XPGBFXJ2ZMQX77DGGW6QMXF3WCHFMC3M5ZZQPJWWUKRODMJEHI) |

</details>

As a file: [`deployment.json`](packages/sdk/src/deployment.json), [`story.json`](packages/sdk/src/story.json).

## Real and simulated

| Part | Status |
| --- | --- |
| Matching, pricing, settlement (`ebb_book`) | Real contract on Stellar testnet |
| Price check, 2 of 3 sources, each signing with Ed25519 and ML-DSA-65 (`nav_guard`) | Real contract on Stellar testnet |
| Payouts on six other networks (`payout_desk`) | Real contract on Stellar testnet, using Circle's own CCTP V2 contracts and its Forwarding Service. What arrives on those test networks is Circle's testnet USDC |
| Every sale, order and refusal in the app | Real testnet transactions, or a simulation against the real contract where the app says so |
| The BENJI orders on the Live page and the 120-day numbers | Real, from mainnet. The live reader is [`packages/sdk/src/orders.ts`](packages/sdk/src/orders.ts), the scripts and data of the replay are in `evidence/` |
| The 19 funds and their issuers (`mock_issuer`, `mock_funds`) | Our own testnet versions, with the tickers, logos and prices of real funds on Stellar. The real issuers are not involved. Stand-ins approve accounts, hand out test shares and pay out. Each fund has its own token, price check and line of buyers in the same contracts |
| Contract tests against real tokens | The tests also run Ebb against copies of eight real funds from mainnet (BENJI, USDY, USTRY, CETES, TESOURO, KTB, GILTS, EUROB), with Circle's real USDC, their issuers' real rules and real holders' balances. Only the signatures and the place where the fund takes shares back are pretended. See [`contracts/tests/src/mainnet.rs`](contracts/tests/src/mainnet.rs) |
| Lending (`lend_demo`) | A DEMO market of our own, with test USDC and a made-up interest rate. The loans, the sales and the repayments are real testnet transactions. [What is only a story](#lending-against-fund-shares) |
| The three price sources | Test keys we hold ourselves. The signature check is real, their independence is not |
| USDC | Our own test token, not Circle's. CCTP only moves Circle's, so `payout_desk` swaps ours one for one from a reserve we fill. A payment can be as large as the reserve. On mainnet the pairs would trade Circle's USDC, and the swap and the reserve would go |
| Prices | Real. Every share trades at what the real fund is worth, and the contract gets it from our server: the issuer's own figure or feed, checked against a second source ([the list](#real-prices)). Sources more than 1% apart are refused. BENJI and WTGX keep a share at $1 by their own rules. Our server reads and signs these prices, so the contract still trusts us for them |
| Charts | A year of history on Home and on each fund's page: trades on Stellar's main network (USTRY, CETES, TESOURO), or DefiLlama (the others). Spiko's funds in euros, pounds and francs are drawn in their own currency, from Spiko's own figures. Younger funds show as many days as there are. For reading only |
| The buyers and sellers in the demo | Our test accounts, run by `apps/api` |

### Known limits

- **The issuers are stand-ins.** `mock_issuer` and `mock_funds` play the companies behind the funds. No real issuer is involved.
- **The first buyers are our test accounts.** `apps/api` keeps them in line, so that a visitor always finds somebody.
- **On testnet, a payment to another network cannot be more than our reserve holds.** The rest can be received on Stellar.
- **Lending is a demo.** `lend_demo` is our own small market. No lender uses Ebb yet.
- **Not audited.** Do not use this with real money.
- **Regulation is the largest risk.** The BENJI prospectus says transfers between holders are not a public market. Trading at the fund's own price avoids part of the problem, but introducing buyers and sellers can still need a licence.
- **A real fund has to agree.** BENJI only moves between approved wallets, so its transfer agent would have to approve Ebb's contract, and to take shares back from it for `cash_in`.
- **Without a buyer, you wait for the fund.** That is no faster than going there yourself, only less work. The app says so before anything is signed.
- **16 bids per fund, 4 buyers per sale, 3 orders per person.** This bounds what one sale costs and stops one person from blocking the line.
- **Payouts on other networks depend on Circle.** If its bridge or its API is down, the money arrives later. A payout to a wrong address cannot be undone.
- **LOBSTR can't trade here.** Its extension only signs for the main network.

## For judges

Event: [Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit).

| Criterion | Where to look |
| --- | --- |
| **Working product** | [The video](https://www.youtube.com/watch?v=DBXgy0oNJh8). [The app](https://ebb-finance-six.vercel.app), without a wallet, and [what a lender would see](https://ebb-finance-six.vercel.app/lenders). [Transactions](#evidence-on-chain), and [what is simulated](#real-and-simulated) |
| **Innovation** | No pool: sellers meet buyers at the fund's own price, and [`cash_in`](contracts/ebb_book/src/lib.rs) sends the rest to the fund. [Two signatures per price source](contracts/nav_guard/src/lib.rs), one of them quantum-safe |
| **Market fit** | [Real BENJI orders on mainnet](https://ebb-finance-six.vercel.app/live), and a [120-day replay](evidence/README.md): 76 of 98 waiting sellers had a buyer waiting at the same time, and 40 could have been filled completely. [What the issuer gains](#what-the-issuer-gains) |
| **Code quality** | [664 tests, 490 of 496 mutants caught](#tests), and a [table of what stops what](#why-a-sale-is-safe) |

## Run it

Needs Node 26. For the contracts also Rust with the `wasm32v1-none` target and the Stellar CLI.

```sh
npm ci
npm run dev                      # the web app, on http://localhost:4000
npm run dev -w @ebb/docs         # the documentation site, on http://localhost:4200

npm run test:contracts           # contract tests, also against copies of real mainnet tokens
npm run test:mutants             # break the contracts in hundreds of places and see that a test notices. Needs cargo-mutants
node contracts/mainnet.mjs       # take a fresh copy of those tokens (only reads mainnet)
npm test                         # SDK and API tests
npm run typecheck
```

Your own copy of the contracts, with your own test accounts:

```sh
npm run contracts                # build the wasm
npm run deploy -w @ebb/api       # deploy, make accounts, write deployment.json
npm run book -w @ebb/api         # after a change to ebb_book: deploy a new one and list the funds in it. Run payout with "-- --new" next
npm run list -w @ebb/api         # after adding a fund to packages/sdk/src/funds.ts: put it on testnet, next to the others. Restart the API after it
npm run payout -w @ebb/api       # deploy the desk for payouts on other networks and fill it with Circle's testnet USDC. The API keeps it filled
npm run lend -w @ebb/api         # deploy the DEMO lending market and the fund that froze a buyer. After every `book`
npm run story -w @ebb/api        # record the run shown on the Proof page
npm run lab -w @ebb/api          # give the two test funds on the Proof page a new price, so their rules can be tried. The API also does this
npm run api                      # start the API on http://localhost:4100
npm run check -w @ebb/api        # walk through everything on testnet
npm run check:payouts -w @ebb/api  # sell and pay out on all six networks. Needs no keys
```

`deploy` writes the test keys to `apps/api/.env`, which git ignores. Run only one API per deployment: two would trade from the same accounts and get in each other's way.

The web app talks to `https://api.ebb.eaco1.xyz`. For your own API set `NEXT_PUBLIC_EBB_API` to its address when you run or build the web app, and add the site's address to `EBB_ORIGINS` for the API. [`apps/api/ebb-api.service`](apps/api/ebb-api.service) runs the API on a Linux server.

### Project structure

```text
contracts/
  ebb_book/       orders, matching, settlement, cash_in
  nav_guard/      the price check
  payout_desk/    sell and pay out on another network
  mock_issuer/    stand-in for the first fund
  mock_funds/     stand-in for the other funds
  lend_demo/      a DEMO lending market that uses Ebb
  leaky_fund/     a broken fund token, to show that Ebb refuses it
  types/          what the contracts share, with all error codes
  tests/          the contract tests
packages/sdk/     every call the app and the server make to the contracts
apps/web/         the site and the app (Next.js)
apps/api/         signs the prices, keeps demo buyers in line, keeps history
apps/docs/        the documentation site
evidence/         the 120-day replay, with its scripts and data
docs/             which screen calls what, and all errors
```

Each part has its own guide: [contracts](contracts/README.md), [SDK](packages/sdk/README.md), [server](apps/api/README.md), and [how the app talks to the contracts](docs/API-CONTRACT.md).

## What comes next

### With a real fund

This part is a design. No issuer has agreed to it yet.

**Who pays when no buyer comes?** The fund, through its normal redemption. The issuer or its transfer agent would have to approve Ebb's contract as a holder that may hand shares back for the seller. `cash_in` then redeems, and passes on what the fund pays. The time in the app would follow the fund's own schedule, usually the next business day. Our test issuers pay at once.

**Who fills the reserve for other networks?** Nobody, because there would be none. Buyers would pay in Circle's own USDC, so the money from the sale is what gets burned and sent on. The reserve exists only on testnet, where buyers pay in our own test dollars and Circle's bridge does not take those.

### Roadmap

1. A first issuer who approves the contract, so that `cash_in` reaches a real fund.
2. An outside audit. Nothing goes to mainnet before it.
3. Prices signed by the fund's administrator, its transfer agent and an independent source, instead of by us.
4. Circle's USDC in the pairs, so that the swap and the reserve go.
5. **Ebb Credit**: borrow against shares while an order waits for the fund, for sellers who cannot wait until it opens. It is not built.

### Questions we get

**Who really pays in `cash_in`?** The fund, by redeeming the shares as it does for any holder. Ebb only delivers them, and for that the issuer has to approve its contract.

**Are there real buyers?** Not on Ebb yet: the buyers on testnet are ours. The [Live page](https://ebb-finance-six.vercel.app/live) shows real people waiting to buy BENJI on mainnet. In our replay of sales up to $10,000, they would have covered 47.5% of the value (44.9% when larger sellers stand in the same line), and a typical seller who sold completely would have been paid 33 hours earlier.

**Where does the cross-chain reserve come from in production?** There is none. It only exists because our test dollar is not Circle's USDC.

**Who are the three price sources?** On testnet, three keys we hold ourselves. In production they would be the fund's administrator, its transfer agent and an independent data provider. Two of the three have to agree, each signing with Ed25519 and ML-DSA-65.

**Why not a pool that buys the shares?** A pool needs money set aside, and the seller pays for its wait. Ebb needs none: full price from a buyer or from the fund at a set time, and a payout on seven networks with one signature.

**What about large orders?** Buyers cover less of them: 32% of the value for sales up to $100,000, and 1% for all sizes, because of one $25 million sale. With `cash_in` the rest goes to the fund.

## How it was built

| Layer | Built with |
| --- | --- |
| Contracts | Rust, Soroban SDK 30.1 |
| SDK and server | TypeScript 7, Stellar JavaScript SDK 17.5, Node 26 |
| Web app | Next.js 16, React 19, Tailwind CSS 4 |
| Motion and 3D | Motion, GSAP, Lenis, three.js |
| Payouts | Circle CCTP V2 |

The first commit in this repository is from 30 December 2026, and there are more than 70 since. We used AI coding assistants for parts of the code, the tests and the documents, and checked the result on testnet.

## Licence

The code is under the [MIT licence](LICENSE). Not covered: the moebIcon Pro icons in `apps/web/vendor`, which keep their own licence, and the names and logos of funds, wallets and networks, which belong to their owners. Network logos: [web3icons](https://github.com/0xa3k5/web3icons) (MIT).
