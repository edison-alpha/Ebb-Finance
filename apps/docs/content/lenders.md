# For lenders

A lender that takes fund shares as security has one worry: who buys them on a Sunday? Ebb answers that before the loan is made.

## Two calls

| Call | What it does |
| --- | --- |
| `depth(fund, shares, max_discount_bps)` | Reads the live line: how many shares would sell within that discount, and for how much. Any contract can call it |
| `exit(...)` | Sells them. The same call every seller uses. A lender needs no permission from us, only the fund's approval to hold its shares |

Open [For lenders]({{app}}/lenders) to see what 10,000 BENJI would fetch right now. No wallet needed.

![10,000 BENJI would bring 9,999.00 USDC right now.](/images/lenders.png)

## Let a loan go bad

The same page has a small lending market of our own.

1. Select **Borrow against 100 BENJI**. The debt grows at a demo rate of 1% a minute.
2. After about a minute the debt passes its limit, and **Liquidate it** lights up.
3. Press it. You see who bought the shares, that the debt is repaid and what went back to the borrower.

![A demo loan that went bad: sold through Ebb, debt repaid, the rest back to the borrower.](/images/loan.png)

## When there are too few buyers

`liquidate` sells all the shares within the market's discount, or the whole call fails with `NoLiquidity #303`. The loan stays open and anybody can try again. It never sells in parts and never at a worse price.

## What this does not solve

- **Orders are promises.** A buyer can cancel between the loan and the liquidation.
- **Two loans count on the same buyers.** The limit is per loan.
- **A loan nobody liquidates in time can end with bad debt.** The receipt then shows it.
- **The lender holds the shares**, so a fund could freeze the lender.

> **Note** `lend_demo`, its USDC and its 1% a minute are a demo, not a product. No lender uses Ebb yet.
