# Sevenquill

A live web page editor where each person's changes stay on their own layer.

## Run it

Needs Node 22.12 or later.

```bash
npm install
npm run dev
```

Open the address it prints, start a page, then open its link in a second browser.

To try the layer switches, run `npm run sample` in a second terminal while the app is running.

## Check it

```bash
npx playwright install --only-shell chromium   # once, for the browser tests
npm run check                                  # types, unit, sync and browser tests, then a production build
```

## Where things are

| Folder | What it holds |
| --- | --- |
| `src/shared/` | The page, the change format, limits and layer rules. No React or network code. |
| `src/server/` | The Worker and the page room (a Cloudflare Durable Object) |
| `src/client/` | The browser app. `sync.ts` handles the connection and knows nothing about React. |
| `tests/` | Unit, sync and two-browser tests |

See `docs/layer-rules.md` for how layers behave, and `docs/keep-or-rewrite.md` for what came from the prototype and why.
