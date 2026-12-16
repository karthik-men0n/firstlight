"use client";

import { useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/BrandMark";
import scene from "@/data/scene.json";
import type { Assessment, LiveEvent, SectorScore, WorkerInfo } from "@/lib/live/events";
import { GRID, SECTOR_IDS } from "@/lib/live/grid";
import { heatColor } from "@/lib/visuals";

type Decision = Extract<LiveEvent, { type: "decision" }>;
type Inspection = Extract<LiveEvent, { type: "inspection" }>;

interface Job {
  callId: string;
  job: string;
  tiles: number;
  worker?: WorkerInfo;
  roundTripMs?: number;
}

interface RunState {
  status: "idle" | "running" | "done" | "error";
  connected: boolean;
  thinking: boolean;
  decisions: Decision[];
  jobs: Job[];
  scores: Record<string, SectorScore>;
  inspections: Inspection[];
  assessment: Assessment | null;
  totalMs: number | null;
  error: string | null;
}

const INITIAL: RunState = {
  status: "idle",
  connected: false,
  thinking: false,
  decisions: [],
  jobs: [],
  scores: {},
  inspections: [],
  assessment: null,
  totalMs: null,
  error: null,
};

function reduce(state: RunState, event: LiveEvent): RunState {
  switch (event.type) {
    case "connected":
      return { ...state, connected: true };
    case "thinking":
      return { ...state, thinking: true };
    case "decision":
      return { ...state, thinking: false, decisions: [...state.decisions, event] };
    case "dispatch":
      return { ...state, jobs: [...state.jobs, event] };
    case "result": {
      const scores = { ...state.scores };
      // Inspections report back separately; keep the screening score on the map.
      for (const sector of event.sectors) scores[sector.id] ??= sector;
      return {
        ...state,
        scores,
        jobs: state.jobs.map((job) =>
          job.callId === event.callId
            ? { ...job, worker: event.worker, roundTripMs: event.roundTripMs }
            : job,
        ),
      };
    }
    case "inspection":
      return { ...state, inspections: [...state.inspections, event] };
    case "assessment":
      return { ...state, thinking: false, assessment: event.assessment };
    case "done":
      return { ...state, status: "done", totalMs: event.totalMs };
    case "error":
      return { ...state, status: "error", thinking: false, error: event.message };
  }
}

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
const percent = (value: number) => `${Math.round(value * 100)}%`;

export function LiveInvestigation() {
  const [run, setRun] = useState<RunState>(INITIAL);
  const [elapsed, setElapsed] = useState(0);
  const abort = useRef<AbortController | null>(null);
  const running = run.status === "running";

  useEffect(() => {
    if (!running) return;
    const started = performance.now();
    const timer = setInterval(() => setElapsed(performance.now() - started), 100);
    return () => clearInterval(timer);
  }, [running]);

  useEffect(() => () => abort.current?.abort(), []);

  async function start() {
    const controller = new AbortController();
    abort.current = controller;
    setElapsed(0);
    setRun({ ...INITIAL, status: "running" });
    try {
      const response = await fetch("/api/investigate", { method: "POST", signal: controller.signal });
      if (!response.ok || !response.body) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.message ?? `Server returned ${response.status}`);
      }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          const event = JSON.parse(line) as LiveEvent;
          setRun((state) => reduce(state, event));
        }
      }
      setRun((state) =>
        state.status === "running"
          ? { ...state, status: "error", thinking: false, error: "The connection closed before the run finished." }
          : state,
      );
    } catch (error) {
      if (controller.signal.aborted) setRun(INITIAL);
      else setRun((state) => ({ ...state, status: "error", thinking: false, error: (error as Error).message }));
    }
  }

  // CLIP scores bunch together, so colour by rank within the scene.
  const ranked = Object.values(run.scores).sort((a, b) => a.score - b.score);
  const rank = new Map(ranked.map((sector, i) => [sector.id, i / Math.max(1, ranked.length - 1)]));
  const zones = new Map(run.assessment?.zones.map((zone, i) => [zone.sector, i + 1]));
  const inspected = new Set(run.inspections.map((item) => item.sector));

  const containers = new Map<string, { worker: WorkerInfo; jobs: number; tiles: number; gpuMs: number; cold: boolean }>();
  for (const job of run.jobs) {
    if (!job.worker) continue;
    const entry = containers.get(job.worker.containerId) ?? {
      worker: job.worker, jobs: 0, tiles: 0, gpuMs: 0, cold: false,
    };
    entry.jobs += 1;
    entry.tiles += job.tiles;
    entry.gpuMs += job.worker.inferenceMs;
    entry.cold ||= job.worker.coldStart;
    containers.set(job.worker.containerId, entry);
  }
  const waiting = run.jobs.filter((job) => !job.worker).length;
  const tilesBack = run.jobs.reduce((sum, job) => sum + (job.worker ? job.tiles : 0), 0);

  return (
    <div className="live">
      <header className="live-header">
        <div className="live-brand">
          <BrandMark size={32} />
          <h1>FIRSTLIGHT</h1>
          <p>Finds where people should look first after a hurricane</p>
        </div>
        <div className="live-controls">
          <output className="live-clock">{seconds(run.totalMs ?? elapsed)}</output>
          <button onClick={running ? () => abort.current?.abort() : start} type="button">
            {running ? "Stop" : run.status === "idle" ? "Start investigation" : "Run again"}
          </button>
        </div>
      </header>

      {run.error ? <p className="live-error" role="alert">{run.error}</p> : null}

      <main className="live-grid">
        <section className="live-panel">
          <h2>What Claude decides</h2>
          <ol className="decisions">
            {run.decisions.map((decision, i) => (
              <li key={i}>
                <code>{decision.tool}</code>
                <p>{decision.reason}</p>
                <small>{decision.detail}</small>
              </li>
            ))}
          </ol>
          {run.thinking ? <p className="muted">Claude is thinking…</p> : null}
          {run.status === "idle" ? (
            <p className="muted">
              Claude sees the whole image, chooses what to search for, then picks the sectors it is unsure about.
            </p>
          ) : null}
        </section>

        <section className="live-map" aria-label="Aerial image with screening scores">
          <div className="map-frame">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt={`NOAA aerial image of ${scene.location}`} src="/imagery/scene-overview.jpg" />
            <div className="map-cells" style={{ gridTemplate: `repeat(${GRID}, minmax(0, 1fr)) / repeat(${GRID}, minmax(0, 1fr))` }}>
              {SECTOR_IDS.map((id) => {
                const sector = run.scores[id];
                const level = rank.get(id) ?? 0;
                return (
                  <span
                    className={[inspected.has(id) && "is-inspected", zones.has(id) && "is-zone"].filter(Boolean).join(" ")}
                    key={id}
                    style={sector ? { background: heatColor(level, level ** 4 * 0.75) } : undefined}
                    title={sector ? `${id}: ${sector.label} (score ${percent(sector.score)})` : id}
                  >
                    {zones.get(id) ?? null}
                  </span>
                );
              })}
            </div>
          </div>
          <p className="muted">
            {scene.location} · {scene.latitude}° N, {Math.abs(scene.longitude)}° W · {scene.captured} · about{" "}
            {scene.metresPerPixel} m per pixel · Imagery: {scene.credit}
          </p>
        </section>

        <section className="live-panel">
          <h2>What comes back</h2>
          {run.assessment ? (
            <div className="assessment">
              <p>{run.assessment.summary}</p>
              {run.assessment.zones.map((zone, i) => (
                <article key={zone.sector}>
                  <h3>{i + 1}. {zone.sector}: {zone.finding}</h3>
                  <p>{zone.evidence}</p>
                  <p><strong>Check:</strong> {zone.action}</p>
                  <small>{zone.confidence} confidence</small>
                </article>
              ))}
              {run.assessment.dismissed.length ? (
                <>
                  <h3>Ruled out after a closer look</h3>
                  <ul>
                    {run.assessment.dismissed.map((item) => (
                      <li key={item.sector}><strong>{item.sector}</strong> {item.reason}</li>
                    ))}
                  </ul>
                </>
              ) : null}
            </div>
          ) : null}
          <div className="crops">
            {run.inspections.map((item, i) => (
              <figure key={i}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img alt={`Full-resolution crop of sector ${item.sector}`} src={`data:image/jpeg;base64,${item.image}`} />
                <figcaption>
                  <strong>{item.sector}</strong> overview {percent(item.before)}, highest sub-tile {percent(item.after)}
                </figcaption>
              </figure>
            ))}
          </div>
          {!run.assessment && !run.inspections.length ? (
            <p className="muted">Full-resolution crops and the final assessment appear here.</p>
          ) : null}
        </section>
      </main>

      <section className="live-panel modal-panel">
        <div className="modal-head">
          <h2>What runs on Modal</h2>
          <p className={run.connected ? "is-connected" : "muted"}>
            {run.connected ? "Connected to firstlight / Screener" : "Not connected yet"}
          </p>
          <p className="muted">
            {tilesBack} tiles scored by {containers.size} GPU {containers.size === 1 ? "container" : "containers"}
            {waiting ? `, ${waiting} jobs waiting` : ""}
          </p>
          <a href="https://modal.com/apps" rel="noreferrer" target="_blank">Open Modal dashboard</a>
        </div>
        <div className="containers">
          {[...containers.values()].map((entry) => (
            <article key={entry.worker.containerId}>
              <code>{entry.worker.containerId}</code>
              <p>{entry.worker.gpu} · {entry.worker.region}</p>
              <p><strong>{entry.tiles}</strong> tiles in {entry.jobs} jobs</p>
              <p><strong>{seconds(entry.gpuMs)}</strong> of work</p>
              {entry.cold ? <small>New container, model loaded in {seconds(entry.worker.modelLoadMs)}</small> : <small>Already warm</small>}
            </article>
          ))}
        </div>
      </section>

      <footer className="muted">
        Scores rank sectors for a closer look; they are not damage probabilities. Findings are candidates and need human verification.
      </footer>
    </div>
  );
}
