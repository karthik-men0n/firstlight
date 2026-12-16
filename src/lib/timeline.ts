export const TIMELINE = {
  planningEnd: 700,
  screeningStart: 700,
  screeningEnd: 2900,
  reinspectStart: 3300,
  zoomScanStart: 3600,
  reinspectEnd: 6100,
  zoomOutStart: 6400,
  finalizeEnd: 6800,
  complete: 7550,
} as const;

export const SCREENING_WAVE_STEP = 265;
export const SCREENING_TILE_STEP = 5.8;
export const ZOOM_TILE_STEP = 27;
export const ZONE_STAGGER = 190;

export type Phase =
  | "idle"
  | "planning"
  | "screening"
  | "reinspecting"
  | "finalizing"
  | "complete"
  | "stopped";

export type StepId = "plan" | "screen" | "reinspect" | "prioritize";
export type StepStatus = "pending" | "active" | "done";

export interface StepState {
  id: StepId;
  label: string;
  status: StepStatus;
}

export function phaseAt(elapsedMs: number): Phase {
  if (elapsedMs < 0) return "idle";
  if (elapsedMs < TIMELINE.planningEnd) return "planning";
  if (elapsedMs < TIMELINE.reinspectStart) return "screening";
  if (elapsedMs < TIMELINE.zoomOutStart) return "reinspecting";
  if (elapsedMs < TIMELINE.complete) return "finalizing";
  return "complete";
}

export function isRunning(phase: Phase): boolean {
  return (
    phase === "planning" ||
    phase === "screening" ||
    phase === "reinspecting" ||
    phase === "finalizing"
  );
}

export function screeningProgressAt(elapsedMs: number): number {
  if (elapsedMs <= TIMELINE.screeningStart) return 0;
  if (elapsedMs >= TIMELINE.screeningEnd) return 1;
  return (
    (elapsedMs - TIMELINE.screeningStart) /
    (TIMELINE.screeningEnd - TIMELINE.screeningStart)
  );
}

export function zoomProgressAt(elapsedMs: number): number {
  if (elapsedMs <= TIMELINE.zoomScanStart) return 0;
  if (elapsedMs >= TIMELINE.reinspectEnd) return 1;
  return (
    (elapsedMs - TIMELINE.zoomScanStart) /
    (TIMELINE.reinspectEnd - TIMELINE.zoomScanStart)
  );
}

export function stepStatesAt(phase: Phase): StepState[] {
  const order: StepId[] = ["plan", "screen", "reinspect", "prioritize"];
  const labels: Record<StepId, string> = {
    plan: "Plan investigation",
    screen: "Screen 256 sectors",
    reinspect: "Reinspect uncertainty",
    prioritize: "Rank human review",
  };

  let activeIndex = 0;
  if (phase === "idle") activeIndex = -1;
  else if (phase === "planning") activeIndex = 0;
  else if (phase === "screening") activeIndex = 1;
  else if (phase === "reinspecting") activeIndex = 2;
  else if (phase === "finalizing" || phase === "complete") activeIndex = 3;
  else if (phase === "stopped") activeIndex = -1;

  return order.map((id, index) => {
    let status: StepStatus = "pending";
    if (phase === "complete" && index <= activeIndex) status = "done";
    else if (index < activeIndex) status = "done";
    else if (index === activeIndex) status = "active";
    if (phase === "stopped" && index === 0) status = "pending";
    return { id, label: labels[id], status };
  });
}

export function formatSeconds(ms: number, digits = 2): string {
  return `${(ms / 1000).toFixed(digits)}s`;
}

export function formatStopwatch(ms: number): string {
  const safe = Math.max(0, ms);
  const seconds = Math.floor(safe / 1000);
  const hundredths = Math.floor((safe % 1000) / 10);
  return `00:${String(seconds).padStart(2, "0")}.${String(hundredths).padStart(2, "0")}`;
}
