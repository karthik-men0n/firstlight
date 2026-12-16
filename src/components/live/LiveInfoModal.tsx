"use client";

import { useEffect, useRef } from "react";
import {
  Activity,
  BrainCircuit,
  CheckCircle2,
  ExternalLink,
  Gauge,
  Microscope,
  ScanLine,
  ShieldCheck,
  X,
} from "lucide-react";
import type { BenchmarkReport } from "@/lib/live/events";

export type ModalKind = "method" | "benchmark";

interface LiveInfoModalProps {
  kind: ModalKind;
  benchmark: BenchmarkReport | null;
  onClose: () => void;
}

const STEPS = [
  {
    number: "01",
    icon: BrainCircuit,
    title: "Claude plans the search",
    copy: "Claude sees the whole NOAA image with sector labels, then chooses what possible damage to look for and which harmless look-alikes to contrast against.",
  },
  {
    number: "02",
    icon: ScanLine,
    title: "Modal screens every sector",
    copy: "The scene becomes 256 sectors, sent as 8 batches of 32 to CLIP ViT-L/14 on T4 GPUs. Every sector is scored; nothing is thrown out for being water, wetland or vegetation.",
  },
  {
    number: "03",
    icon: Microscope,
    title: "Claude follows its own doubt",
    copy: "Claude can request up to four full-resolution crops, each with a 4 × 4 grid of sub-tiles. Seeing the detail, it can lower its concern — or rule a sector out entirely.",
  },
  {
    number: "04",
    icon: CheckCircle2,
    title: "Evidence goes to a human",
    copy: "Claude submits up to three review zones with a candidate finding, visible evidence, a concrete check and a confidence level — plus the sectors it ruled out.",
  },
];

function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

function measuredAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  });
}

export function LiveInfoModal({
  kind,
  benchmark,
  onClose,
}: LiveInfoModalProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
  }, [kind]);

  const speedup =
    benchmark && benchmark.parallelMs > 0
      ? benchmark.sequentialMs / benchmark.parallelMs
      : null;
  const parallelObserved = (benchmark?.containersUsed ?? 0) > 1;
  const parallelWidth =
    benchmark && benchmark.sequentialMs > 0
      ? Math.max(8, Math.min(100, (benchmark.parallelMs / benchmark.sequentialMs) * 100))
      : 0;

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
            {kind === "method" ? "Method & safeguards" : "Measured benchmark"}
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
              How FIRSTLIGHT investigates — and where the human stays in the loop.
            </h2>
            <p className="modal-lede">
              An agent decides what to look for and which uncertain sectors
              deserve a second look. Modal does the image scoring. Claude
              returns candidates for a person to check, never a damage verdict.
            </p>

            <div className="method-steps">
              {STEPS.map((step) => {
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
                <strong>What the page shows — and what it cannot tell you</strong>
              </div>
              <p>
                The run is live: Claude makes the decisions and Modal returns
                the scores, crops, container IDs and timings shown in the
                interface. But CLIP scores only rank sectors for a closer
                look. They are not probabilities of damage, have not been
                validated against ground truth, and there is no pre-storm
                image to compare against. Every finding is a candidate.
              </p>
            </div>

            <div className="modal-two-col">
              <section>
                <h3>Limits we keep visible</h3>
                <ul className="check-list">
                  <li>
                    CLIP is weak at fine-grained damage versus construction;
                    that is why Claude sees full-resolution crops before
                    recommending a zone.
                  </li>
                  <li>
                    The demo covers one 4,707 px NOAA tile from Cape Coral,
                    Florida — not a whole disaster.
                  </li>
                  <li>
                    The agent may return fewer than three zones, or none, when
                    the evidence is thin.
                  </li>
                  <li>
                    Emergency professionals remain responsible for tasking
                    and deployment decisions.
                  </li>
                </ul>
              </section>
              <section>
                <h3>Runtime and cost</h3>
                <ul className="check-list">
                  <li>
                    The worker runs CLIP ViT-L/14 in fp16 on NVIDIA T4 GPUs.
                    Up to four containers process batches concurrently.
                  </li>
                  <li>
                    Four warm T4 containers cost roughly $2.16/hour of GPU
                    time at Modal&apos;s published example rate; set{" "}
                    <code>MIN_CONTAINERS = 0</code> and redeploy when finished.
                  </li>
                  <li>
                    Each live run spends Modal and Claude credit. The local
                    server allows one run at a time and listens only on this
                    machine.
                  </li>
                  <li>
                    Add authentication and a spend cap before exposing this
                    publicly.
                  </li>
                </ul>
              </section>
            </div>

            <p className="modal-source-line">
              Imagery: NOAA National Geodetic Survey · Hurricane Ian aerial
              assessment · collected 29 Sep 2022 · Cape Coral, Lee County,
              Florida
            </p>
          </div>
        ) : (
          <div className="modal-content">
            <h2 id="info-modal-title">Latency, measured on the GPU worker.</h2>
            <p className="modal-lede">
              The same CLIP model, labels and 256 inputs are sent one batch at
              a time, then fanned out together. The numbers below come from
              the benchmark run, not from a timing estimate in the interface.
            </p>

            {benchmark ? (
              <>
                <div
                  className={`modal-callout ${
                    speedup && parallelObserved && speedup > 1
                      ? "is-mint"
                      : "is-amber"
                  }`}
                >
                  <div className="callout-head">
                    <Activity aria-hidden="true" size={16} />
                    <strong>
                      {speedup && parallelObserved
                        ? `Parallel screening ran ${speedup.toFixed(1)}× faster in this benchmark`
                        : "No parallel speed-up was measured in this benchmark"}
                    </strong>
                  </div>
                  <p>
                    Measured {measuredAt(benchmark.measuredAt)}. {benchmark.runs} warm runs
                    on {benchmark.gpu}; the parallel path actually used{" "}
                    {benchmark.containersUsed} GPU container
                    {benchmark.containersUsed === 1 ? "" : "s"}. First cold
                    fan-out took {seconds(benchmark.firstRunMs)} including
                    container startup and model loading.
                  </p>
                </div>

                <div className="benchmark-modal-card">
                  <div className="benchmark-modal-rows">
                    <div className="benchmark-modal-row">
                      <span className="benchmark-modal-label">Sequential · warm</span>
                      <div className="benchmark-modal-bar is-sequential">
                        <i style={{ width: "100%" }} />
                      </div>
                      <strong>{seconds(benchmark.sequentialMs)}</strong>
                    </div>
                    <div className="benchmark-modal-row">
                      <span className="benchmark-modal-label">Parallel · warm</span>
                      <div className="benchmark-modal-bar is-parallel">
                        <i style={{ width: `${parallelWidth}%` }} />
                      </div>
                      <strong>{seconds(benchmark.parallelMs)}</strong>
                    </div>
                  </div>
                  <div className="benchmark-modal-stats">
                    <div>
                      <strong>
                        {speedup && parallelObserved ? `${speedup.toFixed(1)}×` : "—"}
                      </strong>
                      <span>measured speed-up</span>
                    </div>
                    <div>
                      <strong>{benchmark.containersUsed}</strong>
                      <span>containers used in parallel</span>
                    </div>
                    <div>
                      <strong>{benchmark.tiles}</strong>
                      <span>tiles screened per run</span>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="modal-callout is-amber">
                <div className="callout-head">
                  <Activity aria-hidden="true" size={16} />
                  <strong>No benchmark file yet</strong>
                </div>
                <p>
                  Run{" "}
                  <code>modal run modal_app/firstlight_modal.py::benchmark</code>{" "}
                  to measure warm sequential and parallel screening on the
                  worker. The report is written to{" "}
                  <code>src/data/benchmark.json</code>.
                </p>
              </div>
            )}

            <div className="modal-two-col">
              <section>
                <h3>What the benchmark does</h3>
                <ol className="number-list">
                  <li>
                    Holds the CLIP ViT-L/14 fp16 model, labels and 8 × 32
                    inputs identical in both arms.
                  </li>
                  <li>
                    Runs one warm-up fan-out, then repeats both arms{" "}
                    {benchmark?.runs ?? 5} times and reports the median.
                  </li>
                  <li>
                    Counts distinct container IDs observed in the parallel
                    arm, so a speed-up is only claimed when more than one
                    container actually did work.
                  </li>
                  <li>
                    Measures screening only. Claude planning, image upload,
                    crop reinspection and browser streaming are not included.
                  </li>
                </ol>
              </section>
              <section>
                <h3>Reading the result honestly</h3>
                <p className="modal-body-copy">
                  The cold first fan-out can take tens of seconds because
                  containers must start and load the model. Warm timing is the
                  steady state once the pool is ready. The measured run used{" "}
                  <strong>{benchmark?.containersUsed ?? "—"} container(s)</strong>{" "}
                  out of a four-container pool, so this is a real measured
                  result for that run — not a promise that every run gets the
                  same distribution.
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
                  Re-run the benchmark after changing the worker or pool size.
                  GPU capacity and scheduling can change container count.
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
