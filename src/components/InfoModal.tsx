"use client";

import { useEffect, useRef } from "react";
import {
  Activity,
  BrainCircuit,
  CheckCircle2,
  ExternalLink,
  Gauge,
  ScanLine,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import type { InvestigationScenario } from "@/lib/types";
import { formatSeconds } from "@/lib/timeline";

export type ModalKind = "method" | "benchmark";

interface InfoModalProps {
  kind: ModalKind;
  scenario: InvestigationScenario;
  onClose: () => void;
}

const METHOD_STEPS = [
  {
    number: "01",
    icon: BrainCircuit,
    title: "Plan the investigation",
    copy: "A planning agent chooses how to search the scene. Water, wetland and vegetation stay in scope so flooded buildings and isolated properties are not screened out by assumption.",
  },
  {
    number: "02",
    icon: ScanLine,
    title: "Screen in parallel",
    copy: "The image becomes a 16 × 16 grid of 256 tiles. Modal dispatches waves of tiles to GPU workers, returning candidate damage signals and a confidence for every sector.",
  },
  {
    number: "03",
    icon: Sparkles,
    title: "Investigate uncertainty",
    copy: "The agent compares signal strength with confidence. When a high-impact sector is ambiguous, it requests an 8 × 8 nested scan of that original region and updates its assessment.",
  },
  {
    number: "04",
    icon: CheckCircle2,
    title: "Rank human review",
    copy: "FIRSTLIGHT returns three inspection zones, the visual evidence behind each one, residual uncertainty, and a concrete next step for a qualified human reviewer.",
  },
];

export function InfoModal({ kind, scenario, onClose }: InfoModalProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
  }, [kind]);

  const sequential = scenario.benchmark.sequentialMs;
  const parallel = scenario.benchmark.parallelMs;
  const speedup = sequential / parallel;
  const parallelWidth = Math.max(12, Math.min(100, (parallel / sequential) * 100));

  return (
    <div
      aria-labelledby="info-modal-title"
      aria-modal="true"
      className="modal-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      role="dialog"
    >
      <div className="info-modal">
        <div className="modal-topbar">
          <span className="modal-eyebrow">
            {kind === "method" ? (
              <BrainCircuit aria-hidden="true" size={14} />
            ) : (
              <Gauge aria-hidden="true" size={14} />
            )}
            {kind === "method" ? "Method & safeguards" : "Benchmark methodology"}
          </span>
          <button
            aria-label="Close dialog"
            className="modal-close"
            onClick={onClose}
            ref={closeRef}
            type="button"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </div>

        {kind === "method" ? (
          <div className="modal-content">
            <h2 id="info-modal-title">
              From pixels to priorities — with a human in the loop.
            </h2>
            <p className="modal-lede">
              FIRSTLIGHT is designed as decision support for emergency
              operations: fast enough to help triage, honest enough to show
              what it does not know.
            </p>

            <div className="method-steps">
              {METHOD_STEPS.map((step) => {
                const Icon = step.icon;
                return (
                  <article className="method-step" key={step.number}>
                    <div className="method-step-head">
                      <span className="method-icon" aria-hidden="true">
                        <Icon size={16} />
                      </span>
                      <span className="method-number">{step.number}</span>
                    </div>
                    <h3>{step.title}</h3>
                    <p>{step.copy}</p>
                  </article>
                );
              })}
            </div>

            <div className="modal-callout is-amber">
              <div className="callout-head">
                <ShieldCheck aria-hidden="true" size={16} />
                <strong>What is real — and what is simulated — in this demo</strong>
              </div>
              <p>
                <strong>Real:</strong> the NOAA NGS aerial capture, its
                provenance, and the visual features in the inspected sectors.{" "}
                <strong>Simulated:</strong> the agent narration, candidate
                scores, confidence values, GPU activity, and timing profile.
                This workspace has no Modal or Anthropic credentials
                configured, so the run is a pre-scripted demonstration — not
                live model inference and not a damage determination.
              </p>
            </div>

            <div className="modal-two-col">
              <section>
                <h3>Responsible by design</h3>
                <ul className="check-list">
                  <li>
                    Findings are phrased as candidates, never confirmed
                    damage.
                  </li>
                  <li>
                    No pre-event baseline is implied; cause and prior
                    structure remain unverified.
                  </li>
                  <li>
                    Water and vegetation are retained in the screening grid.
                  </li>
                  <li>
                    Emergency professionals keep responsibility for
                    deployment decisions.
                  </li>
                </ul>
              </section>
              <section>
                <h3>Production path</h3>
                <ul className="check-list">
                  <li>
                    Claude plans the search and chooses which uncertain
                    sectors to reinspect.
                  </li>
                  <li>
                    Modal runs the screening model on T4 GPUs; targeted crops
                    return through the same worker pool.
                  </li>
                  <li>
                    Every zone links back to imagery coordinates and evidence
                    for audit.
                  </li>
                  <li>
                    Real latency and cost replace the demo profile once the
                    live provider is connected.
                  </li>
                </ul>
              </section>
            </div>

            <p className="modal-source-line">
              {scenario.provenance.credit} · Flight 20220929a · Captured{" "}
              {scenario.provenance.capturedLabel} ·{" "}
              {scenario.provenance.location}
            </p>
          </div>
        ) : (
          <div className="modal-content">
            <h2 id="info-modal-title">Latency, measured honestly.</h2>
            <p className="modal-lede">
              A sub-ten-second target only matters if the whole investigation
              — including autonomous reinspection — is counted. The numbers
              on this screen are a demo profile; here is what we will
              measure instead.
            </p>

            <div className="modal-callout is-amber">
              <div className="callout-head">
                <Activity aria-hidden="true" size={16} />
                <strong>Current profile is illustrative, not a GPU benchmark</strong>
              </div>
              <p>{scenario.benchmark.note}</p>
            </div>

            <div className="benchmark-modal-card">
              <div className="benchmark-modal-rows">
                <div className="benchmark-modal-row">
                  <span className="benchmark-modal-label">Sequential profile</span>
                  <div className="benchmark-modal-bar is-sequential">
                    <i style={{ width: "100%" }} />
                  </div>
                  <strong>{formatSeconds(sequential)}</strong>
                </div>
                <div className="benchmark-modal-row">
                  <span className="benchmark-modal-label">Parallel profile</span>
                  <div className="benchmark-modal-bar is-parallel">
                    <i style={{ width: `${parallelWidth}%` }} />
                  </div>
                  <strong>{formatSeconds(parallel)}</strong>
                </div>
              </div>
              <div className="benchmark-modal-stats">
                <div>
                  <strong>{speedup.toFixed(1)}×</strong>
                  <span>projected speedup</span>
                </div>
                <div>
                  <strong>{scenario.benchmark.workers} × {scenario.benchmark.gpu}</strong>
                  <span>planned worker pool</span>
                </div>
                <div>
                  <strong>&lt; 10s</strong>
                  <span>engineering target</span>
                </div>
              </div>
            </div>

            <div className="modal-two-col">
              <section>
                <h3>How we will benchmark the live system</h3>
                <ol className="number-list">
                  <li>
                    Hold model, precision, batch size, and all 256 inputs
                    constant across sequential and parallel arms.
                  </li>
                  <li>
                    Warm the Modal pool, then report median and p95
                    wall-clock across at least 20 runs.
                  </li>
                  <li>
                    Measure cold starts separately: container boot, model
                    load, then inference.
                  </li>
                  <li>
                    Sweep 4 versus 8 T4 workers and record queueing,
                    reinspection, and data-transfer time.
                  </li>
                  <li>
                    Publish end-to-end latency alongside GPU-only cost; never
                    compare a warm parallel run with a cold sequential one.
                  </li>
                </ol>
              </section>
              <section>
                <h3>Cost sanity check</h3>
                <p className="modal-body-copy">
                  At Modal&apos;s published example price of $0.00015 per T4
                  GPU-second, four T4 GPUs for 30 seconds costs about{" "}
                  <strong>$0.018 in GPU time</strong>. CPU, memory, storage,
                  model loading, cold starts, and Claude tokens are
                  additional. Pricing and Starter-plan concurrency limits
                  should be rechecked in your workspace before a live run.
                </p>
                <a
                  className="modal-external-link"
                  href="https://modal.com/pricing"
                  rel="noreferrer"
                  target="_blank"
                >
                  Modal pricing
                  <ExternalLink aria-hidden="true" size={13} />
                </a>
                <p className="modal-fineprint">
                  Cold starts can dominate short jobs. The ten-second target
                  is an engineering goal, not a promise until measured on the
                  deployment hardware.
                </p>
              </section>
            </div>
          </div>
        )}

        <div className="modal-footer">
          <span>FIRSTLIGHT · Human-in-the-loop disaster intelligence</span>
          <button className="modal-done" onClick={onClose} type="button">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
