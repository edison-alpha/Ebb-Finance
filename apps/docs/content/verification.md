# Proof

Everything Ebb claims can be checked: on the Proof page, on the explorer or in the tests.

## Break a sale yourself

Open [Proof]({{app}}/proof), pick what is wrong on the sale slip and select **Try this bad sale**. The live contract refuses it with its reason. Nothing is signed.

![A sale at a price from ten days ago is refused with NavStale.](/images/proof.png)

## Refused on purpose

These were sent to testnet anyway, so the refusal is public.

| What we tried | Answer | Transaction |
| --- | --- | --- |
| Sell at a price from ten days ago | `NavStale #200` | [f4b35a80](https://stellar.expert/explorer/testnet/tx/f4b35a80bf6a048f84b78bbc81d15fdf4dae10240b5828d0b5f28887ff35ae38) |
| Sell from an account the fund has not approved | `NotEligible #103` | [d07bf80b](https://stellar.expert/explorer/testnet/tx/d07bf80b85127e1a1dbab4ba0ecc651388e5f48d1bd56980ce6ef5f41cabdaeb) |
| Use a quote that has run out | `QuoteExpired #300` | [ff47509d](https://stellar.expert/explorer/testnet/tx/ff47509d91ef86590e50c1fc5a6410d2512f70aae8157d7527b75c7e3e50fb51) |
| Pay the seller less than agreed | `Slippage #301` | [eaabaa32](https://stellar.expert/explorer/testnet/tx/eaabaa329f727375cd34b2b1569ee6951d82b38e8b5b6ea47dc054ebf8126669) |
| Sell more than the buyers want | `NoLiquidity #303` | [e751a6fd](https://stellar.expert/explorer/testnet/tx/e751a6fd2e8de216ad1dfd3510f0ebbb1880cb1fcf2878d9442c1b731c2940e0) |
| Leave shares inside Ebb, with a fund broken on purpose | `BalanceChanged #500` | [30d416d7](https://stellar.expert/explorer/testnet/tx/30d416d725e587cf5168d0d2d91b9df7534521e266e52f3e718f58f2e6e88eb4) |

A [robot on GitHub](https://github.com/edison-alpha/Ebb-Finance/actions/workflows/proof.yml) tries all six again every three hours.

## Tests

| Suite | Passing |
| --- | --- |
| Contracts, some against copies of eight real mainnet tokens | 549 |
| SDK | 87 |
| Server | 28 |
| Mutants: the contracts broken in one place at a time, and a test notices | 490 of 496 |

## Deployed contracts

| Contract | Address |
| --- | --- |
| `ebb_book` | [CBNMY6JF...XG6GQO](https://stellar.expert/explorer/testnet/contract/CBNMY6JFMUFCFEEQCRBHY53PQCFM6VVJHY4B72HICNIUXWPWK3XG6GQO) |
| `nav_guard` | [CCIOLEKR...BSV7](https://stellar.expert/explorer/testnet/contract/CCIOLEKR4J35Y7HGO2XNYDPISRRQX3H2SUJXI2RRFN2MUIGGFT6CBSV7) |
| `payout_desk` | [CDEJERCL...B2PL](https://stellar.expert/explorer/testnet/contract/CDEJERCLNXYBJP4IAT5LJ4QXKBVPUHUNRQLL4PILK3GTHLXPTJJSB2PL) |

The [Proof page]({{app}}/proof) lists all of them.
