"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TIMELINE, isRunning, phaseAt, type Phase } from "@/lib/timeline";

export type RunStatus = "idle" | "running" | "complete" | "stopped";

export interface InvestigationState {
  status: RunStatus;
  phase: Phase;
  /** Timeline position, clamped at the end of the choreography. */
  elapsed: number;
  /** True wall-clock duration of the completed run, in milliseconds. */
  finalElapsed: number | null;
  start: () => void;
  stop: () => void;
  reset: () => void;
}

export function useInvestigation(): InvestigationState {
  const [status, setStatus] = useState<RunStatus>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [finalElapsed, setFinalElapsed] = useState<number | null>(null);
  const startedAt = useRef<number | null>(null);

  const start = useCallback(() => {
    startedAt.current = performance.now();
    setFinalElapsed(null);
    setElapsed(0);
    setStatus("running");
  }, []);

  const stop = useCallback(() => {
    startedAt.current = null;
    setElapsed(0);
    setStatus("stopped");
  }, []);

  const reset = useCallback(() => {
    startedAt.current = null;
    setFinalElapsed(null);
    setElapsed(0);
    setStatus("idle");
  }, []);

  useEffect(() => {
    if (status !== "running") return;
    const timer = window.setInterval(() => {
      if (startedAt.current === null) return;
      const wall = performance.now() - startedAt.current;
      if (wall >= TIMELINE.complete) {
        setElapsed(TIMELINE.complete);
        setFinalElapsed(wall);
        startedAt.current = null;
        setStatus("complete");
      } else {
        setElapsed(wall);
      }
    }, 32);
    return () => window.clearInterval(timer);
  }, [status]);

  const phase: Phase = useMemo(() => {
    if (status === "idle") return "idle";
    if (status === "stopped") return "stopped";
    if (status === "complete") return "complete";
    return phaseAt(elapsed);
  }, [status, elapsed]);

  // If a background tab throttles timers and the phase reaches the end while
  // status is still "running", settle cleanly into the completed state.
  useEffect(() => {
    if (status === "running" && !isRunning(phase)) {
      setFinalElapsed((current) => current ?? TIMELINE.complete);
      setStatus("complete");
    }
  }, [phase, status]);

  return { status, phase, elapsed, finalElapsed, start, stop, reset };
}
