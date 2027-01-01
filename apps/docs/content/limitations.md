# Limits

What is real, what is simulated and what is missing.

## Real and simulated

| Part | Status |
| --- | --- |
| Matching, pricing, settlement | Real contract on Stellar testnet |
| Price check with Ed25519 and ML-DSA-65 | Real contract on testnet |
| Payouts on six other networks | Real, with Circle's testnet USDC |
| Every sale and refusal in the app | Real testnet transactions, or a simulation where the app says so |
| BENJI orders on the Live page and the 120-day numbers | Real, from mainnet |
| Prices | Real, read and signed by our server |
| The 19 funds and their issuers | Our own testnet versions. The real issuers are not involved |
| Buyers and sellers in the demo | Our test accounts |
| USDC | Our own test token, not Circle's |
| Lending | A demo market of our own |

## Known limits

- **Not audited.** Do not use this with real money.
- **Regulation is the largest risk.** The BENJI prospectus says transfers between holders are not a public market. Introducing buyers and sellers can still need a licence.
- **A real fund has to agree.** Its transfer agent would have to approve Ebb's contract and take shares back from it.
- **16 bids per fund, 4 buyers per sale, 3 orders per person.**
- **Payouts depend on Circle.** A payout to a wrong address cannot be undone.
- **LOBSTR can't trade here.**
