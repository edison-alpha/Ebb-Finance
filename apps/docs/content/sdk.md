# SDK

Every call to the Ebb contracts, from a browser or a server, in plain numbers. It is a package inside the repository, not on npm.

## Sell in ten lines

A new testnet account that gets test money and sells 100 BENJI.

```ts
import { type Deployment, Ebb, keySigner, newSecret } from "@ebb/sdk";
import deployment from "@ebb/sdk/deployment.json" with { type: "json" };

const ebb = new Ebb(deployment as Deployment);
const me = keySigner(newSecret(), ebb.at.network.passphrase);
await ebb.openAccount(me);

const quote = await ebb.quote(100, me.address);
const sale = await ebb.exit(me, quote, quote.out * 0.999);
console.log(sale.value.out, ebb.txUrl(sale.hash));
```

Another fund: `ebb.in("USDY")` is the same Ebb for that fund.

## Read

| Call | Gives |
| --- | --- |
| `price()` | The fund's price and until when it counts |
| `line()` | Everyone waiting to buy and to sell |
| `quote(shares, seller?)` | Who would buy, the cost, the fee and what you get |
| `holdings(who, codes?)` | USDC, and the shares in every fund |
| `events(cursor?)` | What happened. The network keeps about 7 days |

## Trade

| Call | What it does |
| --- | --- |
| `openAccount(signer)` | Test money, trustlines and approvals. Call again to refill |
| `exit(signer, quote, minUsdc)` | Sells everything now, or nothing |
| `placeAsk(signer, shares, days?, toFund?)` | Waits for full-price buyers |
| `placeBid(signer, usdc, base, rate, days?)` | Waits to buy |
| `cancelAsk(signer, id)`, `cancelBid(signer, id)` | Takes your order out |
| `cashIn(signer, id)` | Lets the fund pay for an ended order |
| `redeem(signer, shares)` | Hands shares back to the fund |

## Other networks

```ts
import { delivery, deliveryFee, sellAndSend } from "@ebb/sdk";

const fee = await deliveryFee("base");
const sold = await sellAndSend(ebb, me, quote, quote.out * 0.999, { network: "base", to: "0x...", fee });
const where = await delivery(sold.hash);
```

## When Ebb says no

Every refusal is an `EbbError` with a message you can show, and a [code](/errors/).

```ts
try {
  await ebb.exit(me, quote, quote.out * 0.999);
} catch (e) {
  if (e instanceof EbbError && e.code === 300) { /* get a new quote */ }
}
```
