# Decision notes

## Problem and scope

Reception needs one trustworthy next-assignment decision. Fairness without resource compatibility leaves machines idle or calls patients to the wrong station. Resource matching without fairness can repeatedly skip an older patient. This build combines both decisions and records a reason.

This implementation follows the provided Intelligent Queue working guide. The core scope is a single reception desk with one service per visit.

## Architecture

```mermaid
flowchart LR
    R[Reception React screen] -->|GET snapshot / POST action| A[Next.js API]
    A --> T[SQLite write transaction]
    T --> Q[Pure one-pass queue selector]
    T --> D[(Local SQLite or hosted PostgreSQL)]
    A -->|Saved result and reason| R
```

```mermaid
erDiagram
    SERVICES ||--o{ VISITS : requires
    SERVICES ||--o{ STATION_CAPABILITIES : supported_by
    STATIONS ||--o{ STATION_CAPABILITIES : supports
    STATIONS o|--o{ VISITS : assigned_to
    VISITS o|--o{ QUEUE_EVENTS : explains
    STATIONS o|--o{ QUEUE_EVENTS : changes
```

The SQLite migration is `migrations/001_initial.sql`; PostgreSQL uses `migrations/002_postgres.sql`. Services and station capabilities are normalized. Visits store eligibility and actual service timestamps. Events record check-in, assignment, completion, station changes and empty call attempts. A database metadata flag prevents reseeding after restart. Snapshot reads use a transaction, avoiding mixed station/visit views across processes. `DATABASE_URL` selects PostgreSQL; without it the app retains its self-contained SQLite setup.

## Fairness assumptions

The 15-minute appointment gate, 15-minute lateness tolerance and 60-minute aging threshold are demonstration policies. They must be agreed with a real clinic. Urgency is entered by staff based on an existing clinical decision; software never infers it. An early urgent appointment is immediately ready. Punctuality is determined at check-in and does not disappear because the clinic itself causes delay.

The clock is evaluated by the server inside the assignment transaction. Wait age starts at eligibility, rather than an early check-in. The first call filters incompatible and unready candidates, then compares lane, eligibility and visit ID in a single pass. UI ordering is a preview only; the backend recomputes the decision at the actual call time. The waiting preview sorts to display the full queue; it is not the assignment algorithm.

Pure first-come-first-served ignores clinical urgency, booking windows and station compatibility. A global heap or complex optimizer adds invalidation complexity as age changes and stations have different capabilities; a filtered O(N) scan is easier to test at this scale. The candidate query has an index on status, service and eligible time. Candidate fetching and complete API snapshots are O(N) memory and response size; these are intentional MVP limits.

## Atomicity and conflicts

`BEGIN IMMEDIATE` acquires the SQLite write lock before station validation and selection. Availability is checked inside the same transaction as assignment and event insertion. A partial unique index independently enforces one in-service visit per station; an active-token index prevents duplicate live check-ins. Conditional visit updates guard against unexpected state changes.

PostgreSQL mutations lock one metadata row with `SELECT ... FOR UPDATE` for the single clinic queue. This serializes assignment across different stations, so two stations cannot take the same patient. Station validation, one-pass selection, assignment and event writing all occur in that transaction. PostgreSQL snapshots use a repeatable-read, read-only transaction. Startup migrations and seed run under an advisory transaction lock. The selection function, visit mapping and input validation are shared by both backends.

Each station has a monotonic version. The client must provide its observed version when calling, pausing or reopening. Two simultaneous clicks at the same station return one success and one HTTP 409, “Queue changed; refresh”. Independent workers on two stations cannot select the same last patient because the second writer sees the committed state. Busy or paused stations fail without moving a patient. A paused station may complete its active visit and remains paused afterward. Visits are never automatically moved between stations.

The browser disables mutations while saving and ignores earlier polling responses after a mutation starts. Polling every ten seconds keeps other desks reasonably current. A failed mutation shows a recoverable error; it never invents a successful update.

## Failure points and limitations

- SQLite has a single writer and a five-second busy timeout. One small Node instance is appropriate here; scale measurements should precede architecture changes. Blocking SQLite work can stall the event loop at larger queue sizes.
- The free Render deployment stores data in PostgreSQL, not the ephemeral web-service filesystem. The database expires after 30 days and has no backups. The web service sleeps after 15 idle minutes and shares workspace free instance-hour limits. No paid resource is configured.
- It is an unauthenticated fictional sandbox. Same-origin and JSON validation reject accidental cross-site form actions; they are not authorization. Real operations require staff authentication, roles, audit retention and rate limiting.
- There are no medical details, dependencies between multiple services, ETAs, guaranteed maximum waits, cancellation/no-show controls, daily rollover, pagination, automatic time-based reset, or multi-site isolation.
- Continuous urgent demand can still delay normal patients indefinitely. The UI exposes long waits, but does not promise to solve clinical overload.
- Event display retains the latest 80 in a snapshot; the database keeps all events. Visit lists grow until a future archive/pagination policy is implemented.
- Node's built-in `node:sqlite` avoids native npm compilation but emits an experimental warning on Node 24.13.0. Pin the runtime and test upgrades deliberately.

## A week of further engineering

Agree demo thresholds with clinic staff; add authenticated roles, archive/pagination and operational backups; test restore procedures and hosted restarts; add structured observability, rate limiting and explicit no-show handling. Model multi-test journeys as separate dependent visit steps only after the single-service flow is validated.

For 5,000 visits across branches, introduce a site ID on stations, capabilities, visits and actions. Scope every transaction, lock and index by site; test that Branch A cannot mutate Branch B even when station labels match. Measure peak per-site contention before changing compute or splitting services. None of that isolation is implemented or claimed in this MVP.

## Reflection prompts for the submitter

These prompts are deliberately unanswered: Which fairness trade-off would you defend? What was hardest for you to understand or change? Predict the next patient for one new case before running it. Explain the transaction and unique index. Which limitation would you prioritize first and why?
