"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Flag, X } from "lucide-react";
import type { CheckInInput, Service } from "@/lib/types";

export function CheckIn({
  services,
  onClose,
  onSave,
}: {
  services: Service[];
  onClose: () => void;
  onSave: (input: CheckInInput) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const tokenInput = useRef<HTMLInputElement>(null);
  const [type, setType] = useState<"walk_in" | "appointment">("walk_in");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const d = dialog.current;
    d?.showModal();
    tokenInput.current?.focus();
    return () => d?.close();
  }, []);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError("");
    const form = new FormData(e.currentTarget);
    try {
      await onSave({
        token: String(form.get("token")),
        serviceId: String(form.get("service")),
        type,
        urgent: form.get("urgent") === "on",
        ...(type === "appointment"
          ? {
              appointmentAt: new Date(
                String(form.get("appointment")),
              ).toISOString(),
            }
          : {}),
      });
      onClose();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not check in. Please retry.",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      onCancel={onClose}
      aria-labelledby="checkin-title"
      className="checkin-dialog"
    >
      <div className="dialog-heading">
        <div>
          <span className="eyebrow">PATIENT REGISTRATION</span>
          <h2 id="checkin-title">Check in a patient</h2>
        </div>
        <button
          className="icon-button"
          aria-label="Close check-in"
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </div>
      <p className="muted">
        One visit, one service. Use fictional tokens only.
      </p>
      <form onSubmit={submit}>
        <label htmlFor="token">Patient token</label>
        <input
          ref={tokenInput}
          id="token"
          name="token"
          placeholder="e.g. IQ-109"
          required
          minLength={2}
          maxLength={16}
          pattern="[A-Za-z0-9][A-Za-z0-9-]{1,15}"
          autoComplete="off"
        />
        <fieldset className="type-options">
          <legend>Visit type</legend>
          <label>
            <input
              type="radio"
              name="type"
              value="walk_in"
              checked={type === "walk_in"}
              onChange={() => setType("walk_in")}
            />{" "}
            Walk-in
          </label>
          <label>
            <input
              type="radio"
              name="type"
              value="appointment"
              checked={type === "appointment"}
              onChange={() => setType("appointment")}
            />{" "}
            Appointment
          </label>
        </fieldset>
        <label htmlFor="service">Required service</label>
        <select id="service" name="service" required>
          {services.map((s) => (
            <option value={s.id} key={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        {type === "appointment" && (
          <>
            <label htmlFor="appointment">
              Booked date & time (your local time)
            </label>
            <input
              type="datetime-local"
              id="appointment"
              name="appointment"
              required
            />
            <p className="field-help">
              Ready 15 minutes before booking. More than 15 minutes late joins
              the normal lane.
            </p>
          </>
        )}
        <label className="urgency-option">
          <input type="checkbox" name="urgent" />
          <span>
            <strong>
              <Flag size={14} /> Staff-marked urgent
            </strong>
            <small>
              Only use an urgency decision already made by clinical staff.
            </small>
          </span>
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-footer">
          <button className="button secondary" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="button primary" disabled={saving}>
            {saving ? "Checking in…" : "Add to queue"}
            <ArrowRight size={16} />
          </button>
        </div>
      </form>
    </dialog>
  );
}
