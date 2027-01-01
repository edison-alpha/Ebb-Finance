# Fund prices

Every share trades at what the real fund is worth. Two sources have to agree before our server signs a price.

## Sources

| Fund | Price comes from | Checked against |
| --- | --- | --- |
| BENJI, WTGX | Always $1, by the fund's own rules | |
| USTBL | Chainlink's feed of the fund's price | DefiLlama |
| USDY | Ondo's own contract on Ethereum | DefiLlama |
| USTRY, CETES, TESOURO | Etherfuse | Reflector |
| GILTS, EUROB | Etherfuse | DefiLlama |
| SPKCC, SAFO | Spiko's API | DefiLlama |
| EUTBL, UKTBL, eurSPKCC, eurSAFO, gbpSAFO, chfSAFO | Spiko's API, in dollars at the European Central Bank's rate | DefiLlama |
| deJTRSY, deJAAA | Centrifuge's API | DefiLlama |

## From the source to the contract

1. The server reads both. More than 1% apart means no new price.
2. It publishes after each closing, or when the price has moved by 0.5%.
3. It signs with 3 keys, each with Ed25519 and ML-DSA-65.
4. `nav_guard` checks the signatures and keeps the price. A larger move takes several steps of 2%.

While one source is silent, the other counts alone.

## What the contract checks

| Check | Rule | Refused with |
| --- | --- | --- |
| Signers | At least 2 known ones, each with both signatures | `BadSignature #204` |
| Order | Newer than the last report, not from the future | `NavOrder #203` |
| Agreement | Every signer within 1% of the median | `NavDisagree #202` |
| Step | At most 2% from the last price | `NavStep #201` |
| Age, when used | Until 2 hours after the next closing, never more than 96 hours | `NavStale #200` |

## Quantum readiness

`nav_guard` checks signatures itself, so it was the part at risk. It needs an Ed25519 **and** an ML-DSA-65 signature, and forging one is not enough. Ordinary wallets still sign with Ed25519.

> **Note** All three signing keys are ours. On testnet they show how the check works, not that the price is independent.
