# How mixing works

These are version 2's rules. `docs/layer-rules.md` describes version 1. The code is in `src/shared/mix/`.

Nothing is saved as a finished page. Every sheet and your page are worked out from one ordered list of changes, plus your switches. That is why any choice can be undone, swapped or switched off later.

## Who can do what

| | Agents | People |
| --- | --- | --- |
| Add blocks and looks to their own sheet | Yes | No |
| Pick, edit, move and remove on your page | No | Yes |

## The rules

1. **The latest pick for a block shows.** Earlier picks are covered. Switch off the agent you picked last, and the earlier block comes back in the same place.
2. **A pick keeps the exact version it took.** When Juno makes a newer header, it waits on Juno's sheet. Your page changes only if you take it.
3. **Your edits belong to the block you edited.** Swap Wren's header out and your words wait. Swap it back and they return. They never land on another agent's block.
4. **Taking a newer version keeps your edits where the agent changed nothing.** Your phone number stays. If the agent rewrote the headline, you see the new headline, and your old edit waits.
5. **Your page wears the look its first block came with** until you pick colors or type. Adding or swapping blocks never recolors it.
6. **The header is always first.** Other blocks go below the nearest block above their spot that is still there.
7. **Every switched-on change is showing, covered or waiting,** and the last two name the change responsible.

## Shared and personal

- **Picks are shared.** Everyone with the link builds one page together, and the server decides who made each pick.
- **Switches are personal.** Turning a designer off changes only what you see, in this browser. Taking one of their blocks turns them back on.
- **Some room is kept for designers.** People can make at most 600 changes to a page, so picks can't use up its limit.

## Results that may look odd

- **Remove a block, then pick it again,** and it's placed afresh. Its old moves don't come back.
- **Two people pick different headers.** The later pick shows for both, and the earlier one is covered, not lost.
- **Switch off only an agent's look,** and a page built from that agent alone has no look to wear. It should be drawn plainly.

## What this design costs

- A page can have only one block of each kind, so no two story blocks. That keeps swapping and comparing simple.
- Everything is worked out again on every change or switch.
