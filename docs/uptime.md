# Five-minute self-ping

The production server on Render calls its own public URL without requiring an external account:

| Setting                           | Value                                                 |
| --------------------------------- | ----------------------------------------------------- |
| Endpoint                          | `https://the-intelligent-queue.onrender.com/api/ping` |
| Method                            | `GET`                                                 |
| First call                        | 30 seconds after server startup                       |
| Subsequent calls                  | 5 minutes after the preceding call finishes           |
| Request timeout                   | 15 seconds                                            |
| Database access / queue mutations | None                                                  |

The Next.js instrumentation hook starts one loop per server process. It uses Render's automatically provided `RENDER_EXTERNAL_URL`, so requests go through the public service URL. The endpoint sends `Cache-Control: no-store` and returns `status`, `timestamp`, and a `selfPing` object containing the interval, attempt/success counts and last attempt/success times. These counters are process-local and reset on restart. A manual GET only reads the status; it does not start another loop or recursively issue requests.

The loop starts only in production with `RENDER=true` and a public Render URL. `SELF_PING_ENABLED=false` disables it. Local development does not start it. Failed requests time out and retry at the next interval without blocking queue operations. Requests run sequentially, and the timer does not prevent process shutdown.

This is a best-effort keep-alive, not an always-on guarantee. A process that Render has stopped cannot wake itself. Maintenance, restarts, suspension and free-plan limits can still interrupt it. For an independent monitor, point a free five-minute HTTP monitor at `/api/health`, which also checks database connectivity. No external monitor is activated by this repository.

Render's free web services spin down after 15 minutes without inbound traffic. Running continuously consumes approximately 720–744 instance hours per month from the workspace's shared 750-hour allowance. Exhausting that allowance suspends its free web services until the next month. Database expiration and other free-plan limits still apply.

Sources: [Render environment variables](https://render.com/docs/environment-variables), [Render free services](https://render.com/docs/free), [Render cold starts and keep-alive requests](https://render.com/articles/do-render-apps-sleep-or-have-cold-starts).
