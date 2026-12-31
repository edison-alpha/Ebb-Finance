# Ebb

**Your fund is closed. Get paid anyway.** Ebb lets people who leave a tokenized fund swap with people who join it, at the fund's own price, without waiting for the fund. What no buyer takes, the fund itself pays for when it opens. One signature sells the shares and pays the USDC out on Stellar or on six other networks. Built on Stellar for Stellar Hacks: Full Orbit.

**[Open the app](https://ebb-finance-six.vercel.app)** · [Live mainnet orders](https://ebb-finance-six.vercel.app/live) · [Break a sale yourself](https://ebb-finance-six.vercel.app/proof)

<img width="1920" height="800" alt="Opsi C · Dua sisi bertemu" src="https://github.com/user-attachments/assets/8417b55f-4d47-481d-9c6b-b17a3b2f7347" />



## For judges

| | What to look at |
| --- | --- |
| **Working product** | [The app](https://ebb-finance-six.vercel.app) runs on Stellar testnet and needs no wallet. One signature sold 5,000 BENJI and paid out on Base: [Stellar](https://stellar.expert/explorer/testnet/tx/404066a90129f4989b43f3565d8e75bb62f51ceb4b427c022e76aea696b67829), [Base](https://sepolia.basescan.org/tx/0x53bbb94250f65322eb67e5179d68a58fc1f40db43481b43dcb1a447de732307c). When no buyer came, [the fund paid](https://stellar.expert/explorer/testnet/tx/24599ece2c5c5436d33aa1cbd12d5363ea50d72dddc046601c7289bde781e974) |
| **Innovation** | No pool. Sellers meet buyers at the fund's own price, and [`cash_in`](contracts/ebb_book/src/lib.rs) sends the rest to the fund at a set time. Every price needs [two signatures per source](contracts/nav_guard/src/lib.rs), one of them quantum-safe |
| **Market fit** | [Real BENJI orders waiting on mainnet right now](https://ebb-finance-six.vercel.app/live), and a [120-day replay](evidence/README.md): 76 of 98 waiting sellers had a buyer waiting at the same time |
| **Code quality** | [520 contract tests](contracts/tests/src), some against copies of eight real mainnet tokens. [381 of 386 mutants caught](contracts/MUTANTS.md). [Every run on GitHub](https://github.com/edison-alpha/Ebb-Finance/actions) |

## Check it in 3 minutes

1. Open [Proof](https://ebb-finance-six.vercel.app/proof). It lists the contracts, what is real and what we made up. **You see** the reserve for other networks and "Our server is up".
2. On the same page, press **Try this bad sale**. **You see** the live contract refuse it, with its reason. Nothing is signed.
3. Open [Live](https://ebb-finance-six.vercel.app/live). **You see** how many real BENJI orders wait on Stellar mainnet at this moment, and what they are worth. Just after the fund has paid, the line can be empty; the page then shows the last five days.
4. Open [Trade](https://ebb-finance-six.vercel.app/exit?amount=100), press **Connect wallet**, then **Instant account**, and sell 100 BENJI. **You see** the cost before you confirm, and the USDC in your account a few seconds later, with the transaction.
5. Sell 100 BENJI again, but pick **Base** under "You receive". Any address of yours will do. **You see** "Arrived on Base" within about 20 seconds, with a transaction on each network.

With two more minutes, watch the fund pay. In Trade pick **USTRY**, where none of our test buyers bids the full price, then **Full price** and **In 2 minutes**. The order counts down, and Activity then shows "Paid by the fund. Full price, no fee". You sign once.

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

There is no pool. Bids are promises: the money stays in the buyer's own wallet until a sale happens, and Ebb ends every sale holding exactly what it held before.

## How this works with a real fund

This part is a design. No issuer has agreed to it yet.

**Who pays when no buyer comes?** The fund, through its normal redemption. The issuer or its transfer agent would have to approve Ebb's contract as a holder that may hand shares back for the seller. `cash_in` then redeems, and passes on what the fund pays. The time in the app would follow the fund's own schedule, usually the next business day. Our test issuers pay at once.

**Who fills the reserve for other networks?** Nobody, because there would be none. Buyers would pay in Circle's own USDC, so the money from the sale is what gets burned and sent on. The reserve exists only on testnet, where buyers pay in our own test dollars and Circle's bridge does not take those.

## What is real and what is not

| Part | Status |
| --- | --- |
| Matching, pricing, settlement (`ebb_book`) | Real contract on Stellar testnet |
| Price check, 2 of 3 sources, each signing with Ed25519 and ML-DSA-65 (`nav_guard`) | Real contract on Stellar testnet |
| Payouts on six other networks (`payout_desk`) | Real contract on Stellar testnet, using Circle's own CCTP V2 contracts and its Forwarding Service. What arrives on those test networks is Circle's testnet USDC |
| Every sale, order and refusal in the app | Real testnet transactions, or a simulation against the real contract where the app says so |
| The BENJI orders on the Live page and the 120-day numbers | Real, from mainnet. The live reader is [`packages/sdk/src/orders.ts`](packages/sdk/src/orders.ts), the scripts and data of the replay are in `evidence/` |
| The six funds (BENJI, USTBL, USDY, USTRY, CETES, TESOURO) and their issuers (`mock_issuer`, `mock_funds`) | Our own testnet versions, with the tickers, logos and prices of real funds on Stellar. The real issuers are not involved. Stand-ins approve accounts, hand out test shares and pay out. Each fund has its own token, price check and line of buyers in the same contracts |
| Contract tests against real tokens | The tests also run Ebb against copies of eight real funds from mainnet (BENJI, USDY, USTRY, CETES, TESOURO, KTB, GILTS, EUROB), with Circle's real USDC, their issuers' real rules and real holders' balances. Only the signatures and the place where the fund takes shares back are pretended. See [`contracts/tests/src/mainnet.rs`](contracts/tests/src/mainnet.rs) |
| The three price sources | Test keys we hold ourselves. The signature check is real, their independence is not |
| USDC | Our own test token, not Circle's. CCTP only moves Circle's, so `payout_desk` swaps ours one for one from a reserve we fill. A payment can be as large as the reserve. On mainnet the pairs would trade Circle's USDC, and the swap and the reserve would go |
| Prices | Real. Every share trades at what the real fund is worth, and the contract gets it from our server: Etherfuse for USTRY, CETES and TESOURO, checked against Reflector; Chainlink's feed for USTBL and Ondo's own contract for USDY, both checked against DefiLlama. Sources more than 1% apart are refused. BENJI keeps its share at $1 by its own rules. Our server reads and signs these prices, so the contract still trusts us for them |
| Charts | A year of history on Home and on each fund's page: trades on Stellar's main network (USTRY, CETES, TESOURO), or DefiLlama (USTBL, USDY). For reading only |
| The buyers and sellers in the demo | Our test accounts, run by `apps/api` |

## Sold on Stellar, paid out on seven networks

The seller picks a network and types an address there. One signature on `payout_desk` does the rest, in one Stellar transaction:

1. `sell_and_send` sells the shares through `ebb_book`, to the same waiting buyers and with the same minimum as any other sale.
2. It burns the USDC through Circle's `TokenMessengerMinter`. If the network, the address, the fee or the reserve is wrong, the whole transaction fails and **the shares are not sold**.
3. Circle signs the burn and delivers the mint itself, so the seller needs no gas or second wallet there. The app asks Circle's public API until the payment has arrived, then links the transaction.

Six sales of 5,000 shares on 31 December 2026, one per network, at the same moment. The time is from the settled sale until Circle confirmed the delivery:

| Network | Sold and sent | Arrived | Seconds |
| --- | --- | --- | --- |
| Base | [Stellar](https://stellar.expert/explorer/testnet/tx/404066a90129f4989b43f3565d8e75bb62f51ceb4b427c022e76aea696b67829) | [Base](https://sepolia.basescan.org/tx/0x53bbb94250f65322eb67e5179d68a58fc1f40db43481b43dcb1a447de732307c) | 7 |
| Ethereum | [Stellar](https://stellar.expert/explorer/testnet/tx/15bf127000ee30b0a64031ef1131eee4c32ed8368ad83858791296fddef8452b) | [Ethereum](https://sepolia.etherscan.io/tx/0xcc0283e90b01cc6a6de00ea64f54a6c0606b2943d791e5ae94d088f2b6edd04e) | 13 |
| Arbitrum | [Stellar](https://stellar.expert/explorer/testnet/tx/735a7934d9d5a0fa17aeea077c8492c2a809e3f610b3e7788dca6f2b422e32ff) | [Arbitrum](https://sepolia.arbiscan.io/tx/0xd3833518275bd6d913c032b6745dd56a96fa9916f67973a5624d5265fbd7bae7) | 7 |
| Optimism | [Stellar](https://stellar.expert/explorer/testnet/tx/34b80acd8169e87266d73065eee07be26bf69e4763595182242e0ec63b976a0b) | [Optimism](https://sepolia-optimism.etherscan.io/tx/0xd1ef276698960ae6edc76ed71ad2706f30891fb98a12cbc060a3c8cd2fa9b0d2) | 9 |
| Polygon | [Stellar](https://stellar.expert/explorer/testnet/tx/a6e1bad79bb8b1d86ddb60e32840f48118748c56b151ec8a14b8e135525b2fb7) | [Polygon](https://amoy.polygonscan.com/tx/0x4c2d92716c45a32aefcf4efe1a7534663a425189e74732706f89a20f9f0e2051) | 9 |
| Avalanche | [Stellar](https://stellar.expert/explorer/testnet/tx/78cf2ab69f0d39a407364a10d22965718ec56e71a9e5f209adc975b120419e51) | [Avalanche](https://testnet.snowtrace.io/tx/0x7293186da022389811df8dd8858bcf0b9f66642dfc911d9a40948d6a403c8ceb) | 9 |

Each of them sent between 4,998.35 and 4,999.50 USDC. Circle may keep all of the fee we allow, at most 0.10 USDC here, so the app shows the least that will arrive. Money that is already on Stellar can be sent on in the same way, from Home or from a receipt.

The buyers' money goes straight from the book to the desk. A trading firm's discount shrinks with every second the fund stays closed, so the seller signs a minimum, never an exact amount.

A payment has no limit of its own. On testnet it cannot be more than the reserve holds: above that the app says so before the review, and offers to sell less or to pay out on Stellar. The API watches the reserve, refills it by itself and shows it at [`/health`](https://api.ebb.eaco1.xyz/health); the Proof page shows it too.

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

## Questions we get

**Who really pays in `cash_in`?** The fund, by redeeming the shares as it does for any holder. Ebb only delivers them, and for that the issuer has to approve its contract.

**Are there real buyers?** Not on Ebb yet: the buyers on testnet are ours. The [Live page](https://ebb-finance-six.vercel.app/live) shows real people waiting to buy BENJI on mainnet. In our replay of sales up to $10,000, they would have covered 47.5% of the value, and a typical seller who sold completely would have been paid 33 hours earlier.

**Where does the cross-chain reserve come from in production?** There is none. It only exists because our test dollar is not Circle's USDC.

**Who are the three price sources?** On testnet, three keys we hold ourselves. In production they would be the fund's administrator, its transfer agent and an independent data provider. Two of the three have to agree, each signing with Ed25519 and ML-DSA-65.

**Why not a pool that buys the shares?** A pool needs money set aside, and the seller pays for its wait. Ebb needs none: full price from a buyer or from the fund at a set time, and a payout on seven networks with one signature.

**What about large orders?** Buyers cover less of them: 32% of the value for sales up to $100,000, and 1% for all sizes, because of one $25 million sale. With `cash_in` the rest goes to the fund.

Addresses are in [`packages/sdk/src/deployment.json`](packages/sdk/src/deployment.json), the recorded transactions in [`packages/sdk/src/story.json`](packages/sdk/src/story.json).

## What is in here

| Folder | What it does |
| --- | --- |
| `contracts/` | The contracts (Rust, Soroban) and their tests |
| `packages/sdk` | Every call the app and the API make to the contracts |
| `apps/api` | Signs the test price, keeps demo buyers in line, keeps history. Never touches a visitor's money |
| `apps/web` | The site and the app (Next.js) |
| `docs/API-CONTRACT.md` | Which screen calls what |

If the API is down, selling, buying, cancelling and redeeming still work, as long as the last price is fresh and buyers are in line. History then comes straight from the network and goes back a few days.

## Run it

Needs Node 26. For the contracts also Rust with the `wasm32v1-none` target and the Stellar CLI.

```sh
npm ci
npm run dev                      # the web app, on http://localhost:4000

npm run test:contracts           # contract tests, also against copies of real mainnet tokens
npm run test:mutants             # break the contracts in hundreds of places and see that a test notices. Needs cargo-mutants
node contracts/mainnet.mjs       # take a fresh copy of those tokens (only reads mainnet)
npm test                         # SDK and API tests
npm run typecheck
```

Your own copy of the contracts, with your own test accounts:

```sh
npm run contracts                # build the wasm
npm run deploy -w @ebb/api       # deploy, make accounts, write deployment.json
npm run book -w @ebb/api         # after a change to ebb_book: deploy a new one and list the funds in it. Run payout with "-- --new" next
npm run payout -w @ebb/api       # deploy the desk for payouts on other networks and fill it with Circle's testnet USDC. The API keeps it filled
npm run story -w @ebb/api        # record the run shown on the Proof page
npm run api                      # start the API on http://localhost:4100
npm run check -w @ebb/api        # walk through everything on testnet
npm run check:payouts -w @ebb/api  # sell and pay out on all six networks. Needs no keys
```

`deploy` writes the test keys to `apps/api/.env`, which git ignores. Run only one API per deployment: two would trade from the same accounts and get in each other's way.

The web app talks to `https://api.ebb.eaco1.xyz`. For your own API set `NEXT_PUBLIC_EBB_API` to its address when you run or build the web app, and add the site's address to `EBB_ORIGINS` for the API. [`apps/api/ebb-api.service`](apps/api/ebb-api.service) runs the API on a Linux server.

## Known limits

- **The issuers are stand-ins.** `mock_issuer` and `mock_funds` play the companies behind the funds. No real issuer is involved.
- **The first buyers are our test accounts.** `apps/api` keeps them in line, so that a visitor always finds somebody.
- **On testnet, a payment to another network cannot be more than our reserve holds.** The rest can be received on Stellar.
- **Not audited.** Do not use this with real money.
- **Regulation is the largest risk.** The BENJI prospectus says transfers between holders are not a public market. Trading at the fund's own price avoids part of the problem, but introducing buyers and sellers can still need a licence.
- **A real fund has to agree.** BENJI only moves between approved wallets, so its transfer agent would have to approve Ebb's contract, and to take shares back from it for `cash_in`.
- **Without a buyer, you wait for the fund.** That is no faster than going there yourself, only less work. The app says so before anything is signed.
- **16 bids per fund, 4 buyers per sale, 3 orders per person.** This bounds what one sale costs and stops one person from blocking the line.
- **Payouts on other networks depend on Circle.** If its bridge or its API is down, the money arrives later. A payout to a wrong address cannot be undone.
- **LOBSTR can't trade here.** Its extension only signs for the main network.

## Next

**Ebb Credit**: borrow against shares while an order waits for the fund, for sellers who cannot wait until it opens. It is not built. Before that come a first issuer who approves the contract, and an audit.

## Licence

The code is under the [MIT licence](LICENSE). Not covered: the moebIcon Pro icons in `apps/web/vendor`, which keep their own licence, and the names and logos of funds, wallets and networks, which belong to their owners. Network logos: [web3icons](https://github.com/0xa3k5/web3icons) (MIT).
