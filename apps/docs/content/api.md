# Server API

The server signs prices, keeps the demo buyers in line and remembers the history. It never touches a visitor's money.

## Endpoints

The live server is at `https://api.ebb.eaco1.xyz`.

| Endpoint | Answers with |
| --- | --- |
| `GET /health` | `ok`, the last round of jobs, open problems, the payout reserve and the contract it follows |
| `GET /trades?account=G...` | One account's sales and purchases, newest first |
| `POST /demo/meet` | A demo account takes the other side of one waiting order |

```json
{ "side": "sell", "id": "123", "fund": "USDY" }
```

Without `fund` it means BENJI.

## Answers that refuse

A refusal is `{ "error": "...", "code": 303 }`. `code` is there when a contract refused, or would have.

| Status | When |
| --- | --- |
| 400 | The account, side, order or fund makes no sense |
| 404 | There is no such endpoint |
| 409 | Ebb refused, with the reason in `error` |
| 413 | More than 1,000 characters were sent |
| 429 | More than 10 `/demo/meet` calls in a minute, over all visitors |
| 500 | Something went wrong on our side |

## What it does on a timer

Every 45 seconds, for each fund: send ended orders to the fund, publish a price if due, put the demo buyers back in line, match orders and save new events. Every 2 minutes it tops up the payout reserve.
