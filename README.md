# The Intelligent Queue

A working reception app that chooses **who goes next and which available station can actually serve them**, with a readable reason for every assignment. Built with Next.js and TypeScript, with local SQLite and hosted PostgreSQL persistence. All sample tokens are fictional.

**Live demo:** [the-intelligent-queue.onrender.com](https://the-intelligent-queue.onrender.com/) · Free Render web service and PostgreSQL · [Deployment checks](docs/deployment.md)

## Interface

![The running Render deployment showing the reception queue and station availability](docs/images/live-reception-desktop.png)

<details>
<summary>Mobile layout and patient check-in</summary>

<img src="docs/images/reception-mobile.png" alt="Reception dashboard on a 390px mobile screen" width="280" />

![Patient check-in dialog in the running application](docs/images/check-in.png)

</details>

<details>
<summary>In service, completed visits and activity log</summary>

![In-service dashboard on the live Render deployment](docs/images/live-in-service.png)

![Completed visits on the live Render deployment](docs/images/live-completed.png)

![Activity log on the live Render deployment](docs/images/live-activity.png)

</details>

These are screenshots of the running application. The interface uses locally bundled Poppins, navy navigation, a white workspace and teal actions. Reception staff can scan patient priority, eligible waiting time and station availability without leaving the queue. Short transitions respect reduced-motion preferences. Reproduce the local screenshots with `npm run build && npm run screenshots`; the capture script starts its own production server on port 3101 with fresh fictional seed data.

## Run locally

Prerequisites: **Node.js 24.13.x**, npm and Git. Run from the repository root.

```sh
npm ci
npm run seed
npm run dev
```

Open http://localhost:3000. The seed is idempotent: it never resets existing visits. The default database is `data/queue.db`; `DATABASE_PATH` can override it. If `DATABASE_URL` is present, the application uses PostgreSQL instead. `npm start` runs the production build after `npm run build`. Stop and restart the server to verify that your changes remain saved.

For a fresh fictional dataset, stop the server and point `DATABASE_PATH` at a new file. Do not delete a database containing information you need. A fresh database seeds automatically on its first request. Time is relative to the first seed, then progresses normally; an old demo can therefore have aged appointments.

## Verify

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chrome
npm run test:e2e
npm run bench
```

The browser suite starts its own production server on port 3100 with a temporary database. Benchmarks use port 3200 and another temporary database. Both ports must be available. Tests use installed Google Chrome. Unit and database tests use a fixed clock. The optional [CI template](docs/ci-template.yml) installs Chrome and runs lint, types, backend tests, production build and browser tests. Copy it to `.github/workflows/ci.yml` with credentials that have workflow permission; GitHub requires workflow write permission to install Actions configurations.

`npm test` covers eligibility boundaries, lane ordering, compatible services, stable ties, unavailable stations, input validation, atomic assignment, **concurrent independent processes**, and database reopen/persistence. Browser tests exercise the complete reception flow, concurrent HTTP calls, keyboard focus, WCAG checks and 320/768/1024/1440px layouts. Actual benchmark output is in [docs/benchmark.json](docs/benchmark.json). The 200ms p95 is a target, not a hosted-service promise.

The PostgreSQL suite uses the PGlite PostgreSQL engine to compare both backends and verify transaction rollback. To check a live PostgreSQL deployment, run `npm run verify:deployment -- https://your-service.onrender.com`. This creates and completes one fictional urgent consultation visit, checks simultaneous requests return 200/409, and restores the consultation station's paused setting. After redeploying the web service, run the same command with `--after-redeploy` to verify that the completed visit and original database seed survived. The local comparison artifact is ignored by Git.

## Demo data

| Token  | Scenario                                            |
| ------ | --------------------------------------------------- |
| IQ-104 | Staff-marked urgent ECG; compatible with Station 01 |
| IQ-101 | Blood collection walk-in waiting 72 minutes         |
| IQ-102 | Punctual blood collection appointment               |
| IQ-103 | Early ECG booking, initially not eligible           |
| IQ-105 | Consultation waiting for paused Station 03          |
| IQ-106 | Late booking in the normal lane                     |
| IQ-107 | Routine blood collection walk-in                    |
| IQ-108 | Already in service at Station 02                    |

At Station 01, the initial calls are IQ-104 (urgent), then IQ-101 (long-wait protection). Complete each visit to free the station. Pause/reopen Station 03 to see why consultation patients cannot be assigned. The form adds a fictional token with walk-in/appointment, service and a staff-entered urgent flag.

## Decision rules

Only checked-in, waiting visits qualify. A station must be idle, unpaused and service-compatible. Appointment eligibility opens 15 minutes before booking; more than 15 minutes late joins the normal lane. Walk-ins are ready at check-in. A staff-entered urgency flag makes a checked-in visit immediately eligible.

Order: urgent → 60+ eligible minutes waiting → punctual appointment → normal. Ties: eligible timestamp, then stable numeric visit ID. Early check-in does not accumulate eligible wait before its gate. The selector uses one pass, O(N) time and O(1) additional selection memory; fetching candidate rows still uses O(N) memory.

## Render deployment

The supplied [render.yaml](render.yaml) defines **one free Node web service and one free PostgreSQL database**, both in Singapore. No paid disk or compute plan is configured. The web service uses the database's internal connection string, injected by Render; credentials are never stored in this repository. The database rejects external network connections.

After connecting the repository in Render, create a Blueprint from `render.yaml`. Build: `npm ci && npm run build`. Start: `npm run seed && npm start`. The Blueprint sets `NODE_VERSION=24.13.0` and `DATABASE_URL`. Health check: `/api/health`. Migration and idempotent seeding happen at runtime before the server starts. Data survives web service restarts and redeploys because it lives in PostgreSQL.

**Free-tier limits:** Render's free web service sleeps after 15 idle minutes, so its next request may take about a minute to wake it. Free PostgreSQL is limited to 1GB, expires after 30 days and has no backups. Only one free PostgreSQL instance is permitted per workspace. This deployment is a time-limited demonstration, not permanent free storage. See [Render free-plan documentation](https://render.com/docs/free).

On Render, the server calls its own public `/api/ping` endpoint every five minutes, starting 30 seconds after boot. This lightweight endpoint does not access the database or change the queue. Its JSON includes the process's self-ping counters and last success time. This is best effort: a stopped process cannot wake itself. See [self-ping and external monitoring](docs/uptime.md) for configuration and limits.

## Read these three files first

1. [lib/queue.ts](lib/queue.ts): eligibility and explainable next-patient selection.
2. [lib/postgres-store.ts](lib/postgres-store.ts) or [lib/store.ts](lib/store.ts): hosted or local transactions, concurrency checks and persistence. [lib/runtime-store.ts](lib/runtime-store.ts) selects the backend.
3. [docs/design.md](docs/design.md): assumptions, diagrams, trade-offs and limitations.

[docs/demo.md](docs/demo.md) contains a suggested 3–5 minute walkthrough. This is a fictional, unauthenticated take-home demonstration, not a production clinical system. It has no medical triage, patient names, exact ETAs, multi-test dependencies, no-show handling, user authentication or multi-site support. Anyone with access to a hosted demo can change its fictional queue.
