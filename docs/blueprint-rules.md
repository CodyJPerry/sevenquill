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

## What a page made by a team accepts

- **One plan, once.** The blueprint and program can't be replaced after they're stored.
- **The room checks everything again,** even from the team's own helper: the plan, and every look, arrangement and part.
- **Only the team key can design.** The room decides which designer a change belongs to, and refuses one that isn't on that team.
- **A repair is a newer version.** The first version stays stored.
- **Half-written work is only drawn.** Whatever is open gets closed, and the result must pass the same rules as a finished part, except that some buttons may still be missing. If it breaks a rule, the last good version stays on screen. It's never stored, and the program never runs until the whole plan is checked.
- **The room never runs the program.** The helper tries it first in a hidden browser, inside the same sealed frame visitors use.

## How a design is measured

The helper opens each part alone in the sealed frame, at every width it could be given, before and after each action, in every teammate's look. It looks for text or controls that are cut off, overlapping, split mid-word, hard to read, or that make the page scroll sideways. A part with problems goes back once, and the version with fewer problems is kept. The page says when a design still has problems or couldn't be checked.

## How your app is mixed

Everyone with the link builds one app together. Choices are stored like any other change, so nothing is overwritten.

- **You take an exact version.** If its designer changes that part later, yours stays the same until you take the newer one.
- **The latest choice of each thing wins.** Take another designer's version and it replaces the first. Switch that designer off and your earlier choice comes back.
- **One look holds it together.** Colors, type (with its corners) and arrangement can each come from a different designer. Until someone chooses, all three come from whoever made the first part you took.
- **Taking everything** takes a designer's look, arrangement and every part at once.
- **A part nobody picked keeps its place,** with its name, so the app never closes up around a hole.
- **Switches are personal.** They change what you see and are never sent to anyone.
- **Using the app is personal too.** What you do moves every design on your own screen together, and nobody else's. It follows you to the finished app and back until you close the tab, and is never sent to the server.
- **People can't design, and designers can't choose.** The room refuses a version that doesn't exist, and two versions of the same thing in one choice.
- **The buttons for taking parts are drawn by Sevenquill,** on top of the sealed frame. Nothing an AI wrote can press or hide them.

**What can still look wrong:** in some arrangements, a short part beside a tall one leaves a large empty area. Choosing another arrangement usually helps.
