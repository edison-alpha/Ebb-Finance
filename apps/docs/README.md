# Ebb docs

**The guides for visitors and developers.** A Next.js site built from Markdown that ships as static files. It needs no wallet, keys or server.

```sh
npm ci
npm run dev -w @ebb/docs          # http://localhost:4200
npm run typecheck -w @ebb/docs
npm run build -w @ebb/docs        # static site in apps/docs/out
npm run test:e2e -w @ebb/docs     # links, search, mobile. PLAYWRIGHT_CHANNEL=chrome uses your Chrome
```

## Edit a guide

1. Edit a file in `content/`. The first line is the H1, then a blank line, a plain-text summary and another blank line.
2. Keep H2 headings plain and unique. Link to other guides as `/sell/`, and to the app as `{{app}}/exit`.
3. Add a new file to `lib/docs.ts`.

Markdown is rendered as trusted HTML, so never load it from somewhere you haven't read.

Facts here come from the code and the [main README](../../README.md). Change them together, and say what is simulated.

## Deploy

Publish `out/` on any static host. At build time, `NEXT_PUBLIC_DOCS_URL` is this site's address (Vercel sets it itself) and `EBB_APP_URL` is the app's. The web app links to https://docs-taupe-ten.vercel.app; set `NEXT_PUBLIC_EBB_DOCS` there to use another address.
