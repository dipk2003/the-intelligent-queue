# Five-minute availability monitor

The application already exposes a read-only health endpoint. Configure one external HTTP monitor with these settings:

| Setting              | Value                                                   |
| -------------------- | ------------------------------------------------------- |
| URL                  | `https://the-intelligent-queue.onrender.com/api/health` |
| Method               | `GET`                                                   |
| Interval             | 5 minutes / 300 seconds                                 |
| Expected HTTP status | `200`                                                   |
| Healthy JSON         | `{"status":"ok","storage":"postgresql"}`                |
| Queue mutations      | None                                                    |

UptimeRobot's free plan supports five-minute HTTP checks. Create an HTTP(S) monitor for the URL above, or use its email-confirmed setup flow. Monitoring starts only after account/monitor activation; committing this configuration does not start a scheduler.

The monitor must run outside the Render service. A timer inside the application stops when Render suspends the instance, and browser timers stop when the page is closed or suspended.

Render's free web services spin down after 15 minutes without inbound traffic. Regular inbound checks can prevent that idle timeout, but they do not guarantee uninterrupted availability. Running continuously consumes approximately 720–744 instance hours per month from the workspace's shared 750-hour allowance. If the shared allowance is exhausted, Render suspends its free web services until the next month. Database expiration and other free-plan limits still apply.

Sources: [Render free services](https://render.com/docs/free), [Render cold starts and keep-alive requests](https://render.com/articles/do-render-apps-sleep-or-have-cold-starts), [UptimeRobot free monitoring](https://uptimerobot.com/free-uptime-monitoring/).
