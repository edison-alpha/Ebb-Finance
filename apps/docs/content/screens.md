# Screens and calls

Which screen reads what, and which button signs which call. One signature per action.

## Reading

| Screen | Data | Source |
| --- | --- | --- |
| `/home`, `/exit` | Buyers in line | `ebb_book.book(fund)` |
| `/exit` | The quote | `ebb_book.quote(fund, shares, seller)` |
| Fund clock | How long the fund stays closed | `nav_guard.payout_wait(fund)` |
| `/claims`, receipts | Trades | The events `sold`, `filled` and `cashed_in` |
| `/lenders` | What shares would fetch | `ebb_book.depth(fund, shares, max_discount_bps)` |
| `/proof` | Addresses and reserve | `deployment.json`, `payoutReserve` |

## Writing

| Button | Call |
| --- | --- |
| Instant account | Friendbot, then `mock_funds.open_account` |
| Confirm sale | `ebb_book.exit` |
| Place sell order | `ebb_book.place_ask` |
| Collect it myself | `ebb_book.cash_in` |
| Place buy order | `ebb_book.place_bid` |
| Sell and send | `payout_desk.sell_and_send` |
| Send | `payout_desk.send` |
| Cancel | `cancel_ask` or `cancel_bid` |
| Redeem at the fund | `mock_issuer.redeem` or `mock_funds.redeem` |
| Borrow, Liquidate it, Repay it | `lend_demo.borrow`, `liquidate`, `repay` |

## Units

| What | Contract | Web app |
| --- | --- | --- |
| Shares, USDC, price | `i128`, 7 decimals | `number`, with `toUnits` and `fromUnits` |
| Discount | `i128`, 1 is 10^-10 | bps |
| Time | `u64` seconds | milliseconds |
