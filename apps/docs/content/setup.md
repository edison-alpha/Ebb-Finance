# Local setup

Run the web app against our live API, or your own copy of the contracts.

## What you need

Node 26. The contracts also need Rust with the `wasm32v1-none` target, and building needs the Stellar CLI.

## Run the app

```sh
npm ci
npm run dev                # the web app, on http://localhost:4000
npm run dev -w @ebb/docs   # these docs, on http://localhost:4200
```

## Check your changes

```sh
npm run typecheck
npm test                   # SDK and server
npm run test:contracts     # after any change in contracts/
npm run build -w @ebb/web
```

## Your own copy on testnet

```sh
npm run contracts          # build the wasm
npm run deploy -w @ebb/api # deploy, make accounts, write deployment.json
npm run api                # the server, on http://localhost:4100
```

Set `NEXT_PUBLIC_EBB_API` to your server's address for the web app, and add the site's address to `EBB_ORIGINS` for the server.

> **Warning** Testnet keys only. They live in `apps/api/.env`, which git ignores. Run only one server per deployment.
