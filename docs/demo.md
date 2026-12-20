# Suggested 3–5 minute demonstration

Use a fresh database so relative seed times are clear. All tokens are fictional. This is a walkthrough script, not a claim that a video recording has been made.

1. **0:00–0:35 — Problem and rule.** Explain why patient fairness and station compatibility are one decision. Open the queue rules panel. Show the urgent, long-wait, early and late rows.
2. **0:35–1:25 — Working flow.** Check in token `DEMO-01`, choose a service and submit. Call next on Station 01: IQ-104 wins because it is urgent and ECG-compatible. Complete it; call again: IQ-101 wins because it has waited over 60 eligible minutes.
3. **1:25–2:10 — Eligibility.** Show IQ-103, an early ECG appointment. It cannot be called before eligibility. Explain that early check-in does not create long-wait protection. IQ-106 arrived more than 15 minutes late and uses the normal lane.
4. **2:10–3:00 — Disruption.** Show that consultation IQ-105 waits while Station 03 is paused. Reopen the station and call it. Pause an active station, complete its visit and observe that it stays paused. Nothing moves silently.
5. **3:00–4:00 — Reliability.** Show `npm test`, including two-process race tests. Refresh the browser and restart the local server; assignments, pause state and activity remain. Explain the SQLite write transaction and one-active-visit index.
6. **4:00–4:30 — Trade-off.** Open the measured benchmark report, identify its local HTTP scope and contrast with unmeasured hosted latency. State the missing login, multi-test journeys and no-show handling. Give your own reflection and accurate AI disclosure.

Review the GitHub repository access permissions before sharing a private submission. Record your own explanation and check the recording's sharing settings; no message or submission is sent by this app.
