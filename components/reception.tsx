"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCheck,
  CircleHelp,
  Clock3,
  LayoutDashboard,
  ListOrdered,
  Plus,
  RefreshCw,
  MoveUpRight,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { CheckIn } from "./check-in";
import { Stations } from "./stations";
import { QueueList } from "./queue-list";
import { ActivityLog } from "./activity";
import { minutes, time } from "./format";
import type { CheckInInput, Snapshot } from "@/lib/types";
import Link from "next/link";
import { QueueVisual } from "./queue-visual";
import { useReceptionMotion } from "./reception-motion";
type View = "waiting" | "in_service" | "done" | "activity";

export function Reception() {
  const [data, setData] = useState<Snapshot | null>(null);
  const [view, setView] = useState<View>("waiting");
  const [checkingIn, setCheckingIn] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const root = useReceptionMotion(!!data);
  const changing = useRef(false);
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    if (changing.current) return;
    const ticket = ++generation.current;
    setRefreshing(true);
    try {
      const response = await fetch("/api/queue", { cache: "no-store" });
      if (!response.ok)
        throw new Error("Queue unavailable. Check your connection and retry.");
      const next = await response.json();
      if (ticket === generation.current && !changing.current) {
        setData(next);
        setError("");
      }
    } catch (e) {
      if (ticket === generation.current)
        setError(e instanceof Error ? e.message : "Could not load queue.");
    } finally {
      setRefreshing(false);
    }
  }, []);
  useEffect(() => {
    const initial = setTimeout(() => void refresh(), 0);
    const timer = setInterval(() => void refresh(), 10000);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [refresh]);
  async function save(action: Record<string, unknown>, propagate = false) {
    if (changing.current) {
      if (propagate)
        throw new Error("Another change is being saved. Please retry.");
      return;
    }
    changing.current = true;
    generation.current++;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not save change.");
      setData(body.snapshot);
      setNotice(
        body.result.reason || "Patient checked in and added to the queue.",
      );
    } catch (e) {
      const message = e instanceof Error ? e.message : "Could not save change.";
      setError(message);
      if (propagate) throw e;
    } finally {
      changing.current = false;
      setBusy(false);
    }
  }
  const waiting = data?.visits.filter((v) => v.status === "waiting") || [];
  const ready = waiting.filter((v) => v.eligibleAt <= (data?.now || 0));
  const longest =
    ready.length && data
      ? Math.max(...ready.map((v) => minutes(v.eligibleAt, data.now)))
      : 0;
  return (
    <div ref={root} className="app-shell">
      <a href="#main" className="skip-link">
        Skip to queue
      </a>
      <aside className="sidebar">
        <Link href="/" className="brand" aria-label="Intelligent Queue home">
          <span className="brand-mark">
            <Activity size={24} />
          </span>
          <span>
            intelligent
            <span className="brand-second">
              queue<span className="brand-period">.</span>
            </span>
          </span>
        </Link>
        <div className="workspace-label">
          YOUR WORKSPACE <span>01</span>
        </div>
        <nav aria-label="Main navigation">
          {(
            [
              { id: "waiting", label: "Reception", Icon: LayoutDashboard },
              { id: "in_service", label: "In service", Icon: Users },
              { id: "done", label: "Completed", Icon: CheckCheck },
              { id: "activity", label: "Activity log", Icon: ListOrdered },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              className={`nav-item ${view === id ? "selected" : ""}`}
              aria-label={label}
              onClick={() => setView(id)}
              aria-current={view === id ? "page" : undefined}
            >
              <Icon size={18} />
              <span>{label}</span>
              {id === "waiting" && (
                <span className="nav-count">{waiting.length}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="demo-tag">
            <ShieldCheck size={18} />
            <div>
              <strong>A space to explore.</strong>
              <p>
                Demo data only.
                <br />
                No real patient information.
              </p>
            </div>
          </div>
          <button
            className="help-button"
            onClick={() => setShowRules(!showRules)}
            aria-expanded={showRules}
          >
            <CircleHelp size={17} /> How the queue works{" "}
            <ArrowUpRight size={14} />
          </button>
          <div className="profile">
            <span className="profile-avatar">DP</span>
            <div>
              <strong>Reception desk</strong>
              <small>Clinic operations</small>
            </div>
            <span className="profile-online" />
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            CLINIC OPERATIONS <span>/</span> <strong>Reception desk</strong>
          </div>
          <div className="topbar-right">
            <span className="demo-label">
              <span className="live-dot" /> LIVE WORKSPACE
            </span>
            <span className="topbar-divider" />
            <span className="desk-label">Fictional clinic · IST</span>
            <span className="topbar-avatar">DP</span>
          </div>
        </header>
        <main id="main">
          <section className="page-heading" aria-labelledby="reception-title">
            <div className="hero-content">
              <div className="hero-kicker">
                <span className="live-dot" />
                THE INTELLIGENT QUEUE <span className="hero-kicker-line" />{" "}
                RECEPTION
              </div>
              <h1 id="reception-title">
                <span className="hero-title-line">Good care starts</span>
                <span className="hero-title-line">
                  with a <em>clear queue.</em>
                </span>
              </h1>
              <p className="hero-copy">
                Every arrival has a next step. Make it the right one.
                <br className="desktop-break" /> A fairer flow for patients. A
                clearer day for your team.
              </p>
              <div className="hero-actions">
                <button
                  className="button primary checkin-trigger"
                  onClick={() => setCheckingIn(true)}
                  disabled={!data}
                >
                  <Plus size={17} /> Check in patient <ArrowRight size={16} />
                </button>
                <button
                  className="hero-rules"
                  onClick={() => setShowRules(true)}
                >
                  How it works <MoveUpRight size={14} />
                </button>
              </div>
            </div>
            <QueueVisual />
            <span className="hero-edition">DESIGNED AROUND PEOPLE / 001</span>
          </section>
          {error && (
            <div className="error-banner" role="alert">
              <span>{error}</span>
              <button onClick={() => void refresh()}>
                Refresh queue <RefreshCw size={14} />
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
                does not build wait time before eligibility. A continuous urgent
                surge can still delay other patients. These are demo rules, not
                clinical policy.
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
              <p>Getting your reception desk ready…</p>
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
              <div className="stats">
                <div className="stat">
                  <div className="stat-label">
                    Waiting patients <Users size={16} />
                  </div>
                  <div className="stat-value">
                    {waiting.length.toString().padStart(2, "0")}
                    <span className="stat-pill">{ready.length} ready</span>
                  </div>
                  <p>
                    {waiting.length - ready.length} early{" "}
                    {waiting.length - ready.length === 1
                      ? "arrival"
                      : "arrivals"}{" "}
                    waiting for eligibility
                  </p>
                </div>
                <div className="stat">
                  <div className="stat-label">
                    In service <Activity size={16} />
                  </div>
                  <div className="stat-value">
                    {data.visits
                      .filter((v) => v.status === "in_service")
                      .length.toString()
                      .padStart(2, "0")}
                  </div>
                  <p>With a member of your team</p>
                </div>
                <div className="stat">
                  <div className="stat-label">
                    Completed <CheckCheck size={16} />
                  </div>
                  <div className="stat-value">
                    {data.visits
                      .filter((v) => v.status === "done")
                      .length.toString()
                      .padStart(2, "0")}
                  </div>
                  <p>Visits completed this session</p>
                </div>
                <div className="stat">
                  <div className="stat-label">
                    Longest eligible wait <Clock3 size={16} />
                  </div>
                  <div className="stat-value">
                    {longest}
                    <span className="stat-unit">min</span>
                  </div>
                  <p>
                    {longest >= 60
                      ? "Long-wait protection is active"
                      : "Measured from eligibility"}
                  </p>
                </div>
              </div>
              <div className="desk-heading">
                <div>
                  <span className="eyebrow">THE RECEPTION DESK</span>
                  <h2>Keep the day moving.</h2>
                </div>
                <div className="desk-date">
                  <span className="live-dot" />
                  {new Intl.DateTimeFormat("en-IN", {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                    timeZone: "Asia/Kolkata",
                  }).format(data.now)}
                  <span className="desk-date-divider" />
                  {time(data.now)} IST
                </div>
              </div>
              <div className="workspace-grid">
                <div className="queue-column">
                  {view === "activity" ? (
                    <ActivityLog data={data} expanded />
                  ) : (
                    <QueueList data={data} view={view} />
                  )}
                  <div className="fairness-strip">
                    <span className="fairness-icon">
                      <ShieldCheck size={19} />
                    </span>
                    <div>
                      <strong>There’s a reason behind every call.</strong>
                      <p>
                        Urgency, waiting time and appointments, considered
                        together. Always with a compatible station.
                      </p>
                    </div>
                    <button
                      aria-label="Read queue priority rules"
                      onClick={() => setShowRules(true)}
                    >
                      <ArrowUpRight size={18} />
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
                  <span className="live-dot" /> Updated {time(data.now)} IST ·
                  auto-refresh every 10s
                </span>
                <button
                  className="text-button"
                  disabled={refreshing || busy}
                  onClick={() => void refresh()}
                >
                  <RefreshCw
                    size={13}
                    className={refreshing ? "spinning" : ""}
                  />{" "}
                  Refresh
                </button>
                <span className="footer-caption">
                  Thoughtful flow. Better care.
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
          onSave={(input: CheckInInput) =>
            save({ action: "check_in", visit: input }, true)
          }
        />
      )}
    </div>
  );
}
