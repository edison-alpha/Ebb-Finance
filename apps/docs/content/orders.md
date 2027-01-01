# Orders

An order is a promise in the line. The contract enforces every step of its life, not the app.

## States

| State | Meaning |
| --- | --- |
| Waiting | In line, maybe partly filled |
| Done | Filled, at once or later |
| Cancelled | The owner took it out |
| Ended | The time is up |
| Paid by the fund | An ended sell order meant for the fund, paid through `cash_in` |
| Removed | Cleared from the line: ended, or nothing behind it |

## How long an order lives

At most 30 days. The app offers 1, 7 or 30, and starts at 7. A sell order meant for the fund keeps its place for 7 days after it ends, so nobody can clear it away before it is paid.

## The allowance

Placing an order approves what it needs inside the same call, so you sign once and not twice. The SDK works out an allowance that covers all your open orders until the last one ends.

## Quotes

A quote is good for 60 seconds, because the discount moves with time. A later one is refused with `QuoteExpired #300`.
