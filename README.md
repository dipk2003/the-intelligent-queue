# The Intelligent Queue

A working reception app that chooses **who goes next and which available station can actually serve them**, with a readable reason for every assignment. Built with Next.js, TypeScript and persistent SQLite. All sample tokens are fictional.

## Interface

![Reception dashboard showing the live queue, patient priorities and station availability](docs/images/reception-desktop.png)

<details>
<summary>Mobile layout and patient check-in</summary>

<img src="docs/images/reception-mobile.png" alt="Reception dashboard on a 390px mobile screen" width="280" />

![Patient check-in dialog in the running application](docs/images/check-in.png)

</details>

These are screenshots of the running application with its fictional seed data. The interface uses locally bundled Inter and Instrument Serif, a charcoal and copper palette, and a short GSAP introduction that respects reduced-motion preferences. Reproduce the screenshots with `npm run build && npm run screenshots`; the capture script starts its own production server on port 3101 with a fresh temporary database.

## Run locally

Prerequisites: **Node.js 24.13.x**, npm and Git. Run from the repository root.

```sh
npm ci
npm run seed
npm run dev
```

Open http://localhost:3000. The seed is idempotent: it never resets existing visits. The default database is `data/queue.db`; `DATABASE_PATH` can override it. `npm start` runs the production build after `npm run build`. Stop and restart the server to verify that your changes remain saved.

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

The supplied [render.yaml](render.yaml) defines **one paid Starter Node service and a 1GB persistent disk**, Singapore region. A cost-bearing deployment needs the account owner's approval. Render free service files are ephemeral, so a free service with a local SQLite file does not satisfy restart persistence. See [Render persistent disks](https://render.com/docs/disks).

After connecting the repository in Render, create a Blueprint from `render.yaml` and review the plan. Build: `npm ci && npm run build`. Start: `npm run seed && npm start`. Set `NODE_VERSION=24.13.0`, `DATABASE_PATH=/var/data/queue.db`, and mount the disk at `/var/data`. Keep exactly one instance. Health check: `/api/health`. Seeding happens at runtime because the disk is unavailable during builds. Never set an ephemeral SQLite path for a durable deployment.

Deployment status is reported separately at handover; this README does not claim a live deployment that has not been verified.

## Read these three files first

1. [lib/queue.ts](lib/queue.ts): eligibility and explainable next-patient selection.
2. [lib/store.ts](lib/store.ts): transactions, concurrency checks and persistence.
3. [docs/design.md](docs/design.md): assumptions, diagrams, trade-offs and limitations.

[docs/demo.md](docs/demo.md) contains a suggested 3–5 minute walkthrough. This is a fictional, unauthenticated take-home demonstration, not a production clinical system. It has no medical triage, patient names, exact ETAs, multi-test dependencies, no-show handling, user authentication or multi-site support. Anyone with access to a hosted demo can change its fictional queue.
