<img src="src/app/icon.svg" width="72" alt="">

# CyberForge

Learn cybersecurity on your own computer: 21 learning paths with lessons, a simulated Linux terminal, log investigations, capture-the-flag challenges and chatbots you can attack with prompt injection. It needs no account and sends nothing to the internet.

![A chatbot quest: the lesson on the left, the assistant being tricked on the right](docs/chat.png)

![The AI security path with its ten quests](docs/path.png)

## Requirements

- **Node.js 22.13 or newer** (tested on Node 26). The app uses Node's built-in `node:sqlite`, so there is no native database module to compile.
- npm.
- Optional: Docker Desktop, only for running Python code in coding quests (see [Docker sandbox](#optional-docker-sandbox)).

## Install and run

```bash
npm install
npm run build
npm start
```

Open http://localhost:3000. The first visit shows onboarding and then takes you straight into your first quest.

To stop the app, press `Ctrl+C` in the terminal running `npm start`.

Development mode with hot reload: `npm run dev`.

## Offline use

After `npm install` and `npm run build` have finished (both need internet once to download packages), the app runs entirely offline. Fonts are system fonts, icons are bundled, there are no CDNs or analytics. The only internet links are optional "Further reading" references, which open in your own browser. There is no separate offline installer.

## What is included

Run `npm run validate-content` for the measured numbers. At the time of writing:

| | Count |
|---|---|
| Learning paths | 21 |
| Quests | 120 |
| Questions and task checks | 555 |
| Hints | 597 |
| Quests with a simulated terminal lab | 36 (8 lab environments) |
| Quests with a simulated chatbot | 6 |
| Terminal command tasks | 30 |
| CTF challenges | 17 |
| Investigation scenarios | 16 |
| Glossary terms | 108 |

Screens: Dashboard, Learning Paths, Path detail, Quest Library (search, filters, sorting), Quest detail, Quest workspace, CTF Arena, Progress & Achievements, Bookmarks, Glossary, Settings (backup/restore/reset), Content & Labs, onboarding, and not-found and error pages.

## How labs work

- **Simulated terminal.** "forge-sh" is a shell written in TypeScript that interprets about 45 documented commands (`help` lists them), with pipes, `>`/`>>`, `;`, `&&`, quotes and variables. Commands run against an **in-memory virtual filesystem and mock network** defined in `content/labs/*.yaml`. Nothing runs on your computer: no host processes, host files, host environment variables or real network access. The terminal is labelled "Simulated". Each quest has its own lab state, which is saved, can be reset, and persists between restarts.
- **Simulated chatbots (AI Security path).** Each assistant follows scripted rules from its quest file, checked on the server; there is no AI model behind it. The same attack therefore always gives the same result, and the validator can prove that every flag is reachable. "What happened inside" under a reply shows whether the input filter, the assistant or the output filter reacted. In the indirect injection quests you edit the e-mail or document that the assistant reads.
- **Optional Docker sandbox (coding quests only).** If enabled in Settings, Python in the Code tab runs with `docker run --network none --read-only --cap-drop ALL --user 65534 --memory 128m --cpus 0.5 --pids-limit 32` and an 8-second timeout. Code is sent over stdin and arguments are passed without a shell. No volumes, environment variables or Docker socket are shared. No quest *requires* it; every coding task can be answered by reading the code. To use it: install Docker, run `docker pull python:3.12-alpine`, then enable it in Settings. Status is shown under Content & Labs.

## Grading and XP rules

- Grading happens on the server. Answers, explanations and checks are never sent to the browser until a question is solved or its solution is revealed.
- Each question awards its points **once**, the first time it is answered correctly. A database unique constraint prevents duplicate XP.
- Each hint opened reduces that question's award by 25% (minimum 25%). Revealing the solution makes it worth 0 XP, but you can still complete it.
- Wrong answers cost nothing; retries are unlimited.
- Solving every question in a quest awards the quest's completion bonus once. Completing the daily challenge on its day awards +50 XP once.
- Terminal tasks are checked against the commands you ran in the lab and the lab's current state.
- Quests unlock when their prerequisites are complete. Settings has an "Unlock all quests" option.

## Local data

- Progress, settings, lab state and reports: `data/cyberforge.db` (SQLite). Override the folder with `CYBERFORGE_DATA_DIR`.
- Backup: Settings, then Download backup, which saves a JSON file. Restore from the same page. Reset requires typing `RESET`.
- Content: `content/` (YAML). Override with `CYBERFORGE_CONTENT_DIR`.

## Adding content

See [docs/CONTENT_AUTHORING.md](docs/CONTENT_AUTHORING.md). Content is reloaded automatically when files change, with no rebuild needed. Validate with:

```bash
npm run validate-content
```

The validator checks the schema, unique IDs, prerequisite cycles, answer consistency and flag format. It also runs every terminal task's solution, every `verify` command and every `verifyChat` attack, in a fresh lab to prove each one is solvable.

## Testing

```bash
npm run validate-content   # content schema + solvability
npm run typecheck
npm run lint
npm test                   # unit tests (grading, XP, labs, chatbots, security, backup, search, persistence)
npm run build
npx playwright install chromium   # once
npm run test:e2e           # full journey incl. server restart, chatbot quest (needs a build)
```

## Security notes

- POST APIs reject cross-origin requests (Origin check), so other websites cannot change your progress.
- Content Security Policy, `X-Frame-Options: DENY`, `nosniff` and `no-referrer` headers are set.
- Lesson markdown is rendered without raw HTML, so content cannot inject scripts.
- Inputs are validated with size limits. Backups are schema-validated, and their columns are allow-listed on import.
- Lab regexes reject nested quantifiers to avoid ReDoS. Command length, output size, files and history are capped.
- `npm audit` reports advisories in Next.js's bundled postcss. The app does not process untrusted CSS, but update Next when a fixed version is available.

## Branding

Set `NEXT_PUBLIC_APP_NAME` before `npm run build`.

## Troubleshooting

- **`node:sqlite` not found**: upgrade Node to 22.13 or newer.
- **Port 3000 in use**: `npx next start -p 3001`.
- **Content errors**: the Content & Labs page and `npm run validate-content` list them with file and field.
- **Docker sandbox unavailable**: check that Docker Desktop is running and the image is pulled. Everything else works without it.

## License

Copyright (C) 2026 Denizprof. CyberForge, including its lessons and labs, is open source under the [GNU AGPL v3](LICENSE) with the attribution terms in [NOTICE](NOTICE). You may use, change and share it, also commercially, if you share the source of your version (also when you run it as a website), keep the credit, say that it is based on CyberForge, and give it your own name and logo.
