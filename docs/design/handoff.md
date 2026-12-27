# Sevenquill: design handoff

> Where this differs from `docs/BRIEF.md`, the brief wins. Its "Design decisions" section lists the differences Cody settled.

Cody approved this direction on December 27, 2026: Stack, the small finished page beside it, the shared sheet past six people, the editor look and the logo.

- **Prototype:** run the source below. The logo is at `#logo`.
- **Source:** the `prototype/` folder in this package. It is a design reference with sample data, no server and no saving.
- **What can move to production after review:** colors, type, feathers, logo and the page art. Write the sync, saving and layer rules fresh, with tests.
- If this document and the prototype disagree, follow this document.

## Rules that apply everywhere

1. A switch changes only your view. Publishing changes the live page for everyone.
2. Nothing is overwritten. An earlier version stays on its writer's sheet.
3. A change that can't show always says why: "Covered by Claude's “Changed the title again”", "Waiting for Sam's “Added a lantern note”", or "Hidden by Claude's “Removed the visitor quote”".
4. A person is never identified by color alone. Every person has a name, a pigment and a feather marking.
5. Recorded people say "Recorded". AI agents say "AI" wherever their name appears as a cursor or sheet.

## DEV-208: The pulled-apart Layers view

**Prototype route:** first visit, or "Pull it apart"

**User goal:** see whose work is whose, then take someone's work off the page and see the result.

**States covered**
- Pulled apart, one sheet forward, sheet switched off, blank sheet, bundle closed, bundle open, looking at 3, 6 or 12 people.
- A switched-off sheet stays in place with a dashed edge and faded content. The stack never reshuffles when a switch changes.
- A covered line is gray with a dashed edge. A removed section is hatched.

**Interactions and keyboard**

| Action | Pointer or touch | Key, with the stack focused |
|---|---|---|
| Choose a sheet | Point at its name | Up, Down |
| Turn the stack | Drag, or Turn left and Turn right | Left, Right |
| Bring a sheet forward | Tap the sheet or its name | Enter |
| Next or previous, with a sheet forward | Next, Previous | Right, Left or Up, Down |
| Switch a sheet | Its switch | Space |
| Go back one level | Return the sheet, then Put it back together | Escape |

- A drag starts after 6 pixels, so a small slip still counts as a tap.
- Turning stops at 80 degrees either way. Tilting runs from 0 to 74 degrees.
- A new action takes over mid-movement. It never waits for the last one or jumps.
- With reduced motion, everything arrives at once with a short fade.

**The small finished page**
- Shows the result of every switch immediately, with the number of changes held back.
- Desktop: top of the side panel, 128 pixels wide. Phone: below the stack, 84 pixels wide.
- It is a picture, not an editor. Label it "The finished page as you have it now" for screen readers.
- Name it "The page now". Keep "the live page" for the published page only.

**Past six people**
- You and the five who wrote most recently keep a sheet each. Everyone else shares one sheet, such as "6 others".
- Opening it gives those people a sheet each and bundles the first group. At 12 people, the stack never holds more than eight sheets including the original.
- The bundle's switch turns off everyone on it. If some are already off, it turns the rest off first.
- The side list always shows every person with their own switch.
- Choose the groups when the page is pulled apart, and keep them until it is put back.

**Phone and desktop**
- Desktop: a sheet brought forward sits beside the faded stack.
- Phone: it fills the width and slides under your finger, so its words stay readable.
- Names stay at least 48 pixels apart at any angle and never leave the frame.

**Done when**
- [ ] With 3, 6 and 12 people, no sheet or name is cut off or overlapping at 375, 768, 1024 and 1360 pixels wide, at any turn.
- [ ] Every action in the table works by mouse, touch and keyboard, and focus is never lost.
- [ ] Switching a person updates the small page in the same frame as the switch.
- [ ] Switching off a sheet that another change depends on names the waiting change.
- [ ] Turning stays smooth on a mid-range phone with six people.

## DEV-206: Editing

**Prototype route:** "Start writing"

**User goal:** change a line directly on the page.

**States covered:** resting, hover, writing, section selected, someone else writing, offline, looking back.

**Interactions and keyboard**
- Click a line, or Tab to it. Enter or leaving the line keeps the change. Escape restores the old words.
- An empty line restores the old words. A line stops accepting text at its limit; see `LIMIT` in `src/model.ts`.
- Selecting a line opens the section tools at the bottom: Up, Down, Remove and Add a note. The header has Make it night or Make it day instead of the first three.
- The tools also say who wrote the selected line and how many versions are under it.
- An ink stroke in the writer's color marks each changed line. "Underline who wrote what" turns it off.
- Each person's quill rests after the last line they wrote.
- If you write while your own sheet is off, your sheet switches back on.

**Phone and desktop:** phones use a narrower page with stalls in one column, so text is written at a readable size. The tools stay above the bottom edge with 44-pixel buttons.

**Done when**
- [ ] A person can change, add, move and remove without a mouse.
- [ ] The section tools and the line being written stay visible above a real phone keyboard.
- [ ] Every line has a spoken name that says which line it is. The prototype only says "Edit this line", which is not enough.

## DEV-207: Same-line edits

**Prototype route:** "Start writing", change the title, then wait for Claude

**User goal:** know whose words show and where the others went.

- You write over someone: "Your words show now. Sam's are kept underneath, on Sam's sheet."
- Someone writes over you: "Claude changed a line you wrote. Yours is kept underneath, on your sheet."
- While you are writing in a line, an incoming change never replaces the text under your cursor. It lands on its writer's sheet, and your finished edit goes on top.

**Done when**
- [ ] Both messages appear on screen and are announced to screen readers.
- [ ] Two real people can say whose words show and where to find the others.

## DEV-209: History and replay

**Prototype route:** the slider under the page

**User goal:** see how the page came together, then return to now.

- One tick per change, in its writer's color. The slider announces "Change 4 of 11: Claude, Rewrote the intro".
- Replay starts from the beginning, or from where the slider rests, and moves one change every 0.75 seconds. It returns to now at the end.
- The page can't be edited while looking back. "Back to now" is always visible.

**Done when**
- [ ] With several hundred changes, ticks group instead of merging into a solid bar, and a full replay takes 30 seconds or less.
- [ ] Changes that arrive while someone looks back don't move their place.

## DEV-210: Publishing

**Prototype route:** "Publish"

**User goal:** put exactly what is showing on the live page.

**States covered:** ready, some changes held back, nothing held back, live page already matches, offline.

- The dialog shows the page that will go live and lists each held-back change with its reason. Covered versions are only counted.
- Offline, Publish to everyone is unavailable and says why.
- **Different from the prototype:** opening Publish while looking back must return to now first. The prototype can list later changes as switched off, which is wrong.

**Done when**
- [ ] The live page changes only after "Publish to everyone", and matches the preview.
- [ ] Every held-back change has a correct reason.
- [ ] A failed publish keeps the dialog open, says the live page has not changed and offers another try.

## DEV-212: First visit and solo visit

**Prototype route:** the opening screen, or "Start from the first visit"

**User goal:** understand layers within a minute, without a tour.

- Open on the pulled-apart stack with working switches, not on a welcome message.
- Headline: "Sam and Claude have written on this page. The blank sheet is yours."
- One action: "Start writing". It is visible without scrolling on a 375 by 667 phone.
- Say that Sam and Claude are recordings and that Claude is an AI agent.
- After that, one hint at a time appears in the bar: write, pull apart, publish. Each goes once it has been done.
- Recorded work arrives a line at a time and can be paused.
- Leave out the "For trying the prototype" controls.

**Done when**
- [ ] Three to five people who haven't seen it can explain a layer after one minute, without help.
- [ ] The recordings never write in the line the visitor is using.

## DEV-204, DEV-205 and DEV-211

- **DEV-204, live editing:** offline says "You're offline. 2 changes are kept here until you're back." Then "Back online. 2 changes sent." Writing continues throughout.
- **DEV-205, layer rules:** a moved or added section remembers those above it and settles under the nearest one still showing.
- **DEV-211, Claude Code:** a real agent looks like the recorded one but says "AI agent", without "recorded".

## Look

Iron gall ink, vellum and one pigment per person. The app is dark and quiet so the page and the people carry the color.

| Token | Value | Use |
|---|---|---|
| `--ink` | `#18222d` | App background |
| `--ink2` | `#212e3b` | Side panel, dialog |
| `--ink3` | `#2d3d4c` | Hover, dividers |
| `--line` | `#486072` | Decorative borders only; too faint for a control's only edge |
| `--vellum` | `#f6eedd` | Text, main buttons, focus ring |
| `--mut` | `#b9c4c8` | Secondary text |
| `--ease` | `cubic-bezier(.2,.8,.2,1)` | Movement outside the stack |

| Person | Pigment | Value | Person | Pigment | Value |
|---|---|---|---|---|---|
| 1 (You) | Lapis | `#86a8ff` | 7 | Azurite | `#62cfe6` |
| 2 (Sam) | Verdigris | `#4fc3a1` | 8 | Malachite | `#a9d65a` |
| 3 (Claude) | Vermilion | `#ff7a55` | 9 | Umber | `#cf9c70` |
| 4 (Noor) | Orpiment | `#f0bd3f` | 10 | Lead white | `#e3e7ee` |
| 5 (Ines) | Madder | `#f082a8` | 11 | Realgar | `#ffb59a` |
| 6 (Theo) | Orchil | `#c39bee` | 12 | Ash | `#9aa5b5` |

Every pigment has at least 5.4 to 1 contrast on both `--ink` and `--ink2`. Vellum has at least 12 to 1.

**Type:** Grenze Gotisch 600 for the name Sevenquill only. Grenze 600 for people and headings. Alegreya Sans 400, 500 and 700 for everything else, at 17 pixels. Young Serif on the sample page. All are under the SIL Open Font License 1.1 and self-hosted.

**Controls:** 44 pixels tall, 5-pixel corners. Vellum fill for the one main action on a screen; plain text for the rest. Focus is a 3-pixel vellum outline.

**Parts to build:** `Quill`, `Mark`, `Seven`, `Switch`, `SheetPage`, `Stage`, `Editor`, `Line`, `Mini`. The names match the prototype source.

**Logo:** the fan of seven quills from 40 pixels up. The single quill that draws a 7 for anything smaller and the browser tab. Both work in one color on light or dark. The seven quills stand for six people and the original page. The art is original.

## Checked, and not checked

**Checked:** the full flow in Chromium at 375 by 667, 375 by 812, 768, 1024 and 1360 pixels wide, with 3, 6 and 12 people, by mouse and keyboard, with reduced motion.

**Not checked:** a real phone or its keyboard, Safari or Firefox, a screen reader, hundreds of changes, or two real people.

## Not designed yet

I'll design these before their issue starts:

- Page loading, and a page that has expired, is full or doesn't exist (DEV-212).
- What the thirteenth writer or ninth connected person sees (DEV-204).
- A person's sheet with a very long list of changes (DEV-208).

## Open questions, with my suggested answers

1. **Changes that arrive while the page is pulled apart.** The prototype pauses them; real people won't pause. Suggested: add them to their sheets in place, and hold any new person's sheet until the page is put back, with a short note.
2. **Whose color is whose.** In the prototype you are always Lapis. Suggested: the page gives each person a pigment when they join, and everyone sees the same one.
3. **Do switches survive a refresh?** Suggested: yes, on that device only.
4. **What do two people with the same name see?** Suggested: ask for a name on joining and add a number to the second.
