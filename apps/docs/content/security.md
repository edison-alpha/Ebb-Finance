# Security

What stops each thing that could go wrong, and what you still have to trust.

## The rules of a sale

| What could go wrong | What stops it |
| --- | --- |
| Selling at an old price | Refused, `NavStale #200` |
| A forged price | Two known signers, each with Ed25519 and ML-DSA-65 |
| A price that jumps | More than 2% from the last one is refused |
| You get less than agreed | Refused, `Slippage #301` |
| Only part of the shares is sold | Refused, `NoLiquidity #303` |
| Somebody the fund has not approved | Refused, `NotEligible #103` |
| Money stays behind in Ebb | The contract compares what it holds before and after, `BalanceChanged #500` |
| The fund pays too little | Under 99% everything is undone, `FundRefused #308` |
| The fund freezes a buyer | Ebb passes over them and sells to the next one |
| A payment to an address or network that cannot receive it | `BadRecipient #602`, `BadNetwork #603` |

## Custody

Orders are promises, not deposits. Shares and USDC stay in their owners' wallets. The server never touches a visitor's money.

## Who may do what

| Who | Can | Cannot |
| --- | --- | --- |
| Owner of an order | Place and cancel it | Touch anybody else's |
| Anybody | `cash_in`, `cross`, clear ended orders, deliver a signed price | Send the money anywhere but to the seller |
| Admin of `ebb_book` | List a fund | Change a listing, move money, stop trading |
| Admin of `nav_guard` | Add a fund, replace its price sources and hours | Set a price without their signatures |
| `payout_desk`, `lend_demo` | Have no admin | |

## What you still trust

- Whoever may replace the price sources can also choose who sets the price. On testnet that is us.
- The three price sources are keys we hold ourselves.
- Payouts on other networks depend on Circle.
- A fund can freeze or, on some real funds, take back its own shares.

> **Warning** Not audited. Do not use this with real money.
