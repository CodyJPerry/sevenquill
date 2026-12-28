# How layers work

The app calls each person's layer a **sheet**.

The page is never saved as a finished thing. It is rebuilt each time from three inputs: the original page, the list of changes in order, and your switches. That is why any sheet can come out at any time.

## What happens to a change

Every switched-on change is exactly one of these:

| Status | Meaning | Example |
| --- | --- | --- |
| **Showing** | You can see its effect | The latest edit to the title |
| **Covered** | A later change took its place | An earlier edit to the title, or an edit to a section someone then removed |
| **Waiting** | Its section isn't on the page | An edit to Ana's note while Ana's sheet is off |

Covered and waiting changes always name the change responsible.

## The rules

1. **The latest edit to a line shows.** Earlier ones are covered by the one you can see, so switching that one off reveals the next one down.
2. **Sections remember everything above them.** A new or moved section goes below the nearest section above its spot that is still on the page. Hide that neighbor and it falls back to the next one up.
3. **The latest move of a section wins.** Earlier moves are covered.
4. **Removing a section covers earlier changes to it.** Later changes wait. Switch the removal off and everything returns.
5. **Switches are yours alone.** They stay in your browser and never change what others see.

## Results that may look odd

- **A covered move can still matter.** If someone placed a note under a section before that section moved again, the note stays where it was put. Changes apply in order, as they happened.
- **Two people remove the same section.** The first removal shows and the second waits for it. Switch the first off and the second takes over.
- **Editing while your own sheet is off** switches your sheet back on. Otherwise your text would vanish as you finished typing.

## Publishing

Publishing saves the list of changes that were showing when the dialog opened, plus the ones they cover. Everything else stays in the draft with its reason. The list is fixed while the dialog is open, so a change that arrives meanwhile can't slip in.

## What this design costs

- The page is rebuilt from the start on every change or switch. A page is limited to 1,000 changes, partly to keep this fast.
- Edits are whole lines. Two people can't combine their work inside one sentence.

## Try to break it

With `npm run dev` running, use `npm run sample` in a second terminal. It makes a page with changes of every kind from three people, and suggests what to switch.
