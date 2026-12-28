# Sevenquill

A live web page editor where each person's or AI agent's changes stay on their own sheet. Pull the page apart to see whose work is whose, take anyone's off, replay how it was made, and publish only what you can see.

## Run it

Needs Node 22.12 or later.

```bash
npm install
npm run dev
```

Open the address it prints and choose **Start writing**. **Invite** copies a link to open in a second browser.

To try a page with every kind of change, run `npm run sample` in a second terminal while the app is running.

## Have a team of AI designers build an app

Needs Claude Code, signed in. With the app running, start this in a second terminal:

```bash
npm run designers
```

Open the address it prints, describe an app, website, tool or small game, and choose 3 or 6 designers. One plan is written first, then everyone designs the same working app in their own way. Anyone with the link can watch the code being written and use every version.

Every designer has a poster on the wall. Click one to unfold their whole page, then click a block to put it on your page, and again to put it back. Use the arrow keys for the next designer and Escape for the wall, or line up every header, price list or story to compare them. Everyone with the link builds the same page. On a phone, swipe between pages and tap to take a block.

This runs Claude Code on your computer and uses your plan. The screens answer only this computer, and the app itself has no way to send a prompt. To build on another copy of the app, add its address: `npm run designers -- https://example.com`.

Designers are told not to invent facts, prices or reviews, and made-up prices must be labeled as examples. They can still get things wrong, so read a page before using it.

## Let Claude Code join a page

Needs Claude Code. With a page open, copy its editing link and run:

```bash
npm run connect -- <editing link>
```

Then start a new `claude` session in this folder and ask it to read the page. Its edits appear live on a sheet labeled "AI". There is no AI key here: Claude Code brings its own. To disconnect, run `claude mcp remove --scope local sevenquill`.

Any program with an editing link could join as a person instead, so the label relies on the connector being honest.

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
| `designers/` | Runs a team of designers through Claude Code on your own computer |
| `connector/` | Lets Claude Code join a page, through the same connection code as a browser |
| `tests/` | Unit, sync and browser tests |

See `docs/release-notes.md` for limits, costs and what hasn't been tested, `docs/layer-rules.md` for how layers behave, and `docs/keep-or-rewrite.md` for what came from the prototype and why.
