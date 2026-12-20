"use client";
import { useState } from "react";
import {
  Check,
  ChevronRight,
  CircleHelp,
  Info,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";
import { CheckIn } from "./check-in";
import { Stations } from "./stations";
import { QueueList } from "./queue-list";
import { ActivityLog } from "./activity";
import { QueueSummary } from "./queue-summary";
import { useQueue } from "./use-queue";
import {
  VIEW_DETAILS,
  WorkspaceNavigation,
  type QueueView,
} from "./workspace-navigation";
import { time } from "./format";

export function Reception() {
  const queue = useQueue();
  const { data, error, notice, setNotice, busy, refreshing, refresh, save } =
    queue;
  const [view, setView] = useState<QueueView>("waiting");
  const [checkingIn, setCheckingIn] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const page = VIEW_DETAILS[view];
  const counts = {
    waiting: data?.visits.filter((v) => v.status === "waiting").length || 0,
    in_service:
      data?.visits.filter((v) => v.status === "in_service").length || 0,
    done: data?.visits.filter((v) => v.status === "done").length || 0,
  };
  return (
    <div className="app-shell">
      <a href="#main" className="skip-link">
        Skip to queue
      </a>
      <WorkspaceNavigation
        view={view}
        onChange={setView}
        counts={counts}
        onShowRules={() => setShowRules(true)}
      />
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            Clinic operations
            <ChevronRight size={13} />
            <strong>{page.title}</strong>
          </div>
          <div className="topbar-right">
            <span className="demo-label">Demo clinic</span>
            <span className={`connection-status ${data ? "connected" : ""}`}>
              <span className="status-dot" />
              {data ? "Live updates" : "Connecting"}
            </span>
          </div>
        </header>
        <main id="main">
          <div className="page-heading">
            <div>
              <div className="page-context">
                CENTRE 01 <span>/</span> PATIENT OPERATIONS
              </div>
              <h1 id="reception-title">{page.title}</h1>
              <p>{page.description}</p>
            </div>
            <div className="heading-actions">
              <button
                className="button secondary policy-trigger"
                onClick={() => setShowRules(true)}
              >
                <CircleHelp size={16} />
                Queue policy
              </button>
              <button
                className="button primary checkin-trigger"
                onClick={() => setCheckingIn(true)}
                disabled={!data}
              >
                <Plus size={17} />
                Check in patient
              </button>
            </div>
          </div>
          {error && (
            <div className="error-banner" role="alert">
              <Info size={17} />
              <span>{error}</span>
              <button onClick={() => void refresh()}>
                Refresh queue
                <RefreshCw size={14} />
              </button>
            </div>
          )}
          {notice && (
            <div className="notice" role="status">
              <Check size={18} />
              <span>{notice}</span>
              <button
                className="icon-button"
                aria-label="Dismiss notification"
                onClick={() => setNotice("")}
              >
                <X size={16} />
              </button>
            </div>
          )}
          {showRules && (
            <section className="rules-panel">
              <div className="section-heading">
                <h2>Fairness you can explain</h2>
                <button
                  className="icon-button"
                  aria-label="Close queue rules"
                  onClick={() => setShowRules(false)}
                >
                  <X size={18} />
                </button>
              </div>
              <p>
                Only checked-in patients are considered. A station must be open,
                idle and compatible.
              </p>
              <ol>
                <li>Staff-marked urgent patients</li>
                <li>Patients waiting 60+ eligible minutes</li>
                <li>Punctual appointments, ready 15 minutes before booking</li>
                <li>Walk-ins and appointments more than 15 minutes late</li>
              </ol>
              <p>
                Ties use earliest eligible time, then visit ID. Early arrival
                does not build wait time before eligibility. These are
                demonstration policies; continuous urgent demand can still delay
                other patients.
              </p>
            </section>
          )}
          {!data ? (
            <div
              className="loading-state"
              aria-busy="true"
              aria-label="Loading reception queue"
            >
              <div />
              <div />
              <div />
              <div />
              <p>Loading the reception queue…</p>
              {error && (
                <button
                  className="button primary"
                  onClick={() => void refresh()}
                >
                  Try again
                </button>
              )}
            </div>
          ) : (
            <>
              <QueueSummary data={data} />
              <div className="workspace-grid">
                <div className="queue-column">
                  {view === "activity" ? (
                    <ActivityLog data={data} expanded />
                  ) : (
                    <QueueList data={data} view={view} />
                  )}
                  <div className="fairness-strip">
                    <Info size={17} />
                    <p>
                      <strong>How priority works</strong>
                      <span>
                        Urgency, eligible waiting time and appointments
                        determine who is called next.
                      </span>
                    </p>
                    <button
                      className="text-button"
                      aria-label="Read queue priority rules"
                      onClick={() => setShowRules(true)}
                    >
                      View policy
                      <ChevronRight size={14} />
                    </button>
                  </div>
                  {view !== "activity" && (
                    <ActivityLog
                      data={data}
                      onExpand={() => setView("activity")}
                    />
                  )}
                </div>
                <Stations data={data} busy={busy} mutate={save} />
              </div>
              <footer className="page-footer">
                <span>
                  <span className="status-dot" />
                  Updated {time(data.now)} IST{" "}
                  <span className="footer-separator">·</span> Refreshes every 10
                  seconds
                </span>
                <button
                  className="text-button"
                  disabled={refreshing || busy}
                  onClick={() => void refresh()}
                >
                  <RefreshCw
                    size={13}
                    className={refreshing ? "spinning" : ""}
                  />
                  Refresh
                </button>
                <span className="footer-caption">
                  Fictional data · Single-centre demonstration
                </span>
              </footer>
            </>
          )}
        </main>
      </div>
      {checkingIn && data && (
        <CheckIn
          services={data.services}
          onClose={() => setCheckingIn(false)}
          onSave={(input) => save({ action: "check_in", visit: input }, true)}
        />
      )}
    </div>
  );
}
