# Release notes

## Who did what

- **Cody** chose the idea, scope and design, settled the open questions listed in `docs/BRIEF.md`, tested the live site, and approved each push and deployment.
- **Claude Code** wrote the code, tests and documents in this repository, and recommended most technical choices.
- **The product designer** made the design handoff and its prototype in `docs/design/`.

## What is checked automatically

- Rules: hundreds of random pages per run, each checked against every rule.
- Sync: hundreds of random edits with dropped connections and a server crash, ending in the same page for everyone.
- Browser: writing, same-line edits, the pulled-apart page with up to 12 people, history, publishing, the first visit and the Claude Code connector.
- Accessibility: automated checks on every main screen, and the main actions by keyboard.

## Not checked

- Safari, Firefox and screen readers
- The pulled-apart page, history and publishing on a real phone
- Whether new visitors understand layers without help

## Known limits

- Edits are whole lines. Two people can't combine work inside one sentence.
- Anyone with an editing link can edit and publish. There are no accounts.
- A person who clears their browser data comes back as someone new, and a page takes 12 authors.
- An AI agent is labeled because its connector says so. A dishonest program could join as a person.
- Pages are deleted after 30 days without a change, along with their public page.

## Cost

Everything uses Cloudflare's free plan. At a daily limit, live features stop until midnight UTC instead of costing money. The site itself still loads and says a page can't be started.

| Free each day | Allows about | Assumes |
| --- | --- | --- |
| 13,000 GB-seconds of room time | 340 five-minute visits | The room is awake for the whole visit |
| 100,000 rows written | 1,300 visits | 45 rows to create a page, then 10 changes at 3 rows each |
| 100,000 room requests | 1,800 visits | 1,000 messages a visit, counted 20 to 1, plus setup |

Room time runs out first, at roughly 28 hours of active pages a day. People on the same page share it. These are estimates from [Cloudflare's published limits](https://developers.cloudflare.com/durable-objects/platform/pricing/) on December 27, 2026, not measurements.

**The main risk** is someone creating pages on purpose. Each address is limited to 60 new pages a minute, which slows that down but doesn't rule it out.
