<p align="center"><img src="docs/media/logo.svg" width="180" alt="Sevenquill logo"></p>

<h1 align="center">Sevenquill</h1>

<p align="center"><strong>Ask for an app, watch AI designers each build it, and keep the parts you like.</strong></p>

<p align="center">
  <a href="https://github.com/CodyJPerry/sevenquill/actions/workflows/check.yml"><img src="https://github.com/CodyJPerry/sevenquill/actions/workflows/check.yml/badge.svg" alt="Check"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/Node-22.12%2B-5FA04E?logo=nodedotjs&logoColor=white" alt="Node 22.12 or later">
  <img src="https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white" alt="React 19">
</p>

Describe an app, website, tool or small game. One plan is written first, then 3 or 6 AI designers each design the same working app in their own way. Take parts from any of them, choose the colors, type and arrangement, and finish it as an app with its own page.

**Everything runs on your own computer.** The app and the pages you make are stored on your machine. When you run the designers, or let Claude join a page, that work goes to Claude through your own Claude Code. Links open in any browser on that computer, not on anyone else's. There's nothing to host and no Cloudflare account to set up: the server is a Cloudflare Worker with Durable Objects, running in Cloudflare's local runtime.

## See it in action


https://github.com/user-attachments/assets/a6898766-6b34-4297-a26e-a133d62232b3


| Six designs of one app | Taking parts | Your mix |
| --- | --- | --- |
| ![Six designers' versions of a budget app](docs/media/six-designs.jpg) | ![One design open, with a Take button on each part](docs/media/take-parts.jpg) | ![A mix of three designers' parts running as one app](docs/media/your-app.jpg) |

| Name it | Its own page | Build it for real |
| --- | --- | --- |
| ![Naming the app, with credit to each designer](docs/media/name-it.jpg) | ![The finished app on its own page, with buttons to copy its link, start another version or build it for real](docs/media/own-page.jpg) | ![Three ways to hand the design to an AI agent](docs/media/build-it.jpg) |

Shown with a recorded build of a budget app and made-up data. To see it yourself, start the app and press **Mix this app**, or watch it being designed with `npm run replay headroom`. Neither runs any AI.

## Contents

- [Features](#features)
- [How it works](#how-it-works)
- [Getting started](#getting-started)
- [Documentation](#documentation)
- [Project layout](#project-layout)
- [Scripts](#scripts)
- [License](#license)

## Features

**Design and mix**

- Watch the app being planned and drawn, then use every version
- Click a designer's poster to unfold their page, then take the parts you like
- Line up one part, such as every header or price list, to compare designers
- Open the same page in several browser windows, and they all stay in step
- In a phone-sized window, swipe between pages and tap to take a part

**Finish**

- Give your mix a name and a page of its own
- Start your own version from the same designers
- Hand the design to an AI agent as a folder of files, one long message, or a prompt with a link for agents on the same computer

**Live page editor**

- Each person's or AI agent's changes stay on their own sheet
- Pull the page apart to see whose work is whose, take anyone's off, replay how it was made, and publish only what you can see

## How it works

```mermaid
flowchart LR
    A[Your request] --> B[One shared plan]
    B --> C[3 or 6 AI designers]
    C --> D[Poster wall]
    D --> E[Your mix]
    E --> F[Its own page]
    E --> G[Design brief for an AI agent]
```

1. **Plan.** One blueprint says what the app has to show and do.
2. **Design.** Each designer draws the same parts in their own style.
3. **Mix.** You pick a version of each part, plus colors, type and arrangement.
4. **Finish and hand off.** The mix gets its own page and a brief another agent can build from.

The app drawn from a design runs in a sandboxed frame, so it has no way to send a prompt. The screens that run designers answer only your computer. Designers are told not to invent facts, prices or reviews, and to label made-up prices as examples. They can still get things wrong, so read a page before using it.

## Getting started

### Requirements

- Node 22.12 or later
- Optional: Claude Code, signed in, for the designers and for letting Claude join a page

### Quick start

```bash
npm install
npm run dev   # open the address it prints
```

Your pages are saved in this folder, under `.wrangler/`, and are still there when you start the app again. A page is deleted after 30 days without a change.

**Watch a recorded build, no AI needed.** With the app running, in a second terminal:

```bash
npm run replay headroom
```

**Run your own team of designers.** This uses your Claude plan:

```bash
npm run designers
```

Open the address it prints, describe what you want and choose 3 or 6 designers.

**Try the live page editor.** With the app running, `npm run sample` makes a page with every kind of change and prints its link. Open it, type a name and choose **Join**, then **Invite** to copy a link for a second browser on the same computer.

**Let Claude Code join a page.** Copy the page's editing link and run:

```bash
npm run connect -- <editing link>
```

Then start a new `claude` session in this folder and ask it to read the page. Its edits appear live on a sheet labeled "AI". There is no AI key here: Claude Code brings its own. To disconnect, run `claude mcp remove --scope local sevenquill`. Any program with an editing link could join as a person instead, so the label relies on the connector being honest.

## Documentation

| Doc | What it covers |
| --- | --- |
| [docs/blueprint-rules.md](docs/blueprint-rules.md) | Rules for the app blueprint |
| [docs/mix-rules.md](docs/mix-rules.md) | How mixing works |
| [docs/layer-rules.md](docs/layer-rules.md) | How layers behave on a page |
| [docs/keep-or-rewrite.md](docs/keep-or-rewrite.md) | What came from the prototype and why |

## Project layout

| Path | What lives there |
| --- | --- |
| `src/shared/` | Page and blueprint formats, limits and rules |
| `src/server/` | The Worker and its Durable Objects |
| `src/client/` | The browser app |
| `src/frame/` | The sandboxed frame each designed app runs in |
| `designers/` | Runs a team of designers through Claude Code on your computer |
| `connector/` | Lets Claude Code join a page |
| `samples/` | Recorded builds for `npm run replay` |
| `tests/` | Unit, sync and browser tests |

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the app locally |
| `npm run replay` | Replays a recorded build without AI |
| `npm run designers` | Starts a team of AI designers |
| `npm run typecheck` | Checks types |
| `npm test` | Unit tests |
| `npm run test:sync` | Sync tests |
| `npm run test:browser` | Browser tests (first run `npx playwright install --only-shell chromium firefox webkit`) |
| `npm run build` | Production build |
| `npm run check` | All of the above checks and the build |

## License

[MIT](LICENSE)
