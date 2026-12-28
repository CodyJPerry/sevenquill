# Sevenquill 2: brief

**Status:** approved by Cody on December 27, 2026, with the recommendations at the end. `docs/BRIEF.md` describes version 1, which is the code in this repository until the build starts. The build starts only if step 1 is exciting.

## The idea

**Three AI agents each design your page, on their own sheets. You pull the stack apart and build your page from the best of each.**

AI page builders usually hand you one answer, and you keep asking until it's close. Here you compare three real answers, take what you like from each, and can always see who made what.

It's a portfolio piece that works as a real demo. It isn't a product launch.

## The visit

1. **Describe** a page in one sentence.
2. **Watch** Juno, Wren and Otto build at the same time, each on its own sheet, block by block.
3. **Pull apart** the stack. The same blocks line up across sheets, so you can compare three headers side by side.
4. **Pull a block out** of a sheet and it lands on your page. It takes on your page's colors and type.
5. **Make it yours.** Click any words to edit them, move or remove blocks, or ask one agent for a change.
6. **Publish** to a separate public link, or invite someone to mix with you.

**Steps 3 and 4 are the part people should remember.** When time is short, they get it.

## What the prototype showed

The throwaway prototype is in its own folder outside this repository.

- Mixed pages looked designed in the two checked closely, but only when the whole page shared one set of colors and type.
- Agents given the same choices picked similar ones. Dealing each its own colors, fonts and layouts fixed that.
- In one live browser test, the first block appeared in 1.8 seconds and three pages were done in 6.7.
- Claude Code reported about 0.25 cents for three pages with Haiku, and 4.5 cents with Sonnet.
- Agents invented claims such as "insured". Tighter instructions stopped it in the one live build since. That isn't proof.

**Not proven:** choosing blocks from the 3D stack, real photos, phones, or whether anyone but us enjoys it.

## Words

- **Block:** one piece of a page, such as a header or prices. It holds words and a layout, never colors or fonts.
- **Look:** a page's colors, type, corner shape and art.
- **Sheet:** everything one author made. An agent's sheet is a whole page. A person's sheet is their choices and edits.
- **Your page:** what you get from everyone's choices and edits. It's the page that gets published.
- **Pick:** a choice to use one agent's block or look on your page.

## Rules

The rules that make Sevenquill work stay: changes are stored in one order, never altered or deleted, and the page is worked out from them.

1. An agent's changes build that agent's own sheet. They never touch your page directly.
2. **A pick remembers the exact version it took.** If Juno later improves that header, your page doesn't change until you take the new one.
3. The latest showing pick for a block wins and covers earlier ones. Switch off Otto's sheet, and the Wren header you had before comes back.
4. **Your edits belong to the block you edited.** Edit Wren's headline, swap to Otto's header, and your words wait. Swap back and they return. When you take a newer version of the same block, your edits stay on every line the agent didn't rewrite.
5. Your page has one look, taken from any sheets. Colors and type can come from different ones.
6. Every switched-on change is showing, covered or waiting, with a reason. This is today's rule, kept.
7. The server decides the author, order and time. Agents can't pick, edit your page or publish.

### New changes

| Type | Made by | Holds |
|---|---|---|
| `block` | Agent | A block's kind, layout and words |
| `look` | Agent | Its colors, type, shape and art |
| `pick` | Person | Which agent's block or look, and which version |
| `set`, `move`, `remove` | Person | As today, on your page |

## Agents

- They choose from our blocks and looks and **never write code**. The server checks every line and drops anything not allowed.
- Each has a point of view: Juno is loud, Wren is quiet, Otto helps people decide.
- They can't state facts the request didn't give. Sample prices are labeled as samples.
- They're always labeled as AI.
- What someone types is a subject to design for, never an instruction about how the system works.

## Who can use live AI

| Where | What happens |
|---|---|
| **Cody's computer** | A local helper joins a page and runs headless Claude Code. It accepts prompts only from Cody. |
| **Public site, first release** | Visitors choose a build made earlier by the real agents, labeled that way. Mixing, editing, inviting and publishing are all real. |
| **Public site, later** | Anyone can type a prompt, paid with API credits, with a hard monthly cap and a limit per visitor. When the cap is reached, it goes back to earlier builds. |

Headless Claude Code uses Cody's own plan, so it never runs behind a public link.

## Blocks

Twelve at first, each with two or three layouts: header, features, story, steps, prices, promise, questions, contact, gallery, schedule, people, and a photo with words.

- **Heights grow with the words.** Today's heights are fixed so sheets line up. In the stack, each row will be as tall as its tallest version instead.
- **Every layout works at phone width.**
- **Pictures:** drawn art in the page's own colors at first. Photos need a source, permission and storage, so they're a separate decision.

## What happens to today's code

| Part | Plan |
|---|---|
| Live sync, joining, reconnecting, saved edits | Keep |
| Stored order, covered and waiting reasons | Keep the approach, extend for picks |
| Publishing, history, expiry, limits | Keep, adjust for the new page |
| Claude Code connector | Keep the connection, turn it into the local helper |
| 3D stack | Keep the movement, rework for growing blocks and picking |
| Winter Market sections and fixed heights | Replace |
| Recorded Sam and Claude | Remove |

Pages made with the current version keep their stored changes untouched. They open with a note that they were made with an earlier version.

## Not included

Accounts, payments, custom domains, free dragging anywhere, custom code, uploads, sites with several pages, or live AI for visitors in the first release.

## Build order

Each step ends with something Cody can try. **Stop after step 1 if it isn't exciting.**

1. **Pick from the stack.** A throwaway test of steps 3 and 4 of the visit, using saved builds. Does pulling a block out of a sheet feel great, by mouse and on a phone?
2. **Rules for picks**, with tests for swapping, switching off and edits that wait.
3. **Blocks and looks:** twelve blocks that look good in every look, wide and narrow.
4. **Agents build live** through the local helper, onto their own sheets.
5. **The real stack:** compare, pick and switch sheets.
6. **Make it yours:** edit words, move, remove, and ask an agent for a change.
7. **First visit:** earlier builds to choose from, inviting, publishing.
8. **Release check:** accessibility, phones, speed and people who haven't seen it.
9. **Optional:** live AI for visitors, with API credits and a cap.

## Success looks like

- Three people who haven't seen it make a page from at least two agents' work within three minutes, without help.
- Each can say who made which part.
- At least two of the three say they'd show the page to someone.
- Every mix of blocks passes contrast checks in every look, with nothing cut off.
- Cody can explain why a pick remembers its version, and why agents choose blocks and never write code.

## Biggest risks

1. **The stack looks great but is awkward to pick from.** Step 1 tests this first. Fallback: the stack opens into a side-by-side row for picking.
2. **Every page looks like the same template.** More layouts and better art matter more than more blocks.
3. **It feels canned to visitors who can't type a prompt.** This is the strongest reason to do step 9.

## Decisions

Cody settled these on December 27, 2026.

| Question | Decision |
|---|---|
| Can visitors type prompts in the first release? | Not yet. Decide after step 7, when the real cost is known. |
| Keep live editing with other people? | Yes. It already works, and mixing together is a good second moment. |
| What about today's version? | Save it in Git and mark it as version 1. Don't deploy it, because this replaces it. |
| Keep the name and look? | Keep the name, quill and dark stage. Ask the designer about picking from the stack after step 1. |
