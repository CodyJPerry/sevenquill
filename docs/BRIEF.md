# Sevenquill: implementation brief

**Status:** scope approved by Cody on December 27, 2026. The design was approved the same day.

You are building a live web page editor where each person's or AI agent's changes stay on their own layer. Layers can be lifted out, replayed, or left behind when publishing.

## Which source wins

| Question | Source |
|---|---|
| What to build now, and when it's done | The Linear issue |
| Rules, data, limits, technology | This file |
| Look, wording and interactions | `docs/design/handoff.md`, with source in `docs/design/prototype/` |
| Scope | `docs/CONTRACT.md` |
| Working example of the feel | `docs/reference/prototype/` and `docs/reference/screenshots/` |
| Working example of syncing | `docs/reference/sync-spike/` |

If two sources disagree, stop and ask Cody. Where the prototype differs from this file, this file wins.

## Words

- **Section:** one block of the page.
- **Change:** one finished edit by one author. Never altered or deleted.
- **Layer:** all the changes by one author.
- **Original:** the sample page before any changes.
- **Showing:** a change that is switched on and visible on the page.

## The sample page

Its text and order are `BASE` in `docs/reference/prototype/src/model.ts`. The five section kinds are header, note, stalls, quote and details. A person can add only notes. The header stays first and can't be moved or removed. Its scene is `day` or `night`.

## Changes

Every change has:

| Field | Set by | Notes |
|---|---|---|
| `seq` | Server | Its position in the one shared order |
| `ref` | Client | Random unique ID, so a resend is stored once |
| `author` | Server | From the connection, never from the message |
| `at` | Server | Time received |
| `type` | Client | `set`, `add`, `move` or `remove` |

- `set`: section, field, new value.
- `add`: new section ID, starting text, and `above`.
- `move`: section and `above`.
- `remove`: section.

`above` lists every section that was above the new spot when it was placed, nearest first. It always ends with the header.

Don't reuse a field name for two purposes. In the spike, the resend ID overwrote the edited field's name, and a test comparing only the clients missed it. Test the resulting page as well as whether clients agree.

## Rules

The page is a pure function of the original, the ordered changes and the switches. Keep this code free of React and network code.

1. Start from the original. Apply switched-on changes in `seq` order.
2. **Set.** The latest showing change to a field wins. Earlier ones are **covered** by it. The same applies to the header's scene.
3. **Place.** Put an added or moved section directly below the first section in `above` that is currently on the page. When several sections share a spot, the latest goes nearest.
4. **Move.** The latest showing move of a section wins, and earlier ones are covered.
5. **Remove.** The section leaves the page. Earlier showing changes to it are covered by the removal, and later ones wait.
6. **Waiting.** A switched-on change to a section that isn't on the page waits, and names the cause: the author and change that adds it but is off, or the change that removed it.
7. Every switched-on change is showing, covered or waiting. There is no silent fourth case.
8. Switching never writes to the page's history. Off and on again gives the same page.

The prototype fails rules 3, 4 and 7. After a neighbor is hidden, an added section drops to the bottom, and a move does nothing without a reason.

## Switches, history and publishing

- **Switches are personal.** They change what you see, not what others see. They are remembered in your browser for that page. New changes start switched on.
- **History is personal.** Looking back affects nobody else, and you can't edit while looking back.
- **Publishing is shared.** It saves the exact list of changes that were showing when the confirmation opened, plus those changes' covered ones, and replaces the public page. Waiting and switched-off changes are held back and listed.
- Anyone with the editing link can publish. The public page has a separate link that sends only finished page content: no authors, drafts, switches or editing link.
- AI agents can't publish.

## Sync

One room per page, as a Cloudflare Durable Object with SQLite storage.

1. The client sends a change with its `ref`.
2. The room checks it, stores it, gives it the next `seq` and sends it to everyone, the sender included.
3. A `ref` already stored is answered with the stored change.
4. On reconnecting, the client sends its last `seq`, gets everything after it, then resends its unconfirmed changes.
5. Show your own change at once, before it's confirmed. When confirmed, use the server's order.
6. Edits are sent when finished: on Enter or on leaving the field, never per keystroke. If you're still typing in a field when someone else's edit arrives, keep your text.
7. Cursors and "is editing this line" are never stored. Send positions relative to a section or field, not in pixels, at most ten times a second.

Use hibernating WebSockets so an idle page costs nothing. The spike takes the author's name from the address, which anyone could fake. Don't copy that part.

**Joining.** No accounts. A person picks a display name and the server gives them an author ID, a color and a secret token kept in the browser. The token brings them back to the same layer after a refresh.

## Limits

These are starting values. Enforce them on the server and keep them in one file.

| Limit | Value |
|---|---|
| People and agents connected to a page | 8 |
| Authors on a page | 12 |
| Changes on a page | 1,000 |
| Text in one field | By line, below |
| Display name | 24 characters |
| Finished changes per author | 60 a minute |
| Page deleted after | 30 days with no changes, including its public page |

| Line | Characters |
|---|---|
| Quote | 90 |
| Header text, note text, stall descriptions, quote's name | 64 |
| Every title and heading | 40 |
| Hours, place and price | 34 |
| Header button | 26 |
| Stall names | 18 |

These come from the design, whose sections have fixed heights so sheets line up. They apply to new changes. Longer text stored earlier is never altered.

Page links use at least 128 bits of randomness. Pages aren't listed anywhere and ask search engines not to index them. Treat all text as plain text. At a limit, say what happened and keep the page readable.

## Claude Code connector

A small Model Context Protocol server that Cody runs on his computer with an editing link. Its tools: read the page, edit text, add a note, move a section, remove a section. It joins through the same room, with the same checks and limits, as an author marked as an AI agent. It holds no AI key, because Claude Code supplies the AI.

## Recorded collaborators

A new page opened alone plays Sam and Claude from a script, as in the prototype, labeled "Recorded". The script lives on the server. The page creator's browser plays the typing and cursors, then asks the room to add the next scripted change, which the room stores under the recorded author. A client can never send its own text as Sam or Claude. Skip a recorded change to any line the visitor has already edited. When a second person joins, stop the recording.

## Technology

- React, TypeScript and Vite, served by a Cloudflare Worker with its Durable Object.
- **The one major new technology is Durable Objects.** Keep it inside the page room.
- Vitest for rules and Playwright for browser checks are suggestions. Explain any change.
- The Layers view is CSS 3D in the prototype. Keep that unless the approved design or six-person speed needs more, and ask before adding a 3D library.
- **Fallback, only if DEV-207 fails:** Yjs for text inside a field, with the ordered list kept for everything else. Ask first.
- **Runs on your own computer** (Cody's decision, December 28, 2026). `npm run dev` runs the Worker and its Durable Objects in Cloudflare's local runtime, with no account. There is no hosted version to keep up to date. This replaces the earlier plan to host it on Cloudflare's free plan.
- Ask before anything that costs money.

## Design decisions

Cody settled these on December 27, 2026, where the handoff, this brief and Linear disagreed.

- **Look:** DEV-206 and DEV-207 use the approved design, not the first prototype's look.
- **Replay:** 20 seconds or less, even with 500 changes.
- **Edits made after a section was removed** wait, as in rule 6. The design prototype calls them covered.
- **Notes:** a page can have several. The design prototype allows one.
- **Someone else writing:** show their quill on the line, never their unfinished words.
- **Pasted text that is too long:** keep what fits and say it was shortened.
- **Pigments:** the page gives each person one in joining order, and everyone sees the same one.
- **Same name twice:** add a number to the second.
- **Changes arriving while the page is pulled apart:** add them to their sheets in place. Hold a new person's sheet until the page is put back, with a short note.
- **Section heights:** some are taller than the design's, which were too short for lines filled to their limits. `src/client/layout.ts` has the values.
- **"Getting there":** its text must be cream on every view. The design prototype misses this outside the stack.

Built from Claude's recommendations, for the designer to review:

- **Invite:** a button beside Publish that copies the link.
- **Name:** an optional field beside "Start writing", and a short form for people who are invited.
- **Page states:** loading, missing or expired, full and offline each say what happened.
- **Long lists of changes:** older ones fold away after the newest five.
- **Word:** the app says "sheet" where this brief says "layer".

Added limits: 60 new pages a minute from one address, and one publish every two seconds per page.

## Suggested reuse

- **Port with tests, after fixing the rules:** `prototype/src/model.ts`.
- **Behavior reference, restructure:** `prototype/src/main.tsx` and `site/style.css`.
- **Port the checks:** `sync-spike/sync.test.ts`.
- **Leave behind:** the scripted timing mixed into the editor, and the spike's joining code.

Confirm this in DEV-204 and explain it to Cody.

## Build order

1. DEV-204: two browsers, one live page
2. DEV-205: layer rules
3. DEV-206, then DEV-207: editing and same-line edits
4. DEV-208, 209, 210: Layers view, history, publishing
5. DEV-211: Claude Code joins
6. DEV-212, then DEV-213: solo visit and release check

## Boundaries

- Use no code, designs, internal knowledge or product ideas from any employer.
- The repository is public, by Cody's choice. Pushing and deploying each need Cody's go-ahead.
- Cody directs and reviews. Don't ask him to write code.

## Not proven yet

- Whether whole-line editing makes sense to two real people
- Whether new visitors understand layers within a minute
- Speed on a real phone, Safari, Firefox and screen readers
