# Do people leave and enter a tokenized fund at the same time?

Franklin Templeton's BENJI on Stellar mainnet, about 120 days up to 30 December 2026.

BENJI's issuer writes every order on the ledger: `LIQ|BENJI|<id>` (or `LIQFL`) for a redemption, `PUR|BENJI|<id>` for a purchase, and `NAV 1.00|...` with the same id when it settles. We paired them and kept the orders that waited more than five minutes. Two orders can meet if both were waiting at the same moment.

| | Redemptions | Purchases |
| --- | ---: | ---: |
| Requests | 364 | 502 |
| Waited | 98 | 162 |
| Median wait | 13.7 h | 14.4 h |

**76 of the 98 waiting sellers had at least one buyer waiting at the same moment.**

If waiting orders had met at NAV, first come first served, partial fills allowed:

| Sale size | Waiting sellers | Filled in full | Filled at once, in full | Share of value |
| --- | ---: | ---: | ---: | ---: |
| Up to $1,000 | 45 | 30 (67%) | 22 | 62.6% |
| Up to $10,000 | 70 | 38 (54%) | 26 | 47.5% |
| Up to $100,000 | 91 | 41 (45%) | 28 | 32.0% |
| All | 98 | 40 (41%) | 27 | 1.0% |

Each row is a separate run that leaves larger sellers out, so a row can fill more sellers than the row below it. When larger sellers stay in the same line, sales up to $1,000 fill 26 of 45 (58.2% of value) and sales up to $10,000 fill 35 of 70 (44.9%). One sale of $25 million is 86% of all waiting value.

## Limits

- One fund and one issuer.
- This is a replay. It assumes that everybody waiting would have used the crossing.
- A purchase order may be paid from a bank account. The ledger does not show that the buyer held USDC.
- 21 first purchases share the id `INIT` and cannot be told apart, so all but one are left out. The scheduled purchases (`AIP`) are left out too.
- The amount of one waiting order could not be read, and it is left out.

## Run it

Node 22 or later. The first script reads about 122,000 transactions from Horizon and takes about two minutes. The files it wrote are included.

```sh
node 1-scan.mjs
node 2-match.mjs
node 3-size.mjs
```
