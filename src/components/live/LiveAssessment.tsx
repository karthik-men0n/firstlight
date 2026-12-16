"use client";

import {
  ArrowUpRight,
  BrainCircuit,
  CheckCircle2,
  ChevronRight,
  ListChecks,
  Microscope,
  Radar,
  ShieldAlert,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import type { Assessment, BenchmarkReport, LiveEvent } from "@/lib/live/events";
import type { RunState, RunSummary } from "@/lib/live/state";
import { zoneColor } from "@/lib/visuals";

interface LiveAssessmentProps {
  run: RunState;
  summary: RunSummary;
  elapsedMs: number;
  benchmark: BenchmarkReport | null;
  onOpenMethod: () => void;
  onOpenBenchmark: () => void;
}

type Decision = Extract<LiveEvent, { type: "decision" }>;

const TOOL_META: Record<string, { label: string; icon: typeof BrainCircuit }> = {
  screen_scene: { label: "Plan the search", icon: BrainCircuit },
  inspect_sectors: { label: "Request reinspection", icon: Microscope },
  submit_assessment: { label: "Submit assessment", icon: ListChecks },
};

function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

function percent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function confidenceLabel(value: Assessment["zones"][number]["confidence"]): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function milestoneProgress(run: RunState, summary: RunSummary): number {
  if (run.status === "done") return 100;
  if (run.assessment) return 96;
  if (summary.screenTiles >= 256) {
    const inspectionFraction =
      summary.inspectJobs.length > 0
        ? summary.inspectDone / summary.inspectJobs.length
        : 0;
    return Math.round(72 + inspectionFraction * 18);
  }
  if (summary.screenJobs.length > 0) {
    return Math.round(12 + (summary.screenTiles / 256) * 60);
  }
  if (run.thinking) return 7;
  if (run.connected) return 4;
  return 2;
}

function EmptyState({
  onOpenMethod,
}: {
  onOpenMethod: () => void;
}) {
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
        <span className="radar-tag tag-one">16 × 16 grid</span>
        <span className="radar-tag tag-two">256 sectors</span>
      </div>
      <h3>See the whole scene. Look closer where it matters.</h3>
      <p className="assessment-lede">
        Claude chooses what to search for. Modal scores every sector. Then
        Claude inspects the ones it is not sure about.
      </p>
      <ul className="capability-list">
        <li>
          <span className="capability-icon">
            <BrainCircuit aria-hidden="true" size={15} />
          </span>
          <div>
            <strong>Claude decides</strong>
            <span>Search labels and reinspection choices come from the image itself.</span>
          </div>
        </li>
        <li>
          <span className="capability-icon">
            <Radar aria-hidden="true" size={15} />
          </span>
          <div>
            <strong>Modal scores every sector</strong>
            <span>CLIP on T4 GPUs ranks all 256 tiles for a closer look.</span>
          </div>
        </li>
        <li>
          <span className="capability-icon">
            <CheckCircle2 aria-hidden="true" size={15} />
          </span>
          <div>
            <strong>Evidence and doubt come back</strong>
            <span>Up to three review zones, plus what the agent ruled out.</span>
          </div>
        </li>
      </ul>
      <button className="text-link" onClick={onOpenMethod} type="button">
        How it works &amp; limits
        <ArrowUpRight aria-hidden="true" size={14} />
      </button>
      <p className="empty-footnote">
        Live inference spends Modal and Claude credit. Scores rank sectors;
        they are not damage probabilities.
      </p>
    </div>
  );
}

function AgentTrace({
  decisions,
  thinking,
  running,
}: {
  decisions: Decision[];
  thinking: boolean;
  running: boolean;
}) {
  return (
    <div className="trace-block">
      <div className="trace-head">
        <span className="eyebrow">Agent trace</span>
        {running ? (
          <span className="trace-live">
            <span className="live-dot is-amber" />
            live
          </span>
        ) : null}
      </div>
      {decisions.length === 0 && !thinking ? (
        <p className="trace-placeholder">
          Claude&apos;s decisions will appear here as the run unfolds.
        </p>
      ) : (
        <ol className="agent-log">
          {decisions.map((decision, index) => {
            const meta = TOOL_META[decision.tool] ?? {
              label: decision.tool.replaceAll("_", " "),
              icon: Sparkles,
            };
            const Icon = meta.icon;
            return (
              <li className={`log-entry tool-${decision.tool}`} key={`${decision.tool}-${index}`}>
                <span className="log-index">{String(index + 1).padStart(2, "0")}</span>
                <span className="log-icon" aria-hidden="true">
                  <Icon size={14} />
                </span>
                <div className="log-copy">
                  <span className="log-tool">{meta.label}</span>
                  <p>{decision.reason}</p>
                  {decision.detail ? <small>{decision.detail}</small> : null}
                </div>
              </li>
            );
          })}
          {thinking ? (
            <li className="log-entry is-thinking">
              <span className="log-index">··</span>
              <span className="log-icon" aria-hidden="true">
                <Sparkles size={14} />
              </span>
              <div className="log-copy">
                <span className="log-tool">Claude is thinking</span>
                <span className="thinking-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              </div>
            </li>
          ) : null}
        </ol>
      )}
    </div>
  );
}

function Crops({
  inspections,
}: {
  inspections: RunState["inspections"];
}) {
  if (!inspections.length) return null;
  return (
    <div className="crops-block">
      <div className="trace-head">
        <span className="eyebrow">Full-resolution inspections</span>
        <span className="section-count">{inspections.length} returned</span>
      </div>
      <div className="crops">
        {inspections.map((item) => (
          <figure key={item.sector}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              alt={`Full-resolution crop of sector ${item.sector}`}
              src={`data:image/jpeg;base64,${item.image}`}
            />
            <figcaption>
              <div>
                <strong>{item.sector}</strong>
                <span>{item.label}</span>
              </div>
              <div className="crop-scores">
                <span>overview {percent(item.before)}</span>
                <ChevronRight aria-hidden="true" size={11} />
                <span>peak sub-tile {percent(item.after)}</span>
              </div>
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}

function CompleteState({
  run,
  summary,
  benchmark,
  onOpenBenchmark,
}: {
  run: RunState;
  summary: RunSummary;
  benchmark: BenchmarkReport | null;
  onOpenBenchmark: () => void;
}) {
  const assessment = run.assessment;
  const wallMs = run.totalMs ?? 0;
  const zoneCount = assessment?.zones.length ?? 0;
  const speedup =
    benchmark && benchmark.parallelMs > 0
      ? benchmark.sequentialMs / benchmark.parallelMs
      : null;
  const parallelObserved = (benchmark?.containersUsed ?? 0) > 1;

  return (
    <div className="assessment-complete">
      <div className="complete-summary">
        <div>
          <strong>{seconds(wallMs)}</strong>
          <span>end-to-end wall clock</span>
        </div>
        <div>
          <strong>
            {summary.screenTiles}
            {summary.inspectionTiles ? ` + ${summary.inspectionTiles}` : ""}
          </strong>
          <span>screen + reinspection tiles</span>
        </div>
        <div>
          <strong>{summary.containers.length}</strong>
          <span>GPU container{summary.containers.length === 1 ? "" : "s"} used</span>
        </div>
      </div>

      {assessment ? (
        <p className="assessment-summary">{assessment.summary}</p>
      ) : null}

      <div className="zones-heading">
        <div>
          <span className="eyebrow">Prioritized human review</span>
          <p>
            {zoneCount
              ? "Candidate zones, in the order Claude recommends checking them."
              : "No sector met the bar for a recommended check on this run."}
          </p>
        </div>
        <span className="candidate-chip">Candidates</span>
      </div>

      {assessment?.zones.length ? (
        <div className="zone-list">
          {assessment.zones.map((zone, index) => (
            <article
              className="zone-card"
              key={`${zone.sector}-${index}`}
              style={{ ["--zone-color" as string]: zoneColor(index) }}
            >
              <div className="zone-card-main">
                <span className="zone-letter">{index + 1}</span>
                <div className="zone-card-copy">
                  <div className="zone-meta">
                    <span>Priority {String(index + 1).padStart(2, "0")}</span>
                    <i aria-hidden="true" />
                    <span>Sector {zone.sector}</span>
                    <span className="zone-confidence">
                      {confidenceLabel(zone.confidence)} confidence
                    </span>
                  </div>
                  <h3>{zone.finding}</h3>
                </div>
              </div>
              <p className="zone-evidence">{zone.evidence}</p>
              <div className="zone-action">
                <ArrowUpRight aria-hidden="true" size={13} />
                <span>
                  <small>What to check</small>
                  {zone.action}
                </span>
              </div>
            </article>
          ))}
        </div>
      ) : null}

      {assessment?.dismissed.length ? (
        <div className="dismissed-block">
          <div className="trace-head">
            <span className="eyebrow">Ruled out after a closer look</span>
            <span className="section-count">{assessment.dismissed.length}</span>
          </div>
          <ul className="dismissed-list">
            {assessment.dismissed.map((item) => (
              <li key={item.sector}>
                <span className="dismissed-sector">{item.sector}</span>
                <span>{item.reason}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <AgentTrace decisions={run.decisions} running={false} thinking={false} />

      <Crops inspections={run.inspections} />

      <button className="benchmark-card" onClick={onOpenBenchmark} type="button">
        <div className="benchmark-head">
          <span className="eyebrow">
            <ListChecks aria-hidden="true" size={13} />
            Modal GPU benchmark
          </span>
          <span className={`observed-chip ${benchmark ? "is-live" : ""}`}>
            {benchmark ? "Measured" : "Not run yet"}
          </span>
        </div>
        {benchmark ? (
          <>
            <div className="benchmark-figures">
              <div>
                <strong>{seconds(benchmark.parallelMs)}</strong>
                <span>parallel · {benchmark.containersUsed} container{benchmark.containersUsed === 1 ? "" : "s"}</span>
              </div>
              <div>
                <strong>{seconds(benchmark.sequentialMs)}</strong>
                <span>sequential · 1 at a time</span>
              </div>
              <div>
                <strong>{speedup && parallelObserved ? `${speedup.toFixed(1)}×` : "—"}</strong>
                <span>{speedup && parallelObserved ? "measured speed-up" : "no parallel speed-up"}</span>
              </div>
            </div>
            <div className="benchmark-foot">
              <span>
                Median of {benchmark.runs} warm runs · {benchmark.tiles} tiles · {benchmark.gpu}
              </span>
              <span className="benchmark-link">
                Method
                <ChevronRight aria-hidden="true" size={13} />
              </span>
            </div>
          </>
        ) : (
          <p className="benchmark-empty">
            Run the Modal benchmark to measure sequential versus parallel screening.
          </p>
        )}
      </button>

      <p className="panel-disclaimer">
        <ShieldAlert aria-hidden="true" size={13} />
        <span>
          Scores only rank sectors for a closer look; they are not damage
          probabilities. Findings are candidates and need human verification.
        </span>
      </p>
    </div>
  );
}

export function LiveAssessment({
  run,
  summary,
  elapsedMs,
  benchmark,
  onOpenMethod,
  onOpenBenchmark,
}: LiveAssessmentProps) {
  const running = run.status === "running";
  const idle = run.status === "idle";
  const done = run.status === "done";
  const error = run.status === "error";

  const heading = idle
    ? "Awaiting live run"
    : running
      ? run.assessment
        ? "Finishing assessment"
        : "Investigating scene"
      : done
        ? `${run.assessment?.zones.length ?? 0} review zone${run.assessment?.zones.length === 1 ? "" : "s"} proposed`
        : "Run interrupted";
  const chipLabel = idle ? "Ready" : running ? "Live" : done ? "Review ready" : "Error";
  const chipClass = idle ? "is-idle" : running ? "is-live" : done ? "is-complete" : "is-error";

  const progress = milestoneProgress(run, summary);
  const waiting = summary.waiting;

  return (
    <aside className="assessment-panel" aria-label="Live assessment findings">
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
        {error && run.error ? (
          <div className="live-error" role="alert">
            <TriangleAlert aria-hidden="true" size={16} />
            <div>
              <strong>The live run could not finish</strong>
              <p>{run.error}</p>
            </div>
          </div>
        ) : null}

        {idle ? <EmptyState onOpenMethod={onOpenMethod} /> : null}

        {running ? (
          <div className="assessment-running">
            <div className="live-summary">
              <div className="live-summary-top">
                <div>
                  <span className="live-kicker">
                    <span className="live-dot is-amber" />
                    {run.assessment ? "Writing up" : run.connected ? "Connected" : "Starting"}
                  </span>
                  <strong>
                    {!run.connected
                      ? "Opening a private connection to the Modal worker"
                      : run.assessment
                        ? "Claude is turning the evidence into review zones"
                        : run.thinking
                          ? "Claude is weighing what it has seen"
                          : summary.inspectJobs.length > 0
                            ? "Full-resolution crops are coming back from Modal"
                            : "Claude is choosing what to look for first"}
                  </strong>
                </div>
                <span className="progress-value">{progress}%</span>
              </div>
              <div
                aria-label={`Investigation milestones ${progress} percent complete`}
                aria-valuemax={100}
                aria-valuemin={0}
                aria-valuenow={progress}
                className="progress-track"
                role="progressbar"
              >
                <span style={{ width: `${progress}%` }} />
              </div>
              <div className="live-metrics">
                <div>
                  <span>Tiles scored</span>
                  <strong>
                    {summary.screenTiles}
                    <em>/256</em>
                  </strong>
                </div>
                <div>
                  <span>GPU containers</span>
                  <strong>{summary.containers.length || "—"}</strong>
                </div>
                <div>
                  <span>Crops returned</span>
                  <strong>{run.inspections.length || "—"}</strong>
                </div>
              </div>
              {waiting > 0 ? (
                <p className="waiting-note">
                  {waiting} Modal job{waiting === 1 ? "" : "s"} still waiting for a
                  container
                </p>
              ) : null}
            </div>

            <AgentTrace
              decisions={run.decisions}
              running={running}
              thinking={run.thinking}
            />
            <Crops inspections={run.inspections} />
            <p className="trace-footnote">
              Live run · timer measures real end-to-end wall clock, including
              Claude reasoning and Modal cold starts.
            </p>
          </div>
        ) : null}

        {done ? (
          <CompleteState
            benchmark={benchmark}
            onOpenBenchmark={onOpenBenchmark}
            run={run}
            summary={summary}
          />
        ) : null}

        {error ? (
          <>
            {run.decisions.length ? (
              <AgentTrace
                decisions={run.decisions}
                running={false}
                thinking={false}
              />
            ) : null}
            <Crops inspections={run.inspections} />
            <p className="trace-footnote">
              Nothing from an interrupted run is saved. Partial work is shown
              here only for debugging.
            </p>
          </>
        ) : null}
      </div>
    </aside>
  );
}
