# Other networks

Sell on Stellar and get USDC on Base, Ethereum, Arbitrum, Optimism, Polygon or Avalanche, in one signature.

## Steps

1. Start a [sale](/sell/) and choose the network under what you receive.
2. Enter your address on that network.
3. Review. The app shows the least that will arrive, after Circle's delivery fee.
4. Select **Sell and send**.

If the network, the address, the fee or the reserve is wrong, the whole transaction fails and the shares are not sold.

## How it travels

1. `payout_desk` sells your shares through `ebb_book`.
2. It swaps the test USDC one for one into Circle's testnet USDC, from a reserve we fill.
3. It burns that USDC through Circle's CCTP V2.
4. Circle mints it on the other network and delivers it. You need no gas and no second wallet there.

![A sale on Stellar that arrived on Arbitrum, with a transaction on each side.](/images/arrived.png)

## The reserve

On testnet a payment cannot be more than the reserve holds. The server refills it, and [its health page](https://api.ebb.eaco1.xyz/health) shows what is left. The rest can be received on Stellar.

The reserve only exists on testnet, because buyers pay in our own test dollar and Circle's bridge does not take it. With Circle's USDC on mainnet there would be none.

## Send money you already have

Open the account menu and select **Send** to move USDC that is already in your wallet.

> **Warning** A payment to a wrong address cannot be undone. If Circle's bridge or API is down, the money arrives later.
