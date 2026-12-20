import Link from "next/link";
import {
  Activity,
  CheckCheck,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  LayoutDashboard,
  Plus,
  ShieldCheck,
  Users,
} from "lucide-react";

export type QueueView = "waiting" | "in_service" | "done" | "activity";
export const VIEW_DETAILS = {
  waiting: {
    title: "Reception",
    description: "Manage patient check-ins and keep the queue moving.",
  },
  in_service: {
    title: "In service",
    description: "Current visits and the stations serving them.",
  },
  done: {
    title: "Completed",
    description: "Review completed visits and service history.",
  },
  activity: {
    title: "Activity log",
    description: "A record of queue decisions and station changes.",
  },
} as const;

export function WorkspaceNavigation({
  view,
  onChange,
  counts,
  onShowRules,
}: {
  view: QueueView;
  onChange: (view: QueueView) => void;
  counts: Record<"waiting" | "in_service" | "done", number>;
  onShowRules: () => void;
}) {
  return (
    <aside className="sidebar">
      <Link
        href="/"
        onClick={() => onChange("waiting")}
        className="brand"
        aria-label="Intelligent Queue home"
      >
        <span className="brand-mark">
          <Plus size={23} strokeWidth={2.5} />
        </span>
        <span>
          Intelligent Queue<small>Clinic operations</small>
        </span>
      </Link>
      <div className="centre-label">
        <span className="centre-icon">
          <Activity size={16} />
        </span>
        <div>
          <strong>Centre 01</strong>
          <small>Reception workspace</small>
        </div>
        <ChevronRight size={14} />
      </div>
      <div className="workspace-label">WORKSPACE</div>
      <nav aria-label="Main navigation">
        {(
          [
            { id: "waiting", label: "Reception", Icon: LayoutDashboard },
            { id: "in_service", label: "In service", Icon: Users },
            { id: "done", label: "Completed", Icon: CheckCheck },
            { id: "activity", label: "Activity log", Icon: ClipboardList },
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            className={`nav-item ${view === id ? "selected" : ""}`}
            aria-label={label}
            aria-current={view === id ? "page" : undefined}
            onClick={() => onChange(id)}
          >
            <Icon size={18} />
            <span>{label}</span>
            {id !== "activity" && (
              <span className="nav-count">{counts[id]}</span>
            )}
          </button>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <button className="help-button" onClick={onShowRules}>
          <CircleHelp size={17} />
          <span>Queue policy</span>
          <ChevronRight size={14} />
        </button>
        <div className="demo-note">
          <ShieldCheck size={17} />
          <div>
            <strong>Demonstration workspace</strong>
            <p>
              Fictional tokens only.
              <br />
              No patient information is collected.
            </p>
          </div>
        </div>
        <div className="sidebar-footer">
          <span className="status-dot" />
          Single-centre queue
        </div>
      </div>
    </aside>
  );
}
