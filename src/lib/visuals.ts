import type { FindingCategory, Severity } from "./types";

export const SECTOR_COLUMNS = "ABCDEFGHIJKLMNOP".split("");
export const GRID_SIZE = 16;

export function sectorIdFor(col: number, row: number): string {
  return `${SECTOR_COLUMNS[col]}${row + 1}`;
}

export function heatColor(score: number, alpha = 1): string {
  // A calm, accessible screening ramp: transparent teal → amber → coral.
  const clamped = Math.max(0, Math.min(1, score));
  let r: number;
  let g: number;
  let b: number;
  if (clamped < 0.5) {
    const t = clamped / 0.5;
    r = 52 + (255 - 52) * t;
    g = 211 + (178 - 211) * t;
    b = 181 + (74 - 181) * t;
  } else {
    const t = (clamped - 0.5) / 0.5;
    r = 255;
    g = 178 + (101 - 178) * t;
    b = 74 + (78 - 74) * t;
  }
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${alpha.toFixed(3)})`;
}

export function heatAlpha(score: number): number {
  return 0.04 + Math.pow(Math.max(0, score), 1.15) * 0.72;
}

export function severityColor(severity: Severity): string {
  if (severity === "critical") return "#ff7b63";
  if (severity === "high") return "#ffb64d";
  return "#6fe3c1";
}

export function severityLabel(severity: Severity): string {
  if (severity === "critical") return "Critical";
  if (severity === "high") return "High";
  return "Elevated";
}

export function categoryLabel(category: FindingCategory): string {
  switch (category) {
    case "structural":
      return "Structural";
    case "access":
      return "Access";
    case "water":
      return "Water";
    case "debris":
      return "Debris";
    case "uncertain":
      return "Ambiguous";
    default:
      return "No strong signal";
  }
}

export function sectorCenter(id: string): { x: number; y: number } {
  const match = /^([A-P])(\d{1,2})$/.exec(id);
  if (!match) return { x: 50, y: 50 };
  const col = SECTOR_COLUMNS.indexOf(match[1]);
  const row = Number(match[2]) - 1;
  return {
    x: ((col + 0.5) / GRID_SIZE) * 100,
    y: ((row + 0.5) / GRID_SIZE) * 100,
  };
}
