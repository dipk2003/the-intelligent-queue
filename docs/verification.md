# Verification record

Verified locally on 21 December 2026 with Node 24.13.0, Windows 11 and Google Chrome.

| Check                                      | Result                                    |
| ------------------------------------------ | ----------------------------------------- |
| TypeScript strict check                    | Pass                                      |
| ESLint                                     | Pass                                      |
| Production Next.js build                   | Pass                                      |
| Unit/database/self-ping tests              | 33 pass                                   |
| Browser/API/accessibility/responsive tests | 10 pass                                   |
| Runtime dependency audit                   | 0 known vulnerabilities at execution time |

The concurrency suite uses both independent processes with separate SQLite connections and simultaneous HTTP requests. Persistence verification closes and reopens the database. The browser flow also verifies refresh persistence and pause preservation after completion. Automated accessibility analysis reported zero WCAG A/AA violations for the reception screen and open check-in dialog; this does not substitute for every possible assistive-technology workflow.

The reception redesign was rechecked with all 31 backend tests and all 10 browser tests. Browser checks cover the full check-in and station lifecycle, the check-in dialog's keyboard focus, WCAG contrast and layouts at 320, 768, 1024 and 1440 pixels. A regression test verifies that served visits keep their priority and waiting time from the call even as the current time advances. The summary-card layout and secondary text contrast were corrected before the final passing run. The current interface bundles Poppins locally.

For the Poppins font update, the production build, ESLint and all 10 browser tests passed again. The desktop, mobile and check-in screenshots were recaptured from the production build with the font loaded.

The self-ping update passed all 33 backend tests and all 10 browser tests. New HTTP integration tests cover recovery after HTTP 503, a non-JSON startup page and a request timeout, plus stopping the timer. A separate production-server smoke check observed the automatic startup self-call, a 300-second interval, a noncached ping response and unchanged visit/station records. The timer starts automatically in production on Render and remains disabled during ordinary local development.

The repository was also cloned from GitHub into a fresh temporary directory. The documented `npm ci`, `npm run seed`, `npm test` and `npm run build` commands passed there, independently of the working directory's installed packages or database.

The additional PostgreSQL suite executes SQL with the PGlite PostgreSQL engine. It compares the seed and complete lifecycle against SQLite, checks input/conflict behavior, verifies initialization preserves data and forces an event-write error to prove the assignment rolls back. It does not simulate independent network connections; deployed PostgreSQL HTTP concurrency is verified separately when the service is available.

## Measured benchmark

Production local SQLite HTTP `POST /api/queue`, including full response transfer and JSON parsing; **not** click-to-screen, PostgreSQL or hosted latency. Intel i5-12500H, 16 logical CPUs, 15.6GiB RAM, Node 24.13.0. Ten warm-up calls followed by 100 measured calls per dataset. Before each call, all visits are restored to waiting and queue events cleared outside the timed interval. Each measured call actually assigns a patient.

| Waiting visits | p50     | p95     | Errors (including warm-up) |
| -------------- | ------- | ------- | -------------------------- |
| 50             | 13.55ms | 16.72ms | 0                          |
| 500            | 24.18ms | 27.52ms | 0                          |

Raw machine details and timestamp: [benchmark.json](benchmark.json). Reproduce after `npm run build` with `npm run bench`; reruns overwrite that JSON with actual new measurements. These figures are one local run, not a service-level guarantee.

Node 24.13.0 prints its built-in SQLite experimental warning. The dependency toolchain can also emit npm/Playwright environment warnings. The app's tested browser flow had no uncaught JavaScript errors. Hosted smoke-test details and commands are in [deployment.md](deployment.md). No walkthrough video is included.
