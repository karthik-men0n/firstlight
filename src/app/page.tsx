import { readFile } from "node:fs/promises";
import path from "node:path";
import { LiveInvestigation } from "@/components/live/LiveInvestigation";
import type { BenchmarkReport } from "@/lib/live/events";

async function readBenchmark(): Promise<BenchmarkReport | null> {
  try {
    const raw = await readFile(
      path.join(process.cwd(), "src", "data", "benchmark.json"),
      "utf8",
    );
    const report = JSON.parse(raw) as Partial<BenchmarkReport>;
    if (
      typeof report.sequentialMs !== "number" ||
      typeof report.parallelMs !== "number" ||
      typeof report.containersUsed !== "number"
    ) {
      return null;
    }
    return report as BenchmarkReport;
  } catch {
    return null;
  }
}

export default async function Home() {
  const benchmark = await readBenchmark();
  return <LiveInvestigation benchmark={benchmark} />;
}
