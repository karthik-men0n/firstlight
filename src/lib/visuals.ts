export function heatColor(score: number, alpha = 1): string {
  // A calm, accessible screening ramp: teal -> amber -> coral.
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

export const ZONE_COLORS = ["#ff7c66", "#ffb84d", "#74e6c9"] as const;

export function zoneColor(index: number): string {
  return ZONE_COLORS[Math.min(index, ZONE_COLORS.length - 1)];
}
