import { describe, expect, it } from "vitest";
import benchmark from "@/data/benchmark.json";
import run from "@/data/story-run.json";
import { SECTOR_IDS } from "@/lib/live/grid";

describe("recorded story run", () => {
  it("covers all 256 sectors once, split evenly across four GPUs", () => {
    expect(Object.keys(run.sectors).sort()).toEqual([...SECTOR_IDS].sort());
    const counts = [0, 1, 2, 3].map(
      (gpu) => Object.values(run.sectors).filter((sector) => sector.gpu === gpu).length,
    );
    expect(counts).toEqual([64, 64, 64, 64]);
    expect(new Set(Object.values(run.sectors).map((sector) => sector.order))).toEqual(
      new Set([0, 1, 2, 3, 4, 5, 6, 7]),
    );
  });

  it("only recommends sectors it inspected and keeps the assessment short", () => {
    expect(run.inspected).toHaveLength(4);
    expect(run.assessment.zones.length).toBeLessThanOrEqual(3);
    for (const zone of run.assessment.zones) expect(run.inspected).toContain(zone.sector);
    for (const item of run.assessment.dismissed) expect(run.inspected).toContain(item.sector);
    expect(run.totalMs).toBeGreaterThan(0);
    expect(run.screenMs).toBeGreaterThan(0);
    expect(benchmark.containersUsed).toBe(4);
    expect(benchmark.parallelMs).toBeLessThan(benchmark.sequentialMs);
  });
});
