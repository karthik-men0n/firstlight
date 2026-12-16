export type Severity = "critical" | "high" | "elevated";

export type FindingCategory =
  | "structural"
  | "access"
  | "water"
  | "debris"
  | "uncertain"
  | "clear";

export interface Sector {
  /** Spreadsheet-style sector reference, e.g. F7. Columns A–P, rows 1–16. */
  id: string;
  col: number;
  row: number;
  /** Preliminary visual damage signal from 0 to 1. */
  score: number;
  /** Model confidence in the preliminary signal from 0 to 1. */
  confidence: number;
  category: FindingCategory;
  /** GPU worker slot in the demonstration profile. */
  worker: number;
  /** Screening wave (two rows per wave). */
  wave: number;
  /** Position within a screening wave, 0–31. */
  withinWave: number;
  /** Candidate finding that merits a closer look. */
  note?: string;
}

export interface Zone {
  id: "A" | "B" | "C";
  priority: 1 | 2 | 3;
  sectorId: string;
  severity: Severity;
  /** Short, human-readable finding. Always phrased as a candidate finding. */
  finding: string;
  /** What the screen suggested and what a human should verify. */
  evidence: string;
  /** Concrete next step for an emergency operations human reviewer. */
  action: string;
  /** A second, corroborating sector when the candidate feature spans tiles. */
  adjacentSectorId?: string;
  confidence: number;
  /** Confidence before the targeted reinspection, when applicable. */
  initialConfidence?: number;
  /** Share of the preliminary signal driven by this zone, for ranking display. */
  signalStrength: number;
}

export interface DatasetProvenance {
  title: string;
  location: string;
  region: string;
  coordinates: string;
  capturedAt: string;
  capturedLabel: string;
  collector: string;
  source: string;
  sourceUrl: string;
  viewerUrl: string;
  license: string;
  credit: string;
  imageWidth: number;
  imageHeight: number;
  groundSampleDistance: string;
  notes: string;
}

export interface ReinspectionProfile {
  sectorId: string;
  /** 64 preliminary signals for the 8×8 nested grid, row-major. */
  subScores: number[];
  /** Initial confidence in the sector-level finding. */
  confidenceBefore: number;
  /** Confidence after targeted inspection. */
  confidenceAfter: number;
  /** The agent's autonomous decision, shown verbatim in the UI. */
  quote: string;
  /** Evidence observed in the high-resolution crop. */
  evidence: string;
  /** What remains uncertain and must be verified by a human. */
  residualUncertainty: string;
  /** Candidate finding before reinspection. */
  hypothesis: string;
  /** Candidate finding after reinspection. */
  refinedFinding: string;
}

export interface DemoBenchmark {
  sequentialMs: number;
  parallelMs: number;
  workers: number;
  gpu: string;
  note: string;
}

export interface InvestigationScenario {
  id: string;
  name: string;
  shortName: string;
  provenance: DatasetProvenance;
  image: string;
  zoomImage: string;
  sectors: Sector[];
  zones: Zone[];
  uncertainSectorIds: string[];
  reinspection: ReinspectionProfile;
  benchmark: DemoBenchmark;
  disclaimer: string;
}
