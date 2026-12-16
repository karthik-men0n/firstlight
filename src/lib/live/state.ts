import type {
  Assessment,
  LiveEvent,
  SectorScore,
  WorkerInfo,
} from "./events";

export interface Job {
  callId: string;
  job: string;
  tiles: number;
  worker?: WorkerInfo;
  roundTripMs?: number;
}

export interface InspectionResult {
  sector: string;
  before: number;
  after: number;
  label: string;
  image: string;
}

export interface RunState {
  status: "idle" | "running" | "done" | "error";
  connected: boolean;
  thinking: boolean;
  decisions: Extract<LiveEvent, { type: "decision" }>[];
  jobs: Job[];
  scores: Record<string, SectorScore>;
  inspections: InspectionResult[];
  assessment: Assessment | null;
  totalMs: number | null;
  error: string | null;
}

export const INITIAL_RUN: RunState = {
  status: "idle",
  connected: false,
  thinking: false,
  decisions: [],
  jobs: [],
  scores: {},
  inspections: [],
  assessment: null,
  totalMs: null,
  error: null,
};

export function reduceRun(state: RunState, event: LiveEvent): RunState {
  switch (event.type) {
    case "connected":
      return { ...state, connected: true };
    case "thinking":
      return { ...state, thinking: true };
    case "decision":
      return {
        ...state,
        thinking: false,
        decisions: [...state.decisions, event],
      };
    case "dispatch":
      return { ...state, jobs: [...state.jobs, event] };
    case "result": {
      const scores = { ...state.scores };
      // Inspection calls return whole-sector scores too; keep the screening
      // score on the map so the visualisation stays stable.
      for (const sector of event.sectors) scores[sector.id] ??= sector;
      return {
        ...state,
        scores,
        jobs: state.jobs.map((job) =>
          job.callId === event.callId
            ? {
                ...job,
                worker: event.worker,
                roundTripMs: event.roundTripMs,
              }
            : job,
        ),
      };
    }
    case "inspection":
      return { ...state, inspections: [...state.inspections, event] };
    case "assessment":
      return { ...state, thinking: false, assessment: event.assessment };
    case "done":
      return { ...state, status: "done", thinking: false, totalMs: event.totalMs };
    case "error":
      return {
        ...state,
        status: "error",
        thinking: false,
        error: event.message,
      };
  }
}

export function isScreenJob(job: Job): boolean {
  return job.job.startsWith("Screen batch");
}

export function isInspectJob(job: Job): boolean {
  return job.job.startsWith("Inspect ");
}

export interface ContainerSummary {
  worker: WorkerInfo;
  jobs: number;
  tiles: number;
  gpuMs: number;
  cold: boolean;
}

export interface RunSummary {
  screenJobs: Job[];
  inspectJobs: Job[];
  screenDone: number;
  inspectDone: number;
  screenTiles: number;
  inspectionTiles: number;
  tilesBack: number;
  waiting: number;
  containers: ContainerSummary[];
}

export function summarizeRun(run: RunState): RunSummary {
  const screenJobs = run.jobs.filter(isScreenJob);
  const inspectJobs = run.jobs.filter(isInspectJob);
  const containers = new Map<string, ContainerSummary>();
  let screenTiles = 0;
  let inspectionTiles = 0;
  let tilesBack = 0;
  for (const job of run.jobs) {
    if (!job.worker) continue;
    tilesBack += job.tiles;
    if (isScreenJob(job)) screenTiles += job.tiles;
    if (isInspectJob(job)) inspectionTiles += job.tiles;
    const entry = containers.get(job.worker.containerId) ?? {
      worker: job.worker,
      jobs: 0,
      tiles: 0,
      gpuMs: 0,
      cold: false,
    };
    entry.jobs += 1;
    entry.tiles += job.tiles;
    entry.gpuMs += job.worker.inferenceMs;
    entry.cold ||= job.worker.coldStart;
    containers.set(job.worker.containerId, entry);
  }
  return {
    screenJobs,
    inspectJobs,
    screenDone: screenJobs.filter((job) => job.worker).length,
    inspectDone: inspectJobs.filter((job) => job.worker).length,
    screenTiles,
    inspectionTiles,
    tilesBack,
    waiting: run.jobs.filter((job) => !job.worker).length,
    containers: [...containers.values()],
  };
}
