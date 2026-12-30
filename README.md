# Ebb

Sell tokenized fund shares for USDC while the fund is closed, to someone who is waiting to buy them. Built on Stellar for Stellar Hacks: Full Orbit.

## The problem

A tokenized fund share moves at any hour, but the fund only pays out on business days. We read about 120 days of BENJI orders on Stellar mainnet ([method and limits](evidence/README.md)):

- 98 sellers had to wait. 76 of them waited at the same time as a buyer.
- Nobody introduced them, so each waited for the fund.

Ebb introduces them. A seller first meets people who want to join the fund and pay full price. What is left goes to buyers who ask for a discount, and the contract works that discount out from how long the fund stays closed.

There is no pool. Bids are promises: the money stays in the buyer's own wallet until a sale happens, and Ebb ends every sale holding exactly what it held before.

## What is real and what is not

| Part | Status |
| --- | --- |
| Matching, pricing, settlement (`ebb_book`) | Real contract on Stellar testnet |
| Price check, 2 of 3 sources, each signing with Ed25519 and ML-DSA-65 (`nav_guard`) | Real contract on Stellar testnet |
| Payouts on Base (`payout_desk`) | Real contract on Stellar testnet, using Circle's own CCTP V2 contracts and its Forwarding Service. The USDC that arrives on Base Sepolia is Circle's testnet USDC |
| Every sale, order and refusal in the app | Real testnet transactions, or a simulation against the real contract where the app says so |
| The BENJI numbers | Real, from mainnet. Scripts and data are in `evidence/` |
| The six funds (BENJI, USTBL, USDY, USTRY, CETES, TESOURO) and their issuers (`mock_issuer`, `mock_funds`) | Our own testnet versions, with the tickers and logos of real funds on Stellar and a fixed price of 1 USDC. The real issuers are not involved. Stand-ins approve accounts, hand out test shares and pay out. Each fund has its own token, price check and line of buyers in the same contracts |
| The three price sources | Test keys we hold ourselves. The signature check is real, their independence is not |
| USDC | Our own test token, not Circle's. CCTP only moves Circle's, so `payout_desk` swaps ours one for one from a reserve we fill. There is no limit per payout, only what the reserve still holds. On mainnet the pairs would trade Circle's USDC and the swap would go |
| The buyers and sellers in the demo | Our test accounts, run by `apps/api` |

The code has not been audited. Nothing here holds real money.

## Paid out on Base

After a sale, the seller can send USDC on to an address on Base:

1. `payout_desk` takes the seller's test USDC and burns the same amount of Circle's testnet USDC through Circle's `TokenMessengerMinter` (Stellar is domain 27, Base is domain 6).
2. Circle signs the burn and delivers the mint on Base itself, so the seller needs no wallet connection or ETH there.
3. The app asks Circle's public API until the payment has arrived, then links the transaction on Base.

One full-size payout, 9,998.12 USDC, arrived within 10 seconds: [leaving Stellar](https://stellar.expert/explorer/testnet/tx/410c7ecc814e76b5524f3e1ac761cafae9da38556aa614652a95b86f60dfe6e9), [arriving on Base](https://sepolia.basescan.org/tx/0x8d4f6f268c9b4fd8d138dac091a779b9e45137a0d3bfe5f2d41484f24b968d86). Circle may keep all of the fee we allow, so the app shows the least that will arrive.

The sale and the payout are two signatures, not one. If the payout fails on Stellar, the USDC stays in the seller's wallet.

## Quantum readiness

Stellar can check ML-DSA-65 signatures inside contracts since Protocol 30 ([guide](https://developers.stellar.org/docs/build/quantum-readiness)). What that means for Ebb:

| Part | State |
| --- | --- |
| Fund prices | Done. `nav_guard` checks signatures itself, so it was the part at risk. Every price source now signs each price with Ed25519 and with ML-DSA-65, and the contract needs both. Forging one is not enough |
| New keys | Done. The admin can replace a source's keys without a new contract |
| Selling, buying, cancelling | No change needed in `ebb_book`. It uses `require_auth`, so it leaves the kind of signature to the account. A smart account with ML-DSA keys should work, but we have not tested one |
| Ordinary wallets, and our own admin and API accounts | Not yet. They sign with Ed25519 until Stellar adds quantum-safe signers for them, planned for 2027 |

The contract keeps only a hash of each ML-DSA key, because the key itself is 1,952 bytes. The key travels with the price.

## Try it

Open the app, press **Open account**, pick a fund, sell some of it, then look at **Proof** for the contracts, a recorded run and five sales the network refused.

Addresses are in [`packages/sdk/src/deployment.json`](packages/sdk/src/deployment.json), the recorded transactions in [`packages/sdk/src/story.json`](packages/sdk/src/story.json).

## What is in here

| Folder | What it does |
| --- | --- |
| `contracts/` | The contracts (Rust, Soroban) and their tests |
| `packages/sdk` | Every call the app and the API make to the contracts |
| `apps/api` | Signs the test price, keeps demo buyers in line, keeps history. Never touches a visitor's money |
| `apps/web` | The site and the app (Next.js) |
| `docs/API-CONTRACT.md` | Which screen calls what (in Indonesian) |

If the API is down, selling, buying, cancelling and redeeming still work, as long as the last price is fresh and buyers are in line. History then comes straight from the network and goes back a few days.

## Run it

Needs Node 26. For the contracts also Rust with the `wasm32v1-none` target and the Stellar CLI.

```sh
npm ci
npm run dev                      # the web app, on http://localhost:4000

npm run test:contracts           # contract tests
npm test                         # SDK and API tests
npm run typecheck
```

Your own copy of the contracts, with your own test accounts:

```sh
npm run contracts                # build the wasm
npm run deploy -w @ebb/api       # deploy, make accounts, write deployment.json
npm run funds -w @ebb/api        # only for a deployment from before the other funds: adds them
npm run base -w @ebb/api         # deploy the desk for payouts on Base and fill it with Circle's testnet USDC. Run it again when it is low
npm run story -w @ebb/api        # record the run shown on the Proof page
npm run api                      # start the API on http://localhost:4100
npm run check -w @ebb/api        # walk through everything on testnet
```

`deploy` writes the test keys to `apps/api/.env`, which git ignores. Run only one API per deployment: two would trade from the same accounts and get in each other's way.

The web app talks to `https://api.ebb.eaco1.xyz`. For your own API set `NEXT_PUBLIC_EBB_API` to its address when you run or build the web app, and add the site's address to `EBB_ORIGINS` for the API. [`apps/api/ebb-api.service`](apps/api/ebb-api.service) runs the API on a Linux server.

## Known limits

- **Regulation is the largest risk.** The BENJI prospectus says transfers between holders are not a public market. Trading at the fund's own price avoids part of the problem, but introducing buyers and sellers can still need a licence.
- **A real fund has to agree.** BENJI only moves between approved wallets, so its transfer agent would have to approve Ebb's contract.
- **Buyers have to be there.** If nobody is in line, the app says so before anything is signed and shows when the fund opens.
- **16 bids per fund, 4 buyers per sale, 3 orders per person.** This bounds what one sale costs and stops one person from blocking the line.
- **Payouts on Base depend on Circle.** If its bridge or its API is down, the money arrives later. A payout to a wrong address cannot be undone.
- **LOBSTR can't trade here.** Its extension only signs for the main network.
