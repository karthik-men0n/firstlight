"use client";

import {
  Check,
  Clock3,
  Cpu,
  ExternalLink,
  MapPin,
  Play,
  RotateCcw,
  Satellite,
  Square,
} from "lucide-react";
import type { InvestigationScenario } from "@/lib/types";
import {
  TIMELINE,
  formatSeconds,
  formatStopwatch,
  isRunning,
  stepStatesAt,
  type Phase,
  type StepId,
} from "@/lib/timeline";

interface MissionSidebarProps {
  scenario: InvestigationScenario;
  phase: Phase;
  elapsed: number;
  displayMs: number;
  finalElapsed: number | null;
  onStart: () => void;
  onStop: () => void;
}

const STEP_DETAIL: Record<StepId, string> = {
  plan: "Choose an investigation strategy",
  screen: "4 workers · 8 waves · 32 tiles each",
  reinspect: "8 × 8 nested scan of N7",
  prioritize: "Top 3 zones for human review",
};

function activeWorkerCount(phase: Phase, elapsed: number): number {
  if (phase === "planning") return 0;
  if (phase === "screening") return elapsed < TIMELINE.screeningEnd ? 4 : 1;
  if (phase === "reinspecting") {
    if (elapsed < TIMELINE.zoomScanStart) return 2;
    if (elapsed < TIMELINE.reinspectEnd) return 4;
    return 1;
  }
  if (phase === "finalizing") return 1;
  return 0;
}

function phaseLabel(phase: Phase): string {
  switch (phase) {
    case "planning":
      return "Planning";
    case "screening":
      return "Screening";
    case "reinspecting":
      return "Reinspecting";
    case "finalizing":
      return "Ranking";
    default:
      return "";
  }
}

export function MissionSidebar({
  scenario,
  phase,
  elapsed,
  displayMs,
  finalElapsed,
  onStart,
  onStop,
}: MissionSidebarProps) {
  const steps = stepStatesAt(phase);
  const running = isRunning(phase);
  const complete = phase === "complete";
  const activeWorkers = activeWorkerCount(phase, elapsed);
  const doneSteps = steps.filter((step) => step.status === "done").length;
  const completedMs = finalElapsed ?? displayMs;

  const actionLabel =
    phase === "idle"
      ? "Begin assessment"
      : running
        ? "Stop assessment"
        : complete
          ? "Run assessment again"
          : "Run assessment again";

  const actionHint =
    phase === "idle"
      ? "Space to start · target < 10s"
      : running
        ? `${phaseLabel(phase)} · ${formatStopwatch(displayMs)}`
        : complete
          ? `Completed in ${formatSeconds(completedMs)} · demo profile`
          : "Stopped · press Space or click to run";

  return (
    <aside className="mission-sidebar" aria-label="Mission brief and controls">
      <div className="sidebar-scroll">
        <section className="mission-block">
          <div className="eyebrow-row">
            <span className="eyebrow">Mission brief</span>
            <span className="id-chip">IAN-0929-A</span>
          </div>
          <h1>Sanibel Island</h1>
          <div className="mission-location">
            <MapPin aria-hidden="true" size={14} />
            <span>Lee County, Florida</span>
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
              <dd>29 Sep 2022</dd>
            </div>
            <div>
              <dt>Capture</dt>
              <dd>NOAA NGS aerial</dd>
            </div>
            <div>
              <dt>Scene</dt>
              <dd>Coastal neighborhood</dd>
            </div>
            <div>
              <dt>Target</dt>
              <dd>&lt; 10 seconds</dd>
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
                <Square fill="currentColor" size={14} />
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
            <span className="eyebrow">Investigation plan</span>
            <span className="section-count">
              {doneSteps}/{steps.length}
            </span>
          </div>
          <ol className="pipeline">
            {steps.map((step, index) => (
              <li
                className={`pipeline-step is-${step.status}`}
                key={step.id}
              >
                <span className="step-marker" aria-hidden="true">
                  {step.status === "done" ? (
                    <Check size={13} strokeWidth={2.7} />
                  ) : step.status === "active" ? (
                    <span className="step-marker-pulse" />
                  ) : (
                    <span className="step-marker-number">{index + 1}</span>
                  )}
                </span>
                <span className="step-copy">
                  <strong>{step.label}</strong>
                  <small>
                    {step.id === "reinspect" && phase === "reinspecting"
                      ? `${scenario.reinspection.sectorId} · 64 sub-tiles · ${
                          elapsed >= TIMELINE.reinspectEnd
                            ? "confirmed"
                            : "in progress"
                        }`
                      : STEP_DETAIL[step.id]}
                  </small>
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section className="compute-card">
          <div className="compute-head">
            <span className="eyebrow">
              <Cpu aria-hidden="true" size={13} />
              Compute profile
            </span>
            <span className="demo-chip">Demo</span>
          </div>
          <div className="worker-grid" aria-label="Planned GPU worker activity">
            {[0, 1, 2, 3].map((worker) => {
              const active = worker < activeWorkers;
              return (
                <div
                  className={`worker-cell ${active ? "is-active" : ""}`}
                  key={worker}
                >
                  <div className="worker-top">
                    <span>GPU {String(worker + 1).padStart(2, "0")}</span>
                    <i aria-hidden="true" />
                  </div>
                  <div className="worker-bars" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="compute-stats">
            <div>
              <span>Topology</span>
              <strong>4 × {scenario.benchmark.gpu} GPU</strong>
            </div>
            <div>
              <span>Workload</span>
              <strong>256 + 64 tiles</strong>
            </div>
          </div>
          <p className="compute-foot">
            Planned Modal topology. Activity shown here is part of the local
            demo choreography.
          </p>
        </section>

        <section className="source-card">
          <div className="source-head">
            <span className="source-icon" aria-hidden="true">
              <Satellite size={15} />
            </span>
            <div>
              <span className="eyebrow">Imagery source</span>
              <strong>NOAA National Geodetic Survey</strong>
            </div>
          </div>
          <p>
            Hurricane Ian aerial assessment imagery, collected 29 Sep 2022.
            Public-domain U.S. federal imagery; verify attribution and reuse terms.
          </p>
          <div className="source-links">
            <a
              href={scenario.provenance.sourceUrl}
              rel="noreferrer"
              target="_blank"
            >
              NOAA archive
              <ExternalLink aria-hidden="true" size={12} />
            </a>
            <a
              href={scenario.provenance.viewerUrl}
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
