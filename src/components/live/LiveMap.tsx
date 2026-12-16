"use client";

import { useMemo, useRef, useState } from "react";
import {
  Crosshair,
  Eye,
  EyeOff,
  Grid3X3,
  Maximize2,
  ScanLine,
  Timer,
} from "lucide-react";
import type { RunState, RunSummary } from "@/lib/live/state";
import type { Scene } from "@/lib/live/scene";
import { GRID, SECTOR_IDS } from "@/lib/live/grid";
import { heatColor, zoneColor } from "@/lib/visuals";

interface LiveMapProps {
  scene: Scene;
  run: RunState;
  summary: RunSummary;
  elapsedMs: number;
}

function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

function percent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

export function LiveMap({ scene, run, summary, elapsedMs }: LiveMapProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [showGrid, setShowGrid] = useState(false);
  const [showSignal, setShowSignal] = useState(true);

  const running = run.status === "running";
  const idle = run.status === "idle";
  const done = run.status === "done";
  const error = run.status === "error";

  const { rank, zones, inspections } = useMemo(() => {
    const ranked = Object.values(run.scores).sort((a, b) => a.score - b.score);
    const rankMap = new Map(
      ranked.map((sector, index) => [
        sector.id,
        index / Math.max(1, ranked.length - 1),
      ]),
    );
    const zoneMap = new Map(
      (run.assessment?.zones ?? []).map((zone, index) => [zone.sector, { zone, index }]),
    );
    const inspectionMap = new Map(
      run.inspections.map((item) => [item.sector, item]),
    );
    return { rank: rankMap, zones: zoneMap, inspections: inspectionMap };
  }, [run.scores, run.assessment, run.inspections]);

  const inspected = useMemo(
    () => new Set(run.inspections.map((item) => item.sector)),
    [run.inspections],
  );

  const screenActive =
    running && summary.screenJobs.length > 0 && summary.screenTiles < 256;
  const inspectActive =
    running &&
    summary.inspectJobs.length > 0 &&
    summary.inspectDone < summary.inspectJobs.length;
  const hasScores = Object.keys(run.scores).length > 0;
  const gridVisible = showGrid || running;
  const signalVisible = showSignal && hasScores;

  let statusText = "16 × 16 grid ready";
  if (running) {
    if (!run.connected) statusText = "Connecting to Modal";
    else if (summary.screenJobs.length === 0 && !run.assessment)
      statusText = "Claude is planning the search";
    else if (summary.screenTiles < 256 && summary.screenJobs.length > 0)
      statusText = `Screening · ${summary.screenDone}/${summary.screenJobs.length} batches · ${summary.screenTiles} tiles`;
    else if (inspectActive)
      statusText = `Reinspecting · ${summary.inspectDone}/${summary.inspectJobs.length} crops returned`;
    else if (!run.assessment) statusText = "Claude is reviewing the evidence";
    else statusText = "Writing the assessment";
  } else if (done) {
    statusText = "Assessment ready · human review";
  } else if (error) {
    statusText = "Run failed";
  }

  const badgeLabel = running
    ? "Live · Claude + Modal"
    : done
      ? "Assessment complete · human review"
      : error
        ? "Run interrupted"
        : "NOAA NGS · Aerial assessment imagery";
  const badgeDot = running ? "is-amber" : done ? "is-green" : "";

  const hoveredSector = hovered ? run.scores[hovered] : undefined;
  const hoveredInspection = hovered ? inspections.get(hovered) : undefined;
  const hoveredZone = hovered ? zones.get(hovered) : undefined;

  async function toggleFullscreen() {
    const node = stageRef.current;
    if (!node) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await node.requestFullscreen();
    } catch {
      // Embedded browsers may block fullscreen; the stage stays usable.
    }
  }

  return (
    <section
      ref={stageRef}
      className={`map-stage live-map-stage status-${run.status}`}
      aria-label="Aerial image with screening scores"
    >
      <div className="stage-frame">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          alt={`NOAA aerial assessment image of ${scene.location}`}
          className="aerial-img"
          draggable={false}
          src="/imagery/scene-overview.jpg"
        />
        <div className="aerial-grade" aria-hidden="true" />
        <div className="aerial-vignette" aria-hidden="true" />

        <div
          className="map-cells"
          onMouseLeave={() => setHovered(null)}
          style={{
            gridTemplate: `repeat(${GRID}, minmax(0, 1fr)) / repeat(${GRID}, minmax(0, 1fr))`,
          }}
        >
          {SECTOR_IDS.map((id) => {
            const sector = run.scores[id];
            const level = rank.get(id) ?? 0;
            const zone = zones.get(id);
            const inspectedHere = inspected.has(id);
            const classes = [
              "map-cell",
              sector && signalVisible ? "has-signal" : "",
              inspectedHere ? "is-inspected" : "",
              zone ? "is-zone" : "",
            ]
              .filter(Boolean)
              .join(" ");
            return (
              <span
                aria-label={
                  sector
                    ? `${id}: ${sector.label}, score ${percent(sector.score)}`
                    : id
                }
                className={classes}
                key={id}
                onMouseEnter={() => setHovered(sector ? id : null)}
                style={
                  {
                    ...(sector && signalVisible
                      ? { background: heatColor(level, Math.pow(level, 3) * 0.64) }
                      : {}),
                    ...(zone
                      ? { ["--zone-color" as string]: zoneColor(zone.index) }
                      : {}),
                  }
                }
              >
                {zone ? (
                  <b className="zone-number">{zone.index + 1}</b>
                ) : inspectedHere ? (
                  <i className="inspected-dot" aria-hidden="true" />
                ) : null}
              </span>
            );
          })}
        </div>

        {gridVisible ? <div className="grid-lines" aria-hidden="true" /> : null}
        {screenActive ? <div className="screen-sweep" aria-hidden="true" /> : null}

        <div className="stage-top-left">
          <div className="stage-source-tag">
            <span className={`live-dot ${badgeDot}`} aria-hidden="true" />
            {badgeLabel}
          </div>
          <div className="stage-source-sub">
            {scene.location} · {scene.captured}
          </div>
        </div>

        <div className="stage-top-right">
          <div className={`stopwatch ${running ? "is-live" : ""}`}>
            <Timer aria-hidden="true" size={15} />
            <span>{seconds(run.totalMs ?? elapsedMs)}</span>
          </div>
          <button
            aria-label="Toggle full-screen map"
            className="stage-icon-button"
            onClick={toggleFullscreen}
            title="Full-screen map"
            type="button"
          >
            <Maximize2 aria-hidden="true" size={15} />
          </button>
        </div>

        {!idle ? (
          <div aria-label="Map layers" className="stage-layers" role="group">
            <button
              aria-pressed={showSignal}
              className={`layer-chip ${signalVisible ? "is-on" : ""}`}
              disabled={!hasScores}
              onClick={() => setShowSignal((value) => !value)}
              title={hasScores ? "Toggle screening signal" : "Signal appears as batches return"}
              type="button"
            >
              {signalVisible ? (
                <Eye aria-hidden="true" size={13} />
              ) : (
                <EyeOff aria-hidden="true" size={13} />
              )}
              Signal
            </button>
            <button
              aria-pressed={gridVisible}
              className={`layer-chip ${gridVisible ? "is-on" : ""}`}
              disabled={running}
              onClick={() => setShowGrid((value) => !value)}
              title={running ? "Grid follows the active screening run" : "Toggle 16 × 16 grid"}
              type="button"
            >
              <Grid3X3 aria-hidden="true" size={13} />
              Grid
            </button>
          </div>
        ) : (
          <div className="stage-layers stage-layers-idle">
            <span className="legend-chip">
              <ScanLine aria-hidden="true" size={13} />
              Scores rank sectors for a closer look
            </span>
          </div>
        )}

        <div className="stage-bottom-left">
          <span className="coord-icon" aria-hidden="true">
            <Crosshair size={13} />
          </span>
          <span>
            {scene.latitude.toFixed(4)}° N · {Math.abs(scene.longitude).toFixed(4)}° W
          </span>
          <span className="coord-divider" aria-hidden="true" />
          <span>≈ {scene.metresPerPixel} m / px</span>
        </div>

        {!done ? (
          <div className={`stage-status ${running ? "is-running" : ""}`}>
            {running ? <span className="status-spinner" aria-hidden="true" /> : null}
            <span>{statusText}</span>
          </div>
        ) : null}

        {hoveredSector && hovered ? (
          <div className="sector-tooltip" role="status">
            <span className="sector-tooltip-id">{hovered}</span>
            <span className="sector-tooltip-label">{hoveredSector.label}</span>
            <span className="sector-tooltip-score">
              score {percent(hoveredSector.score)}
            </span>
            {hoveredInspection ? (
              <span className="sector-tooltip-crop">
                crop {percent(hoveredInspection.before)} → {percent(hoveredInspection.after)}
              </span>
            ) : null}
            {hoveredZone ? (
              <span
                className="sector-tooltip-zone"
                style={{ color: zoneColor(hoveredZone.index) }}
              >
                review zone {hoveredZone.index + 1}
              </span>
            ) : null}
          </div>
        ) : null}

        {idle || error ? (
          <div className="idle-hint">
            <span className="idle-hint-dot" aria-hidden="true" />
            <span>
              {error
                ? "Run interrupted — details in the assessment panel"
                : "Press Space to begin the live investigation"}
            </span>
          </div>
        ) : null}
      </div>
    </section>
  );
}
