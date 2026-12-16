import scene from "@/data/scene.json";

export const GRID = 16;
const COLUMNS = "ABCDEFGHIJKLMNOP";

export type Box = [number, number, number, number];

export const SECTOR_IDS: string[] = Array.from(
  { length: GRID * GRID },
  (_, i) => `${COLUMNS[i % GRID]}${Math.floor(i / GRID) + 1}`,
);

/** Source-pixel box for a sector, or null when the id is not on the grid. */
export function sectorBox(id: string): Box | null {
  const index = SECTOR_IDS.indexOf(id);
  if (index < 0) return null;
  const cut = (n: number) => Math.round((n * scene.sourceSize) / GRID);
  const col = index % GRID;
  const row = Math.floor(index / GRID);
  return [cut(col), cut(row), cut(col + 1), cut(row + 1)];
}

export function subBoxes([x0, y0, x1, y1]: Box, n: number): Box[] {
  const x = (i: number) => Math.round(x0 + (i * (x1 - x0)) / n);
  const y = (i: number) => Math.round(y0 + (i * (y1 - y0)) / n);
  return Array.from({ length: n * n }, (_, i) => {
    const col = i % n;
    const row = Math.floor(i / n);
    return [x(col), y(row), x(col + 1), y(row + 1)] as Box;
  });
}
