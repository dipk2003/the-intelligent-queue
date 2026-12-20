"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Snapshot } from "@/lib/types";

export function useQueue() {
  const [data, setData] = useState<Snapshot | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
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
    const timer = setInterval(() => void refresh(), 10_000);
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
      setError(e instanceof Error ? e.message : "Could not save change.");
      if (propagate) throw e;
    } finally {
      changing.current = false;
      setBusy(false);
    }
  }
  return { data, error, notice, setNotice, busy, refreshing, refresh, save };
}
