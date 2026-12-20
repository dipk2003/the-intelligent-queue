# Live deployment

- App: https://the-intelligent-queue.onrender.com/
- Health: https://the-intelligent-queue.onrender.com/api/health
- Hosting: Render, Singapore.
- Resources: one **Free** Node web service and one **Free** PostgreSQL 18 database. No paid compute or persistent disk.
- First deployed commit: `9547f77` on 20 December 2026.

## Verified on the hosted app

The live HTTP smoke test passed on 20 December 2026 at 15:40 UTC:

- Homepage responds successfully and renders the reception screen.
- Health reports PostgreSQL storage.
- A new fictional urgent consultation token checks in successfully.
- Two simultaneous Call Next requests return one success and one HTTP 409, with a single assignment.
- Pausing and completing the visit preserves the station's original paused setting.
- An isolated Chrome session renders the site, opens and closes check-in, places keyboard focus correctly and reports no uncaught JavaScript errors.

The test completes only its own new consultation visit. The seeded ECG urgency, long-wait and early-arrival examples remain available. The homepage screenshot in the README was captured from this public deployment.

## Recheck after redeploy

```sh
npm run verify:deployment -- https://the-intelligent-queue.onrender.com
# Redeploy the web service, then:
npm run verify:deployment -- https://the-intelligent-queue.onrender.com --after-redeploy
```

The first command records the seed timestamp, test visit and station setting in an ignored local artifact. The second checks those same values survived the web-service restart. It does not create another visit.

## Free-plan limits

The web service sleeps after 15 idle minutes; the next visit may take about a minute to wake it. The free PostgreSQL database expires 30 days after creation and has no backups. The workspace's free instance-hour and bandwidth limits also apply. This is a time-limited fictional demonstration. See [Render's free-plan documentation](https://render.com/docs/free).
