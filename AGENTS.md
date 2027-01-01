# Working on Ebb

Ebb lets people who leave a tokenized fund swap with people who join it, at the fund's own price. It runs on Stellar testnet with test money. Start with the [README](README.md).

## Where things are

| Folder | What it is | Its guide |
| --- | --- | --- |
| `contracts/` | Soroban contracts in Rust. `ebb_book` matches and settles, `nav_guard` checks prices, `payout_desk` pays out on other networks. `mock_*`, `lend_demo` and `leaky_fund` are for the demo and the tests | [contracts/README.md](contracts/README.md) |
| `packages/sdk/` | Every call the app and the server make to the contracts | [packages/sdk/README.md](packages/sdk/README.md) |
| `apps/api/` | Signs the prices, keeps the demo buyers in line, keeps the history | [apps/api/README.md](apps/api/README.md) |
| `apps/web/` | The site and the app, in Next.js. Read [its own AGENTS.md](apps/web/AGENTS.md) first: this version differs from what you may know | [docs/API-CONTRACT.md](docs/API-CONTRACT.md) |
| `apps/docs/` | The documentation site, built from Markdown | [apps/docs/README.md](apps/docs/README.md) |
| `evidence/` | The 120-day replay of real BENJI orders | [evidence/README.md](evidence/README.md) |

## Commands

Needs Node 26. The contracts also need Rust. Run these from the root.

```sh
npm ci
npm run dev                  # the web app on http://localhost:4000. It uses our live API
npm run typecheck
npm test                     # SDK and server
npm run test:contracts       # after any change in contracts/
npm run build -w @ebb/web
```

With the web app running, `node scripts/check-app.mjs` in `apps/web` clicks through it in Chrome, on testnet. `EBB_ONLY=trade,lending` runs only those visitors. When you change a text it looks for, change it there too.

## Rules

- **Never commit keys.** They live in `apps/api/.env`, which git ignores. Testnet keys only.
- **Do not edit `deployment.json` or `story.json` in `packages/sdk/src` by hand.** The scripts in `apps/api/scripts` write them.
- **Do not run `deploy`, `book`, `lend`, `list` or `payout` without being asked.** They change what the demo uses. After `book`, the site and the server have to switch together: `book` at [`/health`](https://api.ebb.eaco1.xyz/health) must match `deployment.json`.
- **Run one API per deployment.** Two would trade from the same accounts.
- **The server is updated separately.** A change in `apps/api`, or in a part of `packages/sdk` it uses, has to be installed there too.
- **Convert amounts with `toUnits` and `fromUnits`.** The contracts count in 7 decimals. Round so that a buyer never pays more than the bid says.
- **Say what is simulated.** The issuers, the buyers in the demo and the lending market are ours. Do not write that a real fund or lender uses Ebb.
- **Figures in the README have to be true.** When the number of tests or mutants changes, update it.

## Style

- Plain, short English in the app and the documents. Say what happened, and what to do next.
- Comments say why, not what.
- Follow the code around you, and do not add a dependency for something small.
