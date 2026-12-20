import { Activity, CheckCheck, Clock3, Users } from "lucide-react";
import type { Snapshot } from "@/lib/types";
import { minutes } from "./format";

export function QueueSummary({ data }: { data: Snapshot }) {
  const waiting = data.visits.filter((v) => v.status === "waiting");
  const ready = waiting.filter((v) => v.eligibleAt <= data.now);
  const serving = data.visits.filter((v) => v.status === "in_service").length;
  const completed = data.visits.filter((v) => v.status === "done").length;
  const longest = ready.length
    ? Math.max(...ready.map((v) => minutes(v.eligibleAt, data.now)))
    : 0;
  const metrics = [
    {
      label: "Waiting patients",
      value: waiting.length,
      detail: `${ready.length} ready · ${waiting.length - ready.length} early ${waiting.length - ready.length === 1 ? "arrival" : "arrivals"}`,
      Icon: Users,
      className: "waiting",
    },
    {
      label: "In service",
      value: serving,
      detail: `${serving} of ${data.stations.length} stations occupied`,
      Icon: Activity,
      className: "occupied",
    },
    {
      label: "Completed",
      value: completed,
      detail: "Since this demo started",
      Icon: CheckCheck,
      className: "completed",
    },
    {
      label: "Longest eligible wait",
      value: longest,
      detail:
        longest >= 60
          ? "Long-wait priority applies"
          : "Measured from eligibility",
      Icon: Clock3,
      className: longest >= 60 ? "attention" : "wait",
    },
  ];
  return (
    <div className="stats" aria-label="Queue summary">
      {metrics.map(({ label, value, detail, Icon, className }, i) => (
        <div className={`stat ${className}`} key={label}>
          <div className="stat-label">
            {label}
            <span className="stat-icon">
              <Icon size={17} />
            </span>
          </div>
          <div className="stat-value">
            {value}
            {i === 3 && <span className="stat-unit">min</span>}
          </div>
          <p>{detail}</p>
        </div>
      ))}
    </div>
  );
}
