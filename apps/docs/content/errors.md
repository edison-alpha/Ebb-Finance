# Error codes

Every refusal has a number. Nothing moves when a call is refused.

## Book and price

| Code | Name | When |
| --- | --- | --- |
| 100 | `NotRegistered` | The fund is not listed |
| 102 | `NotFound` | The order was filled or cancelled, or belongs to someone else |
| 103 | `NotEligible` | The fund has not approved this account |
| 200 | `NavStale` | The fund's price is too old |
| 201 | `NavStep` | The new price is too far from the last one |
| 202 | `NavDisagree` | The price sources disagree |
| 203 | `NavOrder` | The report is not newer than the last one |
| 204 | `BadSignature` | Too few known signers |
| 300 | `QuoteExpired` | The quote is older than 60 seconds |
| 301 | `Slippage` | The payout is below what the seller confirmed |
| 302 | `NotFunded` | The wallet holds too little |
| 303 | `NoLiquidity` | Buyers want less than this |
| 304 | `BookFull` | The line is full and this order is not better |
| 305 | `NotAtNav` | `cross` with a bid that asks for a discount |
| 306 | `StillGood` | Too early for `cash_in`, or nothing to prune |
| 307 | `TooManyOrders` | More than 3 orders by one person |
| 308 | `FundRefused` | The fund did not take the shares, or paid under 99% |
| 400 | `BadInput` | An amount or a time that is not allowed |
| 500 | `BalanceChanged` | Something would have stayed with Ebb |

## Payouts

| Code | Name | When |
| --- | --- | --- |
| 600 | `DeskEmpty` | The reserve is too small |
| 601 | `BadAmount` | The amount does not cover Circle's delivery fee |
| 602 | `BadRecipient` | The zero address |
| 603 | `BadNetwork` | The desk does not pay out there |

## Demo lending market

| Code | Name | When |
| --- | --- | --- |
| 700 | `StillHealthy` | The loan is still within its limit |
| 701 | `OverLimit` | More than the shares allow right now |
| 702 | `NotOwner` | Someone else's loan |
| 703 | `MarketEmpty` | The market has too little USDC left |
| 704 | `LoanNotFound` | The loan has ended |
| 705 | `TooLittle` | `max_usdc` does not cover the debt |
