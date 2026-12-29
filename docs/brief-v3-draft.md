# Sevenquill 3: draft brief

**Status:** Cody approved this direction on December 28, 2026. Steps 2 to 4 are built: see `docs/blueprint-rules.md`. The live app still follows `docs/brief-v2.md`.

## The idea

**Describe any app, website, tool or game. A team of AI designers each designs the whole thing, and you build yours from the best of each. It works the entire time.**

Tools like Lovable give you one builder and one answer. Sevenquill gives you a team that disagrees, and lets you keep the best part of everyone's work.

## How it works

1. **Describe** what you want.
2. **A planner writes the blueprint:** the parts, what each one shows, and what each one does.
3. **The planner also writes the behavior:** one small program with the starting data, what each part is given, and what every action changes.
4. **Every designer styles the same blueprint.** They write HTML and CSS with blanks to fill in, never code that runs.
5. **Compare on the poster wall.** Each poster is the working app. Using it in one design moves it in all of them.
6. **Take parts** from any designer. Choose whose colors, type and arrangement hold it together.
7. **Finish it.** Name the app and it gets its own page, where you can use it, start another version, or hand its design to an AI agent.
8. **Build it for real.** Hand the design to Claude or any other AI agent, as one brief or a folder of files.
9. **Ask the designers for changes.** Not built yet.

## What the test showed

Three requests, three designers each, using real AI: a marathon habit tracker, a server log tool and a turn-based lighthouse game.

- **Really different:** each design had its own way of drawing the same information, not only its own colors.
- **Mixing worked:** in the mixes tested, every action that should have changed the app did. No blank was left unfilled.
- **One look holds a mix together,** because designers style with shared color and type names.
- **Time:** about 90 to 110 seconds for three designs with Sonnet.
- **Cost by Claude Code's own figures:** 39 to 51 cents for a build with Sonnet, or 12 cents with Haiku designers. Haiku's designs were plainer and more was cut off.
- **Sealed frame:** in Chromium, Firefox and WebKit, planted code couldn't read the page around it, use storage or contact another server.

### Second test: websites, phones and cut-off parts

Cody saw parts being cut off. The cause was squeezing every app into one fixed screen height. Now each part grows to fit its content and the whole page scrolls.

- **Websites work:** a pottery studio's site, with seven full-width parts and a working menu, came out as three very different designs that mix.
- **Phone width works:** parts stack in one column.
- **An automatic check** opens every part in a hidden browser, at several widths, after each action, and in every teammate's colors and fonts. It looks for text that is cut off, overlapping, split mid-word or hard to read. A part that fails goes back to its designer once.
- **Mixes need their own check:** designs that looked fine alone had pale, unreadable text in a teammate's colors.
- **The check adds time and cost.** A full build with it took 173 seconds and 69 cents by Claude Code's own figures, 47 seconds of it after the designs were drawn.

**Not tested:** a real phone, six designers, asking for a change, live sharing, or a planner program that never stops.

**Weak spots:** the check can't see a drawing that covers text, or judge text on top of a picture or gradient. A short part beside a tall one leaves empty space.

### Third test: the real app

Seven builds with Sonnet, on December 28, 2026: a garden planner, log viewer, bike shop site, lighthouse game, recipe tool, jazz club site, and a budget tool with six designers.

- **All 24 designs finished** and passed the check, some after one repair.
- **Time:** 123 to 243 seconds. Six designers took 154.
- **Cost by Claude Code's own figures:** 51 cents to $1.21, and $5.51 in all. Six designers cost $1.20.
- **A cause of slow builds, fixed:** planners forgot to declare the ID on list items, so designers' parts were refused and redone. The helper now adds it. The four builds since took 123 to 157 seconds.
- **Personal details:** none found in anything stored on the seven pages.
- **Watching live** was Cody's idea: the plan is sketched as it's written, and each design assembles on screen from its designer's real, unfinished work. Nobody has to read code.

**Still weak:** some layouts leave a large empty area beside a tall part. The check doesn't look for that.

## Rules

Version 2's rules for picks stay: one stored order, nothing altered or deleted, picks remember their exact version, and the server decides who made what. These are new:

1. **The blueprint is the contract.** Any designer's version of a part shows the same information and offers the same actions.
2. **Designers never write code that runs.** The server refuses scripts, outside files, unknown actions and unknown blanks.
3. **The planner's program runs only in a sealed frame,** with no network, storage or access to Sevenquill.
4. **A blueprint never changes once designers start.** A new feature makes a new blueprint version, and only the parts it affects are designed again.
5. **Parts use shared names** for colors, type and corners, so any part fits any look.
6. **Picks are shared. Using the app is personal.** Trying it out never changes anyone else's data.
7. **Nothing is cut off.** Parts grow with their content and never get their own scrollbar. Every part is measured before it counts as finished, and one that couldn't be checked says so.

This replaces version 2's rule that agents only choose from our blocks.

### Mix, finish, build

Cody pointed out that visitors had nowhere to go after mixing, and wanted the result to be a starting point for a real build.

- **Mixing starts with your app, not the wall.** It's large and works. **Swap** on any part lines up everyone's version of it along the bottom, already in your app's colors and type. Point at one to try it on, click to keep it. The wall is behind **All designs**.
- **Finishing sends choices, not content.** The browser names which versions it wants, and the server builds the app from what it stored. Nobody can publish something the designers didn't make.
- **A finished app never says where it was mixed,** because that page's link is also its key.
- **The design brief is for any agent.** It holds the colors, type, arrangement, every part's HTML and CSS, what each part shows and does, and the program. It also says what's missing, such as accounts and saved data. One shared function writes it, so the copy button, the download and the web address all agree.
- **The download includes a preview** that works without the internet, still inside its sealed frame.

**An agent built from it.** On December 28, 2026, a separate Claude Code session with Sonnet got only the downloaded folder for a budget app mixed from three designers. In 171 seconds, and 56 cents by its own figures, it wrote a React app that installed and built the first time. With the same expenses entered, it closely matched the design at computer and phone widths. It started empty, used the real date and saved what was entered.

**Not tested:** other agents, or the link and long-message routes.

## What happens to today's code

| Part | Plan |
|---|---|
| Stored order, picks, joining, live sharing | Keep, with parts in place of blocks |
| Poster wall and unfolding | Keep the wall. A poster opens the working app |
| Designer teams and the local helper | Keep, with new instructions |
| Email protection | Keep, and check every part |
| The 12 blocks, looks and drawn art | Keep until websites work the new way, then remove |
| Lining up by block | Becomes lining up by part |

## Build order

Each step ends with something Cody can try.

1. **Websites and phones.** Done, as a throwaway test. A real phone is still to try.
2. **Blueprint and sealed frame.** The shared rules, server checks, and a frame with its own strict security settings that can stop a runaway program.
3. **Teams build from a blueprint,** live, through the local helper.
4. **Compare and mix** on the poster wall.
5. **Ask for a change** to one part, or to what the app does.
6. **First visit and publishing,** using builds made earlier. The first screen is built: one app changes hands between its designers, and below it you choose an idea and watch it get sketched and designed. You can't type your own idea there, because that would need a live AI: `npm run designers` is the place for that. Finishing gives an app its own page, and a design brief to take to an AI agent.
7. **Release check:** accessibility, phones, speed and people who haven't seen it.

## Biggest risks

1. **Slow and costly.** Twelve designers would cost over a dollar a build. Three designers are the default, with six as an option.
2. **Uneven quality.** Some parts will be confusing or plain. The automatic check catches broken layouts, not weak ideas.
3. **Running code AI wrote.** The frame has to hold, so its escape tests run on every change.
4. **Too broad.** Small, single-screen apps come first. No accounts, databases or outside services inside the apps people make.

## Decisions

Cody approved the first three on December 28, 2026. The last is still a suggestion.

| Question | Answer |
|---|---|
| Which kinds come first? | Productivity and dev tools, then websites, then turn-based games. |
| Sonnet or Haiku? | Sonnet for designs. Quality is what people will judge. |
| How many designers? | Three to start, six as an option. |
| Can people download the code? | Yes. Cody asked for it as a starting point for building with an AI agent. |
