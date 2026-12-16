export interface WorkerInfo {
  containerId: string;
  region: string;
  gpu: string;
  inferenceMs: number;
  modelLoadMs: number;
  coldStart: boolean;
}

export interface TileScore {
  score: number;
  label: string;
  labelScore: number;
}

export interface SectorScore extends TileScore {
  id: string;
}

export interface AssessedZone {
  sector: string;
  finding: string;
  evidence: string;
  action: string;
  confidence: "low" | "medium" | "high";
}

export interface Assessment {
  summary: string;
  zones: AssessedZone[];
  dismissed: { sector: string; reason: string }[];
}

/** Written by `modal run modal_app/firstlight_modal.py::benchmark`. */
export interface BenchmarkReport {
  measuredAt: string;
  gpu: string;
  tiles: number;
  runs: number;
  firstRunMs: number;
  sequentialMs: number;
  parallelMs: number;
  containersUsed: number;
}

/** One line of the NDJSON stream from POST /api/investigate. */
export type LiveEvent =
  | { type: "connected"; app: string; cls: string }
  | { type: "thinking"; turn: number }
  | { type: "decision"; tool: string; reason: string; detail: string }
  | { type: "dispatch"; callId: string; job: string; tiles: number }
  | {
      type: "result";
      callId: string;
      worker: WorkerInfo;
      roundTripMs: number;
      sectors: SectorScore[];
    }
  | {
      type: "inspection";
      sector: string;
      before: number;
      after: number;
      label: string;
      image: string;
    }
  | { type: "assessment"; assessment: Assessment }
  | { type: "done"; totalMs: number }
  | { type: "error"; message: string };
