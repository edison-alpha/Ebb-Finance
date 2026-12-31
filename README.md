# Ebb

**You wait for the fund. So does your buyer.** Ebb lets people who leave a tokenized fund swap with people who join it, at the fund's own price, without waiting for the fund. What no buyer takes, the fund itself pays for when it opens. One signature sells the shares and pays the USDC out on Stellar or on six other networks. Built on Stellar for Stellar Hacks: Full Orbit.

## The problem, on mainnet

A tokenized fund share moves at any hour, but the fund only settles on business days. So people who leave and people who join wait at the same time, for the same fund, and nobody introduces them.

You can watch it happen. The app's **Live** page reads Franklin Templeton's BENJI from Stellar mainnet and shows who is waiting at this moment. Our replay of about 120 days ([method and limits](evidence/README.md)) says how often it matters:

- 98 sellers had to wait. **76 of them waited at the same time as a buyer.**
- 38 of the 70 sales up to $10,000 could have been filled completely, at full price.
- By value it is only 1%, because one $25 million sale outweighs the rest. Ebb is for small and medium sales first.

## How Ebb is different

| | Exit pool | Loan against shares | Ebb |
| --- | --- | --- | --- |
| Where the dollars come from | Money set aside in advance | Money set aside in advance | A person who wants the fund anyway |
| Who has to be paid for waiting | The pool's owners | The lenders | Nobody, for the part sold at full price |
| What the seller keeps | Dollars | The shares, and a debt | Dollars, nothing to repay |
| When nobody is on the other side | Works while the pool has money | Works while the pool has money | The fund pays for the rest at the time the seller chose, at full price |

A seller first meets people who want to join, at full price minus a 0.01% fee. What is left goes to trading firms that ask for a discount, and the contract works that discount out from how long the fund stays closed.

### One order: buyers first, then the fund

A sale does not depend on a buyer turning up. The seller places one order at full price and picks a time, normally when the fund next takes shares. Until then buyers can take it. After that `cash_in` hands what is left to the fund and pays the seller, and Ebb takes no fee for that part.

- **One signature.** Anyone can call `cash_in` once the time has come, so the seller doesn't have to return. Our server does it within about a minute, and the app has a button in case it is down.
- **The money can only go to the seller.** The contract measures what the fund really paid. Under 99% of the price it undoes everything.
- **The shares stay in the seller's wallet** until a buyer or the fund pays, and the order can be cancelled.

On mainnet this needs an issuer that takes shares back from a contract. Our test issuers do, and pay at once. A real fund takes about a business day.

There is no pool. Bids are promises: the money stays in the buyer's own wallet until a sale happens, and Ebb ends every sale holding exactly what it held before.

## What is real and what is not

| Part | Status |
| --- | --- |
| Matching, pricing, settlement (`ebb_book`) | Real contract on Stellar testnet |
| Price check, 2 of 3 sources, each signing with Ed25519 and ML-DSA-65 (`nav_guard`) | Real contract on Stellar testnet |
| Payouts on six other networks (`payout_desk`) | Real contract on Stellar testnet, using Circle's own CCTP V2 contracts and its Forwarding Service. What arrives on those test networks is Circle's testnet USDC |
| Every sale, order and refusal in the app | Real testnet transactions, or a simulation against the real contract where the app says so |
| The BENJI orders on the Live page and the 120-day numbers | Real, from mainnet. The live reader is [`packages/sdk/src/orders.ts`](packages/sdk/src/orders.ts), the scripts and data of the replay are in `evidence/` |
| The six funds (BENJI, USTBL, USDY, USTRY, CETES, TESOURO) and their issuers (`mock_issuer`, `mock_funds`) | Our own testnet versions, with the tickers and logos of real funds on Stellar and a fixed price of 1 USDC. The real issuers are not involved. Stand-ins approve accounts, hand out test shares and pay out. Each fund has its own token, price check and line of buyers in the same contracts |
| Contract tests against real tokens | The tests also run Ebb against copies of eight real funds from mainnet (BENJI, USDY, USTRY, CETES, TESOURO, KTB, GILTS, EUROB), with Circle's real USDC, their issuers' real rules and real holders' balances. Only the signatures and the place where the fund takes shares back are pretended. See [`contracts/tests/src/mainnet.rs`](contracts/tests/src/mainnet.rs) |
| The three price sources | Test keys we hold ourselves. The signature check is real, their independence is not |
| USDC | Our own test token, not Circle's. CCTP only moves Circle's, so `payout_desk` swaps ours one for one from a reserve we fill. There is no limit per payout, only what the reserve still holds. On mainnet the pairs would trade Circle's USDC and the swap would go |
| The buyers and sellers in the demo | Our test accounts, run by `apps/api` |

The code has not been audited. Nothing here holds real money.

## Sold on Stellar, paid out on seven networks

The seller picks a network and types an address there. One signature on `payout_desk` does the rest, in one Stellar transaction:

1. `sell_and_send` sells the shares through `ebb_book`, to the same waiting buyers and with the same minimum as any other sale.
2. It burns the USDC through Circle's `TokenMessengerMinter`. If the network, the address, the fee or the reserve is wrong, the whole transaction fails and **the shares are not sold**.
3. Circle signs the burn and delivers the mint itself, so the seller needs no gas or second wallet there. The app asks Circle's public API until the payment has arrived, then links the transaction.

Six sales of 500 shares on 31 December 2026, one per network, through an earlier deployment of the same `payout_desk`. The time is from the settled sale until Circle confirmed the delivery:

| Network | Sold and sent | Arrived | Seconds |
| --- | --- | --- | --- |
| Base | [Stellar](https://stellar.expert/explorer/testnet/tx/bfefc7e827f9aeed559f950ec2504dd62b7d91036a57d83fa5b0b2871cb1179f) | [Base](https://sepolia.basescan.org/tx/0x88389aadf6f35e334d3b063ad2423cfb2851f5fbb823946602bcd52894f4788b) | 8 |
| Ethereum | [Stellar](https://stellar.expert/explorer/testnet/tx/b4fc25c6c8721fe0221f4eebd1ac4d1ad3b2599852cb23febdbc18684aee6dec) | [Ethereum](https://sepolia.etherscan.io/tx/0x206d4257474e8970ad08bd9cb2edd2aefb66b32bc75cff1c06501d7f6c9e8936) | 37 |
| Arbitrum | [Stellar](https://stellar.expert/explorer/testnet/tx/dce6e609601204c33bfd8177f90a2bc25f7c51584fae7642751cbbd5c2f28c4d) | [Arbitrum](https://sepolia.arbiscan.io/tx/0xe0d8c09207a00314f828995bf6de4f405acf4929a133a8e5f51d764b1cf2624b) | 8 |
| Optimism | [Stellar](https://stellar.expert/explorer/testnet/tx/63e996aa06e939d64c2c2baab1bbd5b6f1f6160f60360f9dc540fad47b2b326e) | [Optimism](https://sepolia-optimism.etherscan.io/tx/0x9905bbffe91fe055585e9363b6d13c8272c6749ebcf43ad7f55ec22c658b840e) | 10 |
| Polygon | [Stellar](https://stellar.expert/explorer/testnet/tx/5a7a194e415bccb3a2d4fffbec14d7911968be31783786561ab808e50a8ed202) | [Polygon](https://amoy.polygonscan.com/tx/0xcb5780f77a66d09a47b09a0def11ada295ff1590fd5cd9129f667c39b18bb461) | 8 |
| Avalanche | [Stellar](https://stellar.expert/explorer/testnet/tx/eac2446aeb787e6d9433e87e1f7d05ab4ad7b7ec101a4b6780d8b3d85d5f19c2) | [Avalanche](https://testnet.snowtrace.io/tx/0x24a7ea96ba812e4cb07120c09149e15f69406a6c69eb16bb1f58c66340311d6e) | 10 |

Each address received between 499.86 and 499.89 USDC. Circle may keep all of the fee we allow, so the app shows the least that will arrive. Money that is already on Stellar can be sent on in the same way, from Home or from a receipt.

Orders that wait for a buyer are paid on Stellar. The contract only takes networks with Ethereum-style addresses: on any other, an address of 20 bytes would belong to nobody.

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

1. **Live**: who is waiting for the real BENJI right now, and what 120 days would have looked like.
2. **Trade**: press **Open account** (no wallet needed) and sell some shares. Then place a buy order and be the other side.
3. **Trade**, then **Full price** and **In 2 minutes**: sell more than the buyers in line want, and watch the fund pay for the rest without another signature.
4. **Trade** again, with another network under "You receive": one signature sells the shares and sends the USDC there.
5. **Proof**: spoil a sale and watch the contract refuse it. The contracts, a recorded run and the list of what we made up are there too.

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

npm run test:contracts           # contract tests, also against copies of real mainnet tokens
node contracts/mainnet.mjs       # take a fresh copy of those tokens (only reads mainnet)
npm test                         # SDK and API tests
npm run typecheck
```

Your own copy of the contracts, with your own test accounts:

```sh
npm run contracts                # build the wasm
npm run deploy -w @ebb/api       # deploy, make accounts, write deployment.json
npm run book -w @ebb/api         # after a change to ebb_book: deploy a new one and list the funds in it. Run payout with "-- --new" next
npm run payout -w @ebb/api       # deploy the desk for payouts on other networks and fill it with Circle's testnet USDC. Run it again when it is low
npm run story -w @ebb/api        # record the run shown on the Proof page
npm run api                      # start the API on http://localhost:4100
npm run check -w @ebb/api        # walk through everything on testnet
npm run check:payouts -w @ebb/api  # sell and pay out on all six networks. Needs no keys
```

`deploy` writes the test keys to `apps/api/.env`, which git ignores. Run only one API per deployment: two would trade from the same accounts and get in each other's way.

The web app talks to `https://api.ebb.eaco1.xyz`. For your own API set `NEXT_PUBLIC_EBB_API` to its address when you run or build the web app, and add the site's address to `EBB_ORIGINS` for the API. [`apps/api/ebb-api.service`](apps/api/ebb-api.service) runs the API on a Linux server.

## Known limits

- **Regulation is the largest risk.** The BENJI prospectus says transfers between holders are not a public market. Trading at the fund's own price avoids part of the problem, but introducing buyers and sellers can still need a licence.
- **A real fund has to agree.** BENJI only moves between approved wallets, so its transfer agent would have to approve Ebb's contract, and to take shares back from it for `cash_in`.
- **Without a buyer, you wait for the fund.** That is no faster than going there yourself, only less work. The app says so before anything is signed.
- **16 bids per fund, 4 buyers per sale, 3 orders per person.** This bounds what one sale costs and stops one person from blocking the line.
- **Payouts on other networks depend on Circle.** If its bridge or its API is down, the money arrives later. A payout to a wrong address cannot be undone.
- **LOBSTR can't trade here.** Its extension only signs for the main network.

## Licence

The code is under the [MIT licence](LICENSE). Not covered: the moebIcon Pro icons in `apps/web/vendor`, which keep their own licence, and the names and logos of funds, wallets and networks, which belong to their owners. Network logos: [web3icons](https://github.com/0xa3k5/web3icons) (MIT).
