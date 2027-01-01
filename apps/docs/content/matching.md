# Matching

Every fund has one line of buyers and one of sellers. A sale takes buyers from the smallest discount up.

## The two lines

A bid says how much USDC somebody will spend and what discount they ask for. An ask says how many shares somebody wants to sell at full price. Neither moves any money: both are promises, backed by an allowance from the owner's wallet.

## The order of buyers

1. Smallest discount first. A discount of 0 is the full price.
2. Among equal discounts, the oldest bid first.
3. At most 4 buyers in one sale.

## Rules that keep the line honest

- A buyer cannot block a sale. A wallet with no money left, or one the fund has frozen, is passed over.
- Nobody trades with themselves. A seller's own bids do not count.
- A buy order or sell order that meets a waiting order at full price matches at once.
- `cross` matches two full-price orders, and anybody may call it.

## Limits

| Limit | Value | Why |
| --- | --- | --- |
| Orders in line, per side and fund | 16 | Bounds what one sale has to read |
| Buyers per sale | 4 | Bounds what one sale costs |
| Orders per person, side and fund | 3 | Nobody can fill the front of the line alone |
| Smallest order | 10 USDC or 10 shares | Against tiny orders that fill the line |

When a line of buyers is full, a better bid takes the place of the worst one.
