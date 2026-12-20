import {
  ArrowRight,
  Check,
  CirclePause,
  Play,
  Stethoscope,
  TestTubeDiagonal,
  Activity,
} from "lucide-react";
import type { Snapshot } from "@/lib/types";
import { minutes } from "./format";
export type Mutate = (action: Record<string, unknown>) => Promise<void>;

export function Stations({
  data,
  busy,
  mutate,
}: {
  data: Snapshot;
  busy: boolean;
  mutate: Mutate;
}) {
  return (
    <section className="station-panel" aria-labelledby="station-heading">
      <div className="section-heading">
        <div>
          <h2 id="station-heading">
            Station availability{" "}
            <span className="count">{data.stations.length}</span>
          </h2>
          <p className="station-summary">
            {data.stations.filter((s) => !s.paused && !s.activeVisit).length}{" "}
            open <span>·</span>{" "}
            {data.stations.filter((s) => !s.paused && s.activeVisit).length}{" "}
            busy <span>·</span> {data.stations.filter((s) => s.paused).length}{" "}
            paused
          </p>
        </div>
        <span className="live-dot" title="Refreshed every 10 seconds" />
      </div>
      <div className="station-list">
        {data.stations.map((s) => {
          const active = s.activeVisit;
          const status = s.paused ? "Paused" : active ? "Busy" : "Open";
          const Icon = s.capabilities.includes("consult")
            ? Stethoscope
            : s.capabilities.includes("ecg")
              ? Activity
              : TestTubeDiagonal;
          return (
            <article
              className={`station ${status.toLowerCase()}`}
              key={s.id}
              aria-label={s.name}
            >
              <div className="station-top">
                <span className="station-icon">
                  <Icon size={20} />
                </span>
                <div>
                  <h3>{s.name}</h3>
                  <p>{s.description}</p>
                </div>
                <span className={`status ${status.toLowerCase()}`}>
                  <i />
                  {status}
                </span>
              </div>
              <div className="capabilities">
                {s.capabilities.map((c) => (
                  <span key={c}>
                    {data.services.find((v) => v.id === c)?.name}
                  </span>
                ))}
              </div>
              {active ? (
                <div className="serving">
                  <div>
                    <span className="eyebrow">NOW SERVING</span>
                    <strong>{active.token}</strong>
                  </div>
                  <span>
                    {minutes(active.startedAt!, data.now)} min in service
                  </span>
                </div>
              ) : (
                <p className="station-message">
                  {s.paused
                    ? "Paused for new visits. Waiting patients keep their place."
                    : "Ready to call an eligible patient."}
                </p>
              )}
              <div className="station-actions">
                <button
                  className="pause-button"
                  disabled={busy}
                  aria-label={`${s.paused ? "Reopen" : "Pause"} ${s.name}`}
                  onClick={() =>
                    void mutate({
                      action: "set_paused",
                      stationId: s.id,
                      version: s.version,
                      paused: !s.paused,
                    })
                  }
                >
                  {s.paused ? <Play size={14} /> : <CirclePause size={14} />}{" "}
                  {s.paused ? "Reopen" : "Pause"}
                </button>
                {active ? (
                  <button
                    className="button complete"
                    disabled={busy}
                    onClick={() =>
                      void mutate({ action: "complete", visitId: active.id })
                    }
                  >
                    Complete <Check size={15} />
                  </button>
                ) : (
                  <button
                    className="button call-next"
                    disabled={busy || s.paused}
                    onClick={() =>
                      void mutate({
                        action: "call_next",
                        stationId: s.id,
                        version: s.version,
                      })
                    }
                  >
                    Call next <ArrowRight size={15} />
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
      <div className="station-note">
        <span className="note-icon">i</span>
        <p>
          A free station only calls patients it can serve. Pausing never moves
          an active visit.
        </p>
      </div>
    </section>
  );
}
