import { ArrowRight, Check, Activity, ScanLine } from "lucide-react";

// An editorial illustration of routing, deliberately distinct from live patient data.
export function QueueVisual() {
  return (
    <div className="queue-visual" aria-hidden="true">
      <div className="visual-grid" />
      <div className="visual-beam" />
      <div className="flow-composition">
        <div className="flow-orbit orbit-outer" />
        <div className="flow-orbit orbit-inner" />
        <div className="flow-axis axis-horizontal" />
        <div className="flow-axis axis-vertical" />
        <span className="visual-coordinate coordinate-top">01 / ARRIVE</span>
        <span className="visual-coordinate coordinate-bottom">
          02 / CONNECT
        </span>
        <div className="flow-ticket ticket-back">
          <span className="ticket-indicator" />
          <span>ARRIVAL</span>
          <span className="ticket-lines" />
        </div>
        <div className="flow-ticket ticket-middle">
          <span className="ticket-indicator" />
          <span>ELIGIBLE</span>
          <span className="ticket-lines" />
        </div>
        <div className="flow-ticket ticket-front">
          <div className="ticket-top">
            <span className="ticket-indicator" />
            READY TO BE CALLED
            <ScanLine size={13} />
          </div>
          <div className="ticket-token">
            Your next <em>step.</em>
          </div>
          <div className="ticket-bottom">
            <span>Right service. Right station.</span>
            <ArrowRight size={17} />
          </div>
        </div>
        <div className="flow-connector">
          <span />
          <i className="flow-particle" />
          <i className="flow-particle" />
          <ArrowRight size={17} />
        </div>
        <div className="flow-destination">
          <span className="destination-icon">
            <Activity size={22} />
          </span>
          <div>
            <small>COMPATIBLE STATION</small>
            <strong>A better match.</strong>
          </div>
          <span className="destination-check">
            <Check size={14} />
          </span>
        </div>
        <div className="visual-caption">
          <span className="tiny-cross">+</span> A considered path, for every
          arrival.
        </div>
      </div>
    </div>
  );
}
