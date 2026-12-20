import { useState } from "react";
import { ArrowDownWideNarrow, Clock3, Search, Users, Flag } from "lucide-react";
import { compare, lane, LANES, waitingReason } from "@/lib/queue";
import type { Snapshot } from "@/lib/types";
import { minutes, time } from "./format";
export function QueueList({
  data,
  view,
}: {
  data: Snapshot;
  view: "waiting" | "in_service" | "done";
}) {
  const [query, setQuery] = useState("");
  const [service, setService] = useState("all");
  const visits = data.visits
    .filter(
      (v) =>
        v.status === view &&
        v.token.toLowerCase().includes(query.toLowerCase()) &&
        (service === "all" || v.serviceId === service),
    )
    .sort((a, b) => {
      if (view !== "waiting")
        return (
          (b.completedAt ?? b.startedAt ?? b.checkedInAt) -
            (a.completedAt ?? a.startedAt ?? a.checkedInAt) || b.id - a.id
        );
      return (
        Number(a.eligibleAt > data.now) - Number(b.eligibleAt > data.now) ||
        compare(a, b, data.now)
      );
    });
  const title =
    view === "waiting"
      ? "Waiting queue"
      : view === "in_service"
        ? "In service"
        : "Completed visits";
  return (
    <section className="queue-panel" aria-labelledby="queue-heading">
      <div className="section-heading">
        <h2 id="queue-heading">
          {title}{" "}
          <span className="count">
            {data.visits.filter((v) => v.status === view).length}
          </span>
        </h2>
        <span className="auto-order">
          <ArrowDownWideNarrow size={14} />{" "}
          {view === "waiting" ? "Priority order" : "Visit order"}
        </span>
      </div>
      <div className="queue-tools">
        <div className="search-field">
          <Search size={16} />
          <input
            type="search"
            aria-label="Search patient token"
            placeholder="Search patient token…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          aria-label="Filter by service"
          value={service}
          onChange={(e) => setService(e.target.value)}
        >
          <option value="all">All services</option>
          {data.services.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <div
        className="table-scroll"
        role="region"
        aria-label="Patient queue records"
        tabIndex={0}
      >
        <table>
          <thead>
            <tr>
              <th scope="col">PATIENT</th>
              <th scope="col">SERVICE</th>
              <th scope="col">
                {view === "waiting" ? "PRIORITY" : "PRIORITY AT CALL"}
              </th>
              <th scope="col">ELIGIBLE WAIT</th>
            </tr>
          </thead>
          <tbody>
            {visits.map((v, i) => {
              const priorityAt = v.startedAt ?? data.now;
              const early = v.eligibleAt > priorityAt;
              const priority = lane(v, priorityAt);
              return (
                <tr
                  key={v.id}
                  className={
                    early ? "early-row" : priority === 0 ? "urgent-row" : ""
                  }
                >
                  <td>
                    <div className="patient-cell">
                      <span className={`patient-avatar lane-${priority}`}>
                        {v.urgent ? (
                          <Flag size={15} />
                        ) : (
                          String(i + 1).padStart(2, "0")
                        )}
                      </span>
                      <div>
                        <strong>{v.token}</strong>
                        <small>
                          {v.type === "appointment"
                            ? `Booked ${time(v.appointmentAt!)}`
                            : `Walk-in · ${time(v.checkedInAt)}`}
                        </small>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="service-name">
                      {data.services.find((s) => s.id === v.serviceId)?.name}
                    </span>
                    <small>
                      {view === "waiting"
                        ? waitingReason(v, data.stations, data.now)
                        : view === "in_service"
                          ? data.stations.find((s) => s.id === v.stationId)
                              ?.name
                          : `Finished ${time(v.completedAt!)}`}
                    </small>
                  </td>
                  <td>
                    <span
                      className={`priority-badge ${early ? "early" : `priority-${priority}`}`}
                    >
                      {early ? "Not ready" : LANES[priority]}
                    </span>
                  </td>
                  <td>
                    <span
                      className={`wait-time ${priority === 1 && !early ? "long" : ""}`}
                    >
                      <Clock3 size={13} />
                      {early
                        ? `Ready ${time(v.eligibleAt)}`
                        : `${minutes(v.eligibleAt, v.startedAt ?? data.now)} min`}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!visits.length && (
        <div className="empty-state">
          <Users size={28} />
          <h3>
            {query || service !== "all"
              ? "No matching visits"
              : "Nothing here yet"}
          </h3>
          <p>
            {query || service !== "all"
              ? "Try another token or service."
              : "Visits will appear here as the queue moves."}
          </p>
        </div>
      )}
      <div className="table-footer">
        <span>
          {visits.length} {visits.length === 1 ? "patient" : "patients"} shown
        </span>
        <span>Fictional tokens · no medical details</span>
      </div>
    </section>
  );
}
