import type { WorkerInfo } from "@/lib/live/events";

export const MAX_IMAGES = 8;
export const MAX_IMAGE_BYTES = 3_000_000;
export const BATCH_GRID = 8;

export type Level = "urgent" | "check" | "low" | "none";

export interface ImageFinding {
  image: number;
  level: Level;
  /** Zero-based 8 x 8 grid cell where Claude saw the evidence. */
  column: number;
  row: number;
  finding: string;
  evidence: string;
  action: string;
  confidence: "low" | "medium" | "high";
}

export interface Ranking {
  summary: string;
  /** Highest priority first, one entry per image. */
  images: ImageFinding[];
}

/** One line of the NDJSON stream from POST /api/batch. Images are numbered from 1. */
export type BatchEvent =
  | { type: "connected" }
  | { type: "thinking"; stage: "planning" | "ranking" }
  | { type: "plan"; reason: string; labels: string[] }
  | { type: "sent"; image: number }
  | {
      type: "screened";
      image: number;
      scores: number[];
      worker: WorkerInfo;
      startedAt: number;
      finishedAt: number;
    }
  | { type: "ranking"; ranking: Ranking }
  | { type: "done"; totalMs: number }
  | { type: "error"; message: string };
