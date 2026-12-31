# Implementation plan and status

## Architecture
- Next.js 15 (App Router) + TypeScript; hand-written CSS design system (`src/app/globals.css`, dark default + light theme).
- Persistence: SQLite via Node's built-in `node:sqlite` (`src/lib/db.ts`) with migrations.
- Content: YAML in `content/`, validated with Zod (`src/lib/content/*`), hot-reloaded on change.
- Grading and XP: `src/lib/grading.ts`, `src/lib/progress.ts` (server only; answers never sent to client before solve/reveal).
- Labs: simulated shell `src/lib/lab/*` (no host execution). Optional Docker Python sandbox `src/lib/sandbox.ts`.
- APIs: `/api/quest`, `/api/lab`, `/api/settings`, `/api/data`, `/api/sandbox` (same-origin enforced).

## Status (verified)
- [x] All required screens implemented and connected
- [x] Content targets met and validated (21 paths, 120 quests, 555 checks, 597 hints, 36 terminal quests, 6 chatbot quests, 17 CTF, 16 investigations)
- [x] Unit tests (45) passing; e2e journey with restart passing
- [x] Typecheck, lint, production build clean

## Known limitations / future work
- Docker sandbox is implemented but was not exercised end to end in this environment (image not pulled).
- The simulated shell supports a documented subset of commands; no real Python inside the terminal.
- `npm audit` advisory in Next.js's bundled postcss (no fix without a Next major upgrade at time of writing).
- Single-user only (no accounts by design).
