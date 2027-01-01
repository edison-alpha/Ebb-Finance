# Discounts and fee

A trading firm's discount is a fixed part plus a yearly rate over the time the fund stays closed. Ebb's fee is 0.01%.

## The formula

1 bps is 0.01%.

```text
discount = base_bps + rate_bps × wait ÷ one year
```

The contract works out the discount, so it shrinks as the fund's next payout comes closer.

## An example

A firm bids 1 bps plus 300 bps a year. On a Friday evening the fund pays in 88 hours.

| What | Working | Result |
| --- | --- | --- |
| Discount | 1 + 300 × 88 ÷ 8,760 | 4.01 bps |
| The firm pays for 10,000 shares at $1 | 10,000 × (1 − 0.000401) | 9,995.99 USDC |
| You receive | 9,995.99 − 1.00 fee | 9,994.99 USDC |

Somebody who wants in at full price has a discount of 0, so 10,000 BENJI then bring 9,999.00 USDC.

## Rounding

Discounts round up and payments round down, so a buyer never pays more than the bid says. The contracts count in 7 decimals.

## Who gets what

| Part | Goes to |
| --- | --- |
| The discount | The firm that bought |
| The 0.01% fee | Ebb |
| The part the fund pays through `cash_in` | No fee at all |
