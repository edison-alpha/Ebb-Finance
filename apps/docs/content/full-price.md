# Full price

Place one order at full price and pick a time. Buyers can take it until then. After that the fund pays for what is left.

## One order, two payers

1. In [Trade]({{app}}/exit) choose **Full price**.
2. Pick when the fund pays if no buyer comes: when it next takes shares, **In 2 minutes**, or **Never, I'll wait**.
3. Select **Review order**, then **Place sell order**.

Whatever a waiting buyer wants is sold at once. The rest waits. The shares stay in your wallet.

## If a buyer comes

The buyer pays the full price, and you pay the 0.01% fee on that part.

## If nobody comes

After your time, [`cash_in`](/cash-in/) hands what is left to the fund and pays you. Ebb takes no fee for that part. You sign once and don't have to come back: our server does it within about a minute, and the app has a button in case the server is down.

## An example

A test seller offered 5,000 BENJI at the full price.

| Who paid | Shares | Received | Transaction |
| --- | --- | --- | --- |
| A buyer in line | 4,000 | 3,999.60 USDC, after the 0.40 fee | [701fbf50](https://stellar.expert/explorer/testnet/tx/701fbf5058814089065e20b615ae4ad01710c4cfaafc2daf918ebb93946c0958) |
| The fund, 75 seconds later | 1,000 | 1,000.00 USDC | [f94764ec](https://stellar.expert/explorer/testnet/tx/f94764ec62be3df70124af0357eb412b2d164c5fc2778697a6dc5916ca765b13) |

> **Note** Our test fund pays at once. A real one would take about a business day, would have to approve Ebb first, and could refuse.

## Cancel

You can cancel a waiting order at any time. Shares that were never sold are still in your wallet.
