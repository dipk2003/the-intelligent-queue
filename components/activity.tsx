import { ArrowUpRight, History } from "lucide-react";
import type { Snapshot } from "@/lib/types";
import { time } from "./format";
export function ActivityLog({
  data,
  expanded = false,
  onExpand,
}: {
  data: Snapshot;
  expanded?: boolean;
  onExpand?: () => void;
}) {
  const events = expanded ? data.events : data.events.slice(0, 3);
  return (
    <section className="activity-panel">
      <div className="section-heading">
        <h2>
          <History size={17} /> Recent activity
        </h2>
        {!expanded && (
          <button className="text-button" onClick={onExpand}>
            View all <ArrowUpRight size={14} />
          </button>
        )}
      </div>
      {!events.length && (
        <p className="muted">Queue decisions will appear here.</p>
      )}
      {events.map((e) => (
        <div className="event" key={e.id}>
          <span className="event-dot" />
          <div>
            <strong>
              {e.token ? `${e.token} · ` : ""}
              {e.action.replaceAll("_", " ")}
            </strong>
            <p>{e.reason}</p>
          </div>
          <time dateTime={new Date(e.at).toISOString()}>{time(e.at)}</time>
        </div>
      ))}
    </section>
  );
}
