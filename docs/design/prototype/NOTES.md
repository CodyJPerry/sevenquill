# Sevenquill prototype

One clickable flow around Stack, the Layers view Cody picked on December 27, 2026. Fan and Rack are in the first commit. Sample data only; nothing is saved or sent.

Flow: first visit, write on the page, pull it apart, switch someone off, publish what shows, see the live page. The logo is at `#logo`.

## Choices, approved by Cody on December 27, 2026
- **Live page beside the stack:** a small finished page follows every switch.
- **Past six people:** you and the five who wrote most recently keep a sheet each. Everyone else shares one sheet, "6 others". Opening it gives those six a sheet each and bundles the first six. The most on screen is six people, one bundle and the original. The bundle's switch covers everyone on it; the side list always has all 12 people.
- **Quills as cursors:** each writer's feather rests at the end of the last line they wrote.
- **Who wrote what:** an ink stroke under each changed line, plus the writer's name when you select the line.

## Rules shown
- Switches change your view. Publishing changes the live page for everyone, and lists what stays behind and why.
- A line keeps every earlier version underneath. If someone writes over yours, the page says so.
- An added or moved section remembers those above it, and settles under the nearest that still shows.
- Recorded people pause while the page is pulled apart, while you look back, and while you are in the same line.
- On a phone the sample page has its own narrower layout, so lines are edited at a readable size.

## Keys
Tab reaches each line. Enter keeps a change and Escape drops it. From the page itself, Enter pulls it apart. Up and Down choose a sheet, Left and Right turn the stack, Enter brings a sheet forward, Space switches it, Escape goes back.

## Research
Borrow: [Edge 3D View](https://learn.microsoft.com/en-us/microsoft-edge/devtools/3d-view/), [Firefox Tilt](https://hacks.mozilla.org/2011/12/new-developer-tools-in-firefox-11-aurora/), [Upwelling](https://www.inkandswitch.com/upwelling/).
Avoid: all-or-nothing merging, as in [Figma branches](https://help.figma.com/hc/en-us/articles/5691189138839-Merge-branch-into-main-file).

## Licenses
Grenze Gotisch, Grenze, Alegreya Sans and Young Serif: SIL Open Font License 1.1, self-hosted. The market scene is adapted from the first Sevenquill prototype. The logo is original.

## Checked
`npm run check` for the rules. `npm run build`, then `node test.mjs`: the whole flow in Chromium at 375x667, 375x812, 768, 1024 and 1360 px wide, with 3, 6 and 12 people, by mouse and keyboard, including reduced motion.

## Not checked or not designed
A real phone or its on-screen keyboard, other browsers, a screen reader, hundreds of changes, two real people, page loading, and expired or full pages.
