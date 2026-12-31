# Ebb server

**Signs the fund prices, keeps the demo buyers in line and remembers the history.** It never touches a visitor's money.

One Node process with SQLite and no web framework. If it is down, selling, buying, cancelling and redeeming still work, as long as the last price is fresh and buyers are in line.

[**Main README**](../../README.md) · [**Is it up?**](https://api.ebb.eaco1.xyz/health) · [**SDK**](../../packages/sdk/README.md) · [**Contracts**](../../contracts/README.md)

| [Prices](#prices) | [Demo buyers](#what-it-does) | [`cash_in`](#what-it-does) | [Reserve](#what-it-does) | [History](#endpoints) |
| --- | --- | --- | --- | --- |
| 19 funds, two sources each where there are two | Three test accounts, so a visitor always finds somebody | Hands ended orders to the fund, so no seller has to come back | Circle's USDC for payouts on other networks | Every event, also after the network has forgotten it |

## Contents

1. [What it does](#what-it-does)
2. [Prices](#prices)
3. [Endpoints](#endpoints)
4. [Settings](#settings)
5. [Run it](#run-it)
6. [Your own Ebb on testnet](#your-own-ebb-on-testnet)
7. [On a server](#on-a-server)
8. [Folder structure](#folder-structure)

## What it does

```mermaid
flowchart TD
  T([Every 45 seconds]) --> A["cash<br/>orders that ended go to the fund"]
  A --> B["price<br/>publish, if it is due or has moved"]
  B --> C["bids<br/>put the demo buyers back in line"]
  C --> D["cross<br/>match orders whose money came back"]
  D --> E["lab price<br/>for the two test funds on the Proof page"]
  E --> F["index<br/>save new events"]
  R([Every 2 minutes]) --> G["reserve<br/>top it up"]
```

*Figure 1. The two rounds. The first four jobs run once for every fund.*

- **A job that fails does not stop the others.** Its error shows up at `/health` until the job works again.
- **One transaction at a time.** The demo accounts are shared, so the jobs wait for each other, and a visitor gets a turn between two of them. The reserve is filled by new accounts, so it runs beside the rest.
- **A demo bid is renewed** when less than 80% of it is left, or when it ends within a day.
- **The reserve** is filled up to 500,000 USDC, by at most three new testnet accounts per round. Under 100,000 the server reports a problem.

**USTRY gets no demo buyer at full price**, so that a visitor can watch the fund itself pay for a whole order.

## Prices

```mermaid
flowchart LR
  A["First source<br/>the issuer's own figure or feed"] --> C{"Less than<br/>1% apart?"}
  B["Second source<br/>Reflector or DefiLlama"] --> C
  C -->|No| X([No new price])
  C -->|Yes| D{"A closing since the last price,<br/>or moved by 0.5%?"}
  D -->|No| W([Wait])
  D -->|Yes| S["Sign with 3 keys<br/>Ed25519 and ML-DSA-65 each"]
  S --> G["submit_nav<br/>steps of at most 2%"]
```

*Figure 2. From the source to the contract.*

- **While one source is silent, the other counts alone.** If both are silent, nothing is published.
- **BENJI and WTGX** are always $1 by their funds' own rules, so they need no source.
- **Old prices are refused:** after 6 days for Chainlink and Spiko, and after 14 for Centrifuge, which publishes less often.
- **A price is read at most every 10 minutes** per fund, and moves at most four steps per round.

Which fund uses which source is in the [main README](../../README.md#real-prices), and in the code in [`src/sources.ts`](src/sources.ts). All three signing keys are ours: on testnet they show how the check works, not that the price is independent.

## Endpoints

| Endpoint | Answers with |
| --- | --- |
| `GET /health` | `ok`, `lastRun`, `problems` by job, `reserve` with `usdc` and `low`, and the `book` it follows |
| `GET /trades?account=G...` | That account's sales and purchases, newest first, in the SDK's `Trade` form |
| `POST /demo/meet` | `{ tx }`: a demo account took the other side of one waiting order |

`/demo/meet` takes JSON. `fund` may be left out and then means BENJI.

```json
{ "side": "sell", "id": "123", "fund": "USDY" }
```

A refusal is `{ "error": "...", "code": 303 }`. `code` is there when a contract refused, or would have ([all codes](../../docs/API-CONTRACT.md#5-errors)).

| Status | When |
| --- | --- |
| 400 | The account, side, order or fund makes no sense |
| 404 | There is no such endpoint |
| 409 | Ebb refused, with the reason in `error` |
| 413 | More than 1,000 characters were sent |
| 429 | More than 10 `/demo/meet` calls in a minute, over all visitors |
| 500 | Something went wrong on our side |

## Settings

They go in `apps/api/.env`, which git ignores. **Testnet keys only.**

| Name | Default | What for |
| --- | --- | --- |
| `PORT` | `4100` | |
| `HOST` | every address | Set it to `127.0.0.1` behind a web server |
| `EBB_DB` | `ebb.db` | The SQLite file with the history |
| `EBB_ORIGINS` | `http://localhost:4000` | Sites that may call the API from a browser, separated by commas |
| `EBB_KEY_...` | made by `deploy` | The secret keys of 12 test accounts |
| `EBB_PQ_NAV_1` to `_3` | made by `deploy` | The ML-DSA-65 seeds of the three price sources |

## Run it

Needs Node 26, which runs the TypeScript as it is. There is no build step. From the root of the repository:

```sh
npm ci
npm run api                      # on http://localhost:4100
npm test -w @ebb/api             # 27 tests, without a network
npm run typecheck -w @ebb/api
```

The server needs the keys of the deployment it follows, so make your own first. **Run only one server per deployment:** two would trade from the same accounts and get in each other's way.

## Your own Ebb on testnet

Build the contracts with `npm run contracts`, then run these with `-w @ebb/api`:

| Command | What it does | When |
| --- | --- | --- |
| `npm run deploy` | Makes the accounts and keys, deploys everything, writes `deployment.json` | Once |
| `npm run payout` | Deploys the desk for other networks and fills its reserve | After `deploy` |
| `npm run payout -- --new` | The same with a new desk | After `book` |
| `npm run book` | Deploys a new `ebb_book` and lists the funds in it. Orders in the old one end there | After a change to `ebb_book` |
| `npm run lend` | Deploys the DEMO lending market with test USDC, and the fund that froze a buyer | After `book` |
| `npm run list` | Puts new funds on testnet, next to the others. Restart the server after it | After adding one to [`funds.ts`](../../packages/sdk/src/funds.ts) |
| `npm run prices` | Brings every price to the real one at once | When prices are far off |
| `npm run lab` | Gives the test funds on the Proof page a new price | When that rule cannot be tried. The server also does it |
| `npm run story` | Records the runs on the Proof page in `story.json`: one holder's story, the bad sales, and a loan that is liquidated | After a new deployment, and after `lend` |

Two more walk through the live app as a new visitor, and need no keys:

| Command | What it does |
| --- | --- |
| `npm run check` | Everything the app can do, on testnet. The server has to be up |
| `npm run check:payouts` | Sells and pays out on all six networks. Add names to try only those: `-- base polygon` |

## On a server

[`ebb-api.service`](ebb-api.service) runs it with systemd. It listens on `127.0.0.1` only, so put a web server with HTTPS in front of it. Keep the keys in `/etc/ebb/api.env`, and add the address of your site to `EBB_ORIGINS`.

For the web app, set `NEXT_PUBLIC_EBB_API` to the server's address when you build it.

## Folder structure

```text
src/
  server.ts       the endpoints and the two timers
  keeper.ts       every job, one at a time
  sources.ts      where each real price comes from
  nav.ts          signs a price and delivers it, step by step
  keys.ts         the test accounts, and both kinds of signature
  reserve.ts      fills the reserve for other networks
  store.ts        the history, in SQLite
scripts/          the commands above
test/             signatures, office hours, prices, and the store
ebb-api.service   for a Linux server
```
