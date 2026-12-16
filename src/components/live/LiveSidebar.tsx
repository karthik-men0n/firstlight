"use client";

import {
  Check,
  Cpu,
  ExternalLink,
  MapPin,
  Play,
  RotateCcw,
  Satellite,
  Square,
} from "lucide-react";
import type { RunState, RunSummary } from "@/lib/live/state";
import type { Scene } from "@/lib/live/scene";

interface LiveSidebarProps {
  scene: Scene;
  run: RunState;
  summary: RunSummary;
  elapsedMs: number;
  onStart: () => void;
  onStop: () => void;
}

type StepStatus = "pending" | "active" | "done" | "skipped";

interface Step {
  id: string;
  label: string;
  detail: string;
  status: StepStatus;
}

function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

function shortId(id: string): string {
  if (!id || id === "unknown") return "T4";
  return id.replace(/[^a-zA-Z0-9]/g, "").slice(-5).toUpperCase() || "T4";
}

function buildSteps(run: RunState, summary: RunSummary): Step[] {
  const running = run.status === "running";
  const screened = run.assessment !== null || summary.screenTiles >= 256;
  const inspecting = summary.inspectJobs.length > 0;
  const inspected =
    inspecting && summary.inspectDone === summary.inspectJobs.length;
  const noInspection = run.assessment !== null && !inspecting;

  const plan: StepStatus =
    run.decisions.length > 0
      ? "done"
      : running && (run.connected || run.thinking)
        ? "active"
        : "pending";

  const screen: StepStatus = screened
    ? "done"
    : summary.screenJobs.length > 0
      ? "active"
      : "pending";

  const reinspect: StepStatus = inspected
    ? "done"
    : inspecting
      ? "active"
      : noInspection
        ? "skipped"
        : "pending";

  const prioritize: StepStatus = run.assessment
    ? "done"
    : running && screened && (inspected || noInspection)
      ? "active"
      : "pending";

  return [
    {
      id: "plan",
      label: "Claude sets the search strategy",
      detail:
        plan === "done"
          ? "The agent looked at the whole scene and chose what to search for"
          : plan === "active"
            ? "Reading the overview and choosing what to look for"
            : "Search labels come from the whole image, not a fixed list",
      status: plan,
    },
    {
      id: "screen",
      label: "Modal screens all 256 sectors",
      detail:
        summary.screenJobs.length > 0
          ? `${summary.screenDone}/${summary.screenJobs.length} batches returned · ${summary.screenTiles} tiles scored`
          : "8 batches × 32 sectors on T4 GPUs, up to four containers",
      status: screen,
    },
    {
      id: "reinspect",
      label: "Claude reinspects what it doubts",
      detail: inspecting
        ? `${summary.inspectDone}/${summary.inspectJobs.length} full-resolution inspections returned`
        : noInspection
          ? "No closer inspections were requested on this run"
          : "Up to four ambiguous sectors get full-resolution crops",
      status: reinspect,
    },
    {
      id: "prioritize",
      label: "Rank zones for human review",
      detail: run.assessment
        ? `${run.assessment.zones.length} zone${run.assessment.zones.length === 1 ? "" : "s"} proposed · ${run.assessment.dismissed.length} ruled out`
        : prioritize === "active"
          ? "Claude is weighing the evidence"
          : "A short, ordered list — never a damage verdict",
      status: prioritize,
    },
  ];
}

function StepIcon({ status, index }: { status: StepStatus; index: number }) {
  if (status === "done") return <Check size={13} strokeWidth={2.7} />;
  if (status === "active") return <span className="step-marker-pulse" />;
  if (status === "skipped") return <span className="step-marker-skip">–</span>;
  return <span className="step-marker-number">{index + 1}</span>;
}

export function LiveSidebar({
  scene,
  run,
  summary,
  elapsedMs,
  onStart,
  onStop,
}: LiveSidebarProps) {
  const running = run.status === "running";
  const complete = run.status === "done";
  const steps = buildSteps(run, summary);
  const doneCount = steps.filter((step) => step.status === "done").length;
  const containers = summary.containers;
  const activeCount = containers.length;

  const actionLabel = running
    ? "Stop investigation"
    : run.status === "idle"
      ? "Start live investigation"
      : "Run investigation again";

  const actionHint = running
    ? `Live run · ${seconds(elapsedMs)} elapsed`
    : complete
      ? `Completed in ${seconds(run.totalMs ?? elapsedMs)} · live run`
      : run.status === "error"
        ? "Try again · error details on the right"
        : "Live run · spends API credits";

  return (
    <aside className="mission-sidebar" aria-label="Mission brief and controls">
      <div className="sidebar-scroll">
        <section className="mission-block">
          <div className="eyebrow-row">
            <span className="eyebrow">Live investigation</span>
            <span className="id-chip">{scene.tile.slice(0, 8)}</span>
          </div>
          <h1>{scene.location.replace(", Florida", "")}</h1>
          <div className="mission-location">
            <MapPin aria-hidden="true" size={14} />
            <span>{scene.region ?? "Lee County, Florida"}</span>
          </div>
          <div className="mission-tags">
            <span className="storm-tag">
              <span className="storm-swirl" aria-hidden="true" />
              Hurricane Ian · 2022
            </span>
            <span className="post-tag">Post-landfall</span>
          </div>

          <dl className="mission-facts">
            <div>
              <dt>Imagery</dt>
              <dd>{scene.captured}</dd>
            </div>
            <div>
              <dt>Capture</dt>
              <dd>NOAA NGS aerial</dd>
            </div>
            <div>
              <dt>Resolution</dt>
              <dd>≈ {scene.metresPerPixel} m / px</dd>
            </div>
            <div>
              <dt>Grid</dt>
              <dd>16 × 16 · 256 sectors</dd>
            </div>
          </dl>

          <button
            className={`primary-action ${running ? "is-running" : ""} ${
              complete ? "is-complete" : ""
            }`}
            onClick={running ? onStop : onStart}
            type="button"
          >
            <span className="primary-action-icon" aria-hidden="true">
              {running ? (
                <Square fill="currentColor" size={13} />
              ) : complete ? (
                <RotateCcw size={17} />
              ) : (
                <Play fill="currentColor" size={17} />
              )}
            </span>
            <span className="primary-action-copy">
              <strong>{actionLabel}</strong>
              <small>{actionHint}</small>
            </span>
            {running ? <span className="action-pulse" aria-hidden="true" /> : null}
          </button>
        </section>

        <section className="sidebar-section">
          <div className="section-heading">
            <span className="eyebrow">Investigation flow</span>
            <span className="section-count">
              {doneCount}/{steps.length}
            </span>
          </div>
          <ol className="pipeline">
            {steps.map((step, index) => (
              <li className={`pipeline-step is-${step.status}`} key={step.id}>
                <span className="step-marker" aria-hidden="true">
                  <StepIcon index={index} status={step.status} />
                </span>
                <span className="step-copy">
                  <strong>{step.label}</strong>
                  <small>{step.detail}</small>
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section className="compute-card">
          <div className="compute-head">
            <span className="eyebrow">
              <Cpu aria-hidden="true" size={13} />
              Modal GPU fabric
            </span>
            <span className={`observed-chip ${activeCount ? "is-live" : ""}`}>
              {activeCount
                ? `${activeCount} container${activeCount === 1 ? "" : "s"} seen`
                : "Not started"}
            </span>
          </div>
          <div className="worker-grid" aria-label="Observed Modal GPU containers">
            {[0, 1, 2, 3].map((slot) => {
              const entry = containers[slot];
              const active = Boolean(entry) && running;
              return (
                <div
                  className={`worker-cell ${entry ? "has-worker" : ""} ${
                    active ? "is-active" : ""
                  }`}
                  key={slot}
                >
                  <div className="worker-top">
                    <span>{entry ? shortId(entry.worker.containerId) : `GPU 0${slot + 1}`}</span>
                    <i aria-hidden="true" />
                  </div>
                  <div className="worker-bars" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                    <span />
                  </div>
                  <div className="worker-meta">
                    {entry
                      ? `${entry.tiles}t · ${entry.jobs}j`
                      : "Waiting"}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="compute-stats">
            <div>
              <span>Tiles scored</span>
              <strong>
                {summary.screenTiles}
                <em>/256</em>
              </strong>
            </div>
            <div>
              <span>Inspections back</span>
              <strong>{summary.inspectDone}</strong>
            </div>
          </div>
          <p className="compute-foot">
            Up to four T4 containers; each handles one batch at a time. Only
            containers that actually returned work are shown here.
          </p>
        </section>

        <section className="source-card">
          <div className="source-head">
            <span className="source-icon" aria-hidden="true">
              <Satellite size={15} />
            </span>
            <div>
              <span className="eyebrow">Imagery source</span>
              <strong>{scene.credit}</strong>
            </div>
          </div>
          <p>
            NOAA Hurricane Ian aerial assessment imagery, collected {scene.captured}.
            One 4,707 px tile; public-domain U.S. federal imagery subject to
            attribution and any third-party terms.
          </p>
          <div className="source-links">
            <a
              href="https://oceanservice.noaa.gov/news/sep22/ngs-storm-imagery-ian.html"
              rel="noreferrer"
              target="_blank"
            >
              NOAA archive
              <ExternalLink aria-hidden="true" size={12} />
            </a>
            <a
              href="https://storms.ngs.noaa.gov/storms/ian/index.html"
              rel="noreferrer"
              target="_blank"
            >
              Imagery viewer
              <ExternalLink aria-hidden="true" size={12} />
            </a>
          </div>
        </section>
      </div>
    </aside>
  );
}
