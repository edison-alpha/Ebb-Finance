# Sell now

Sell your shares in one signature, while the fund is closed. You see the cost before you sign.

## Who buys

People who want the fund buy first, at full price. Trading firms take the rest at a small [discount](/discounts/), which grows with the time the fund stays closed. One sale takes at most four buyers.

## Steps

1. Open [Trade]({{app}}/exit) and pick the fund.
2. Type how many shares to sell. The app shows what you receive and what it costs.
3. Open **Who buys your shares** to see each buyer.
4. Select **Review sale**, check **Never less than**, then **Confirm sale**.

## Price protection

A sale is cancelled if the payout falls by more than your setting before it settles. Open the gear on the Trade page to choose 0.05%, 0.1% or 0.5%. It starts at 0.1%.

The contract checks the minimum, not the app. A payout below it is refused with `Slippage #301`.

## When buyers want less than you sell

The app says how many shares would sell now. Sell that many, or ask for the [full price](/full-price/) for all of them.

## What happens on the network

1. `quote` works out who would buy. It is free and nothing is signed.
2. You sign `exit`, with your minimum.
3. The contract takes the shares, checks the fund's price, fills the buyers and pays you.
4. If not every share sells, or you would get less than your minimum, the whole transaction is undone.

## The fee

Ebb keeps 0.01% of what the shares are worth. A trading firm's discount goes to the firm, not to Ebb.
