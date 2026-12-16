"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  Activity,
  ArrowUpRight,
  BrainCircuit,
  CheckCircle2,
  ChevronRight,
  Flag,
  ListChecks,
  Radar,
  ScanLine,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import type {
  InvestigationScenario,
  Sector,
  Zone,
} from "@/lib/types";
import {
  SCREENING_TILE_STEP,
  SCREENING_WAVE_STEP,
  TIMELINE,
  formatSeconds,
  type Phase,
} from "@/lib/timeline";
import { severityColor, severityLabel } from "@/lib/visuals";

interface AssessmentPanelProps {
  scenario: InvestigationScenario;
  phase: Phase;
  elapsed: number;
  finalElapsed: number | null;
  selectedZone: Zone["id"] | null;
  onSelectZone: (id: Zone["id"] | null) => void;
  onOpenBenchmark: () => void;
  onOpenMethod: () => void;
}

type LogKind = "plan" | "screen" | "flag" | "decision" | "evidence" | "rank";

interface LogEntry {
  at: number;
  kind: LogKind;
  title: string;
  detail: string;
}

const LOG_ICONS: Record<LogKind, typeof BrainCircuit> = {
  plan: BrainCircuit,
  screen: ScanLine,
  flag: Flag,
  decision: Sparkles,
  evidence: CheckCircle2,
  rank: ListChecks,
};

function buildLog(scenario: InvestigationScenario): LogEntry[] {
  const sector = scenario.reinspection.sectorId;
  const before = Math.round(scenario.reinspection.confidenceBefore * 100);
  const after = Math.round(scenario.reinspection.confidenceAfter * 100);
  return [
    {
      at: 80,
      kind: "plan",
      title: "Strategy selected",
      detail:
        "Divide the scene into 16 × 16 sectors. Keep water and vegetation in scope.",
    },
    {
      at: TIMELINE.screeningStart + 40,
      kind: "screen",
      title: "Parallel screening launched",
      detail: "256 tiles dispatched to 4 T4 workers across 8 waves.",
    },
    {
      at: 1530,
      kind: "screen",
      title: "Signals returning",
      detail: "Wave 4 of 8 · bright material emerging in the eastern blocks.",
    },
    {
      at: TIMELINE.screeningEnd - 30,
      kind: "flag",
      title: "4 ambiguous sectors flagged",
      detail:
        "N7 · K6 · M6 · O7 — confidence is low relative to signal strength.",
    },
    {
      at: TIMELINE.reinspectStart + 20,
      kind: "decision",
      title: `Autonomous reinspection: ${sector}`,
      detail: `Highest expected information gain. ${before}% confident · 8 × 8 nested scan requested.`,
    },
    {
      at: TIMELINE.zoomScanStart + 240,
      kind: "screen",
      title: "Nested scan running",
      detail: "64 sub-tiles · signal concentrating along the slab edge.",
    },
    {
      at: TIMELINE.reinspectEnd,
      kind: "evidence",
      title: "Evidence updated",
      detail: `${scenario.reinspection.refinedFinding}. Confidence ${before}% → ${after}%.`,
    },
    {
      at: TIMELINE.zoomOutStart + 30,
      kind: "rank",
      title: "Inspection priorities ranked",
      detail: "3 zones ordered for human review. Residual uncertainty retained.",
    },
  ];
}

function sectorRevealAt(sector: Sector): number {
  return (
    TIMELINE.screeningStart +
    sector.wave * SCREENING_WAVE_STEP +
    sector.withinWave * SCREENING_TILE_STEP
  );
}

function phaseStatus(phase: Phase): { label: string; detail: string } {
  if (phase === "planning") return { label: "Planning", detail: "Defining the search strategy" };
  if (phase === "screening")
    return { label: "Screening", detail: "Parallel visual inference across the scene" };
  if (phase === "reinspecting")
    return { label: "Reinspecting", detail: "Following up the agent's own uncertainty" };
  if (phase === "finalizing")
    return { label: "Ranking", detail: "Turning evidence into review priorities" };
  return { label: "Ready", detail: "Awaiting tasking" };
}

function EmptyState({ onOpenMethod }: { onOpenMethod: () => void }) {
  return (
    <div className="assessment-empty">
      <div className="radar-empty" aria-hidden="true">
        <span className="radar-ring ring-one" />
        <span className="radar-ring ring-two" />
        <span className="radar-ring ring-three" />
        <span className="radar-sweep" />
        <span className="radar-axis axis-x" />
        <span className="radar-axis axis-y" />
        <span className="radar-core" />
        <span className="radar-tag tag-one">16 × 16</span>
        <span className="radar-tag tag-two">256 sectors</span>
      </div>
      <h3>Every scene starts with a question.</h3>
      <p className="assessment-lede">
        FIRSTLIGHT screens the whole area first, then spends extra compute
        where the evidence is unclear.
      </p>
      <ul className="capability-list">
        <li>
          <span className="capability-icon">
            <Radar aria-hidden="true" size={15} />
          </span>
          <div>
            <strong>Whole-scene screening</strong>
            <span>Nothing is discarded for being water or vegetation.</span>
          </div>
        </li>
        <li>
          <span className="capability-icon">
            <Sparkles aria-hidden="true" size={15} />
          </span>
          <div>
            <strong>Autonomous reinspection</strong>
            <span>Ambiguous sectors earn a closer look, not a guess.</span>
          </div>
        </li>
        <li>
          <span className="capability-icon">
            <CheckCircle2 aria-hidden="true" size={15} />
          </span>
          <div>
            <strong>Human review first</strong>
            <span>Every output is a candidate finding with a next step.</span>
          </div>
        </li>
      </ul>
      <button className="text-link" onClick={onOpenMethod} type="button">
        How the investigation works
        <ArrowUpRight aria-hidden="true" size={14} />
      </button>
      <p className="empty-footnote">
        Demo mode uses a pre-scripted analysis profile over real NOAA imagery.
      </p>
    </div>
  );
}

function RunningState({
  scenario,
  phase,
  elapsed,
}: {
  scenario: InvestigationScenario;
  phase: Phase;
  elapsed: number;
}) {
  const logRef = useRef<HTMLOListElement>(null);
  const logs = useMemo(() => buildLog(scenario), [scenario]);
  const visibleLogs = logs.filter((entry) => elapsed >= entry.at);
  const tilesScreened = scenario.sectors.filter(
    (sector) => elapsed >= sectorRevealAt(sector),
  ).length;
  const status = phaseStatus(phase);
  const progress = Math.min(100, (elapsed / TIMELINE.complete) * 100);
  const before = Math.round(scenario.reinspection.confidenceBefore * 100);
  const after = Math.round(scenario.reinspection.confidenceAfter * 100);
  const delta =
    elapsed >= TIMELINE.reinspectEnd ? after - before : null;

  useEffect(() => {
    const node = logRef.current;
    if (!node) return;
    node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
  }, [visibleLogs.length]);

  return (
    <div className="assessment-running">
      <div className="live-summary">
        <div className="live-summary-top">
          <div>
            <span className="live-kicker">
              <span className="live-dot is-amber" />
              {status.label}
            </span>
            <strong>{status.detail}</strong>
          </div>
          <span className="progress-value">{Math.round(progress)}%</span>
        </div>
        <div
          aria-label={`Assessment ${Math.round(progress)} percent complete`}
          aria-valuemax={100}
          aria-valuemin={0}
          aria-valuenow={Math.round(progress)}
          className="progress-track"
          role="progressbar"
        >
          <span style={{ width: `${progress}%` }} />
        </div>
        <div className="live-metrics">
          <div>
            <span>Tiles screened</span>
            <strong>
              {tilesScreened}
              <em>/256</em>
            </strong>
          </div>
          <div>
            <span>Ambiguous</span>
            <strong>{elapsed >= TIMELINE.screeningEnd - 30 ? 4 : "—"}</strong>
          </div>
          <div>
            <span>Confidence Δ</span>
            <strong className={delta !== null ? "is-positive" : ""}>
              {delta !== null ? `+${delta} pts` : "—"}
            </strong>
          </div>
        </div>
      </div>

      <div className="trace-head">
        <span className="eyebrow">Agent trace</span>
        <span className="trace-live">
          <span className="live-dot is-amber" />
          live
        </span>
      </div>
      <ol className="agent-log" ref={logRef}>
        {visibleLogs.map((entry, index) => {
          const Icon = LOG_ICONS[entry.kind];
          const latest = index === visibleLogs.length - 1;
          return (
            <li
              className={`log-entry kind-${entry.kind} ${latest ? "is-latest" : ""}`}
              key={`${entry.kind}-${entry.at}`}
            >
              <span className="log-icon" aria-hidden="true">
                <Icon size={14} />
              </span>
              <div className="log-copy">
                <div className="log-title-row">
                  <strong>{entry.title}</strong>
                  <time>+{formatSeconds(entry.at, 1)}</time>
                </div>
                <p>{entry.detail}</p>
              </div>
            </li>
          );
        })}
      </ol>
      <p className="trace-footnote">
        Simulated agent trace · real NOAA imagery · findings require human
        verification.
      </p>
    </div>
  );
}

function CompleteState({
  scenario,
  finalElapsed,
  selectedZone,
  onSelectZone,
  onOpenBenchmark,
}: {
  scenario: InvestigationScenario;
  finalElapsed: number | null;
  selectedZone: Zone["id"] | null;
  onSelectZone: (id: Zone["id"] | null) => void;
  onOpenBenchmark: () => void;
}) {
  const wallMs = finalElapsed ?? scenario.benchmark.parallelMs;
  const speedup = scenario.benchmark.sequentialMs / scenario.benchmark.parallelMs;
  const before = Math.round(scenario.reinspection.confidenceBefore * 100);
  const after = Math.round(scenario.reinspection.confidenceAfter * 100);
  const parallelWidth = Math.max(
    12,
    Math.min(100, (scenario.benchmark.parallelMs / scenario.benchmark.sequentialMs) * 100),
  );

  return (
    <div className="assessment-complete">
      <div className="complete-summary">
        <div>
          <strong>{formatSeconds(wallMs)}</strong>
          <span>wall clock · demo run</span>
        </div>
        <div>
          <strong>256 + 64</strong>
          <span>tiles evaluated</span>
        </div>
        <div>
          <strong>3</strong>
          <span>zones to review</span>
        </div>
      </div>

      <div className="zones-heading">
        <div>
          <span className="eyebrow">Prioritized inspection zones</span>
          <p>Select a zone to locate it on the map.</p>
        </div>
        <span className="candidate-chip">Candidates</span>
      </div>

      <div className="zone-list">
        {scenario.zones.map((zone) => {
          const selected = selectedZone === zone.id;
          const color = severityColor(zone.severity);
          return (
            <button
              aria-expanded={selected}
              aria-pressed={selected}
              className={`zone-card ${selected ? "is-selected" : ""}`}
              key={zone.id}
              onClick={() => onSelectZone(selected ? null : zone.id)}
              style={{ ["--zone-color" as string]: color }}
              type="button"
            >
              <div className="zone-card-main">
                <span className="zone-letter">{zone.id}</span>
                <div className="zone-card-copy">
                  <div className="zone-meta">
                    <span>Priority {String(zone.priority).padStart(2, "0")}</span>
                    <i aria-hidden="true" />
                    <span>Sector {zone.sectorId}</span>
                    <span className="zone-severity">{severityLabel(zone.severity)}</span>
                  </div>
                  <h3>{zone.finding}</h3>
                </div>
                <span className="zone-chevron" aria-hidden="true">
                  <ChevronRight size={16} />
                </span>
              </div>
              <p className="zone-evidence">{zone.evidence}</p>
              {selected && zone.id === "A" ? (
                <div className="zone-expanded">
                  <span>Reinspection evidence</span>
                  <p>{scenario.reinspection.evidence}</p>
                  <p className="zone-residual">
                    <ShieldAlert aria-hidden="true" size={12} />
                    {scenario.reinspection.residualUncertainty}
                  </p>
                </div>
              ) : null}
              {selected && zone.id !== "A" ? (
                <div className="zone-expanded">
                  <span>Review note</span>
                  <p>
                    This is a preliminary candidate signal, not a confirmed
                    damage assessment. Compare against pre-event imagery or a
                    field report before tasking.
                  </p>
                </div>
              ) : null}
              <div className="zone-card-foot">
                <span className="zone-action">
                  <ArrowUpRight aria-hidden="true" size={13} />
                  {zone.action}
                </span>
                <span className="zone-confidence">
                  {Math.round(zone.confidence * 100)}%
                  <small>confidence</small>
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <button
        aria-pressed={selectedZone === "A"}
        className={`reinspection-card ${selectedZone === "A" ? "is-selected" : ""}`}
        onClick={() => onSelectZone(selectedZone === "A" ? null : "A")}
        type="button"
      >
        <span className="reinspection-icon" aria-hidden="true">
          <Sparkles size={16} />
        </span>
        <span className="reinspection-copy">
          <span className="eyebrow">Autonomous reinspection · {scenario.reinspection.sectorId}</span>
          <strong>{scenario.reinspection.refinedFinding}</strong>
          <small>
            Resolved a bare-pad ambiguity · confidence {before}% → {after}%
          </small>
        </span>
        <span className="confidence-delta">+{after - before} pts</span>
      </button>

      <button className="benchmark-card" onClick={onOpenBenchmark} type="button">
        <div className="benchmark-head">
          <span className="eyebrow">
            <Activity aria-hidden="true" size={13} />
            Latency profile
          </span>
          <span className="demo-chip">Demo</span>
        </div>
        <div className="benchmark-rows" aria-hidden="true">
          <div className="benchmark-row">
            <span>Sequential</span>
            <div className="benchmark-bar is-sequential">
              <i style={{ width: "100%" }} />
            </div>
            <strong>{formatSeconds(scenario.benchmark.sequentialMs)}</strong>
          </div>
          <div className="benchmark-row">
            <span>Parallel</span>
            <div className="benchmark-bar is-parallel">
              <i style={{ width: `${parallelWidth}%` }} />
            </div>
            <strong>{formatSeconds(scenario.benchmark.parallelMs)}</strong>
          </div>
        </div>
        <div className="benchmark-foot">
          <span>
            <strong>{speedup.toFixed(1)}×</strong> projected speedup · 4 workers
          </span>
          <span className="benchmark-link">
            Method
            <ChevronRight aria-hidden="true" size={13} />
          </span>
        </div>
        <p className="benchmark-note">
          Illustrative demo profile — not a GPU hardware measurement.
        </p>
      </button>

      <p className="panel-disclaimer">
        <ShieldAlert aria-hidden="true" size={13} />
        <span>
          Candidate findings only. Qualified human reviewers retain
          responsibility for deployment decisions.
        </span>
      </p>
    </div>
  );
}

export function AssessmentPanel({
  scenario,
  phase,
  elapsed,
  finalElapsed,
  selectedZone,
  onSelectZone,
  onOpenBenchmark,
  onOpenMethod,
}: AssessmentPanelProps) {
  const complete = phase === "complete";
  const idle = phase === "idle" || phase === "stopped";
  const heading = idle
    ? "Awaiting tasking"
    : complete
      ? "3 priorities identified"
      : "Investigating scene";
  const chipLabel = idle ? "Ready" : complete ? "Review ready" : "Live";
  const chipClass = idle
    ? "is-idle"
    : complete
      ? "is-complete"
      : "is-live";

  return (
    <aside className="assessment-panel" aria-label="Assessment findings">
      <header className="assessment-head">
        <div>
          <span className="eyebrow">Assessment</span>
          <h2>{heading}</h2>
        </div>
        <span className={`status-chip ${chipClass}`}>
          <i aria-hidden="true" />
          {chipLabel}
        </span>
      </header>
      <div className="assessment-body">
        {idle ? <EmptyState onOpenMethod={onOpenMethod} /> : null}
        {!idle && !complete ? (
          <RunningState elapsed={elapsed} phase={phase} scenario={scenario} />
        ) : null}
        {complete ? (
          <CompleteState
            finalElapsed={finalElapsed}
            onOpenBenchmark={onOpenBenchmark}
            onSelectZone={onSelectZone}
            scenario={scenario}
            selectedZone={selectedZone}
          />
        ) : null}
      </div>
    </aside>
  );
}
