# The fund pays

When a sell order meant for the fund has ended, anyone can hand what is left to the fund. The seller is paid, whoever signs.

## What happens

1. Somebody calls `cash_in`. Normally our server, or you with **Collect it myself**.
2. The contract reads the fund's price.
3. It hands the shares to the fund.
4. The fund pays USDC at full price. Ebb takes no fee.

## The protection

The contract measures what really arrived. Under 99% of the price it undoes everything, with `FundRefused #308`. The money can only go to the seller.

## Who really pays

The fund, by redeeming the shares as it does for any holder. Ebb only delivers them.

## With a real fund

This part is a design. No issuer has agreed to it. The issuer or its transfer agent would have to approve Ebb's contract as a holder that may hand shares back for the seller. The time in the app would follow the fund's own schedule, usually the next business day. Our test issuers pay at once.
