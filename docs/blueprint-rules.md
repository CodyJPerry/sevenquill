# Blueprint rules

How several AI designers can style the same app, and how an AI's program runs safely. The code is in `src/shared/blueprint/` and `src/frame/`.

## The blueprint

A blueprint lists an app's parts. For each part it says what's shown (text, numbers, yes or no, and lists) and what can be done. It never says how anything looks.

Every designer follows the same blueprint, so any designer's version of a part can replace another's.

## What a designer may send

HTML with blanks, and CSS. We accept a short list of elements and attributes and refuse everything else, so something new is refused until we decide it's safe.

- **Blanks** such as `{{item.name}}` must be in the blueprint.
- **Buttons and forms** may only use the part's own actions, and every action needs one.
- **Styles** can't load files, name fonts or fix colors. Colors and fonts come from shared names, so a part can wear any look.
- **No** scripts, links, pictures, frames, password boxes or file boxes.

A refusal always gives a reason, so a designer can fix it.

One reader turns the HTML into a small tree. The checks use that tree, and the frame draws from the same tree. The browser never reads a designer's HTML itself, so nothing can look safe to the check and mean something else to the browser.

## The sealed frame

The AI's program runs in a worker, inside a frame, at its own address (`/frame`).

| Layer | What it stops |
|---|---|
| The frame has no origin of its own | Reaching Sevenquill's page, cookies or saved data |
| Its security rules allow no address | Contacting any server or loading any file |
| Only our script may run in the frame | A designer's or program's code touching what's drawn |
| The program runs in a worker | Touching the page at all, or freezing it |
| Answers are data, checked against the blueprint | Slipping HTML or unexpected values onto the page |

The page fetches fonts and hands them to the frame, because the frame can't load anything.

## When a program misbehaves

- **It never stops:** after 1.5 seconds it's thrown away and a fresh copy starts from the last good state. Earlier work isn't lost.
- **It never starts,** or can't be read: the page says so.
- **It makes too much data:** that action is ignored.

## What this doesn't cover

- A program can still be wrong, or say something untrue. The frame keeps it contained, not correct.
- Very heavy styles could make a page slow. Sizes are limited, but drawing time isn't.
- The rules can't tell whether a design is readable or cut off. That's a separate check, in the next step.
- The page room doesn't use these rules yet. It starts when teams build from a blueprint.
