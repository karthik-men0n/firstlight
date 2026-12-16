"use client";

import { useMemo, useRef, useState } from "react";
import {
  Crosshair,
  Eye,
  EyeOff,
  Grid3X3,
  Maximize2,
  ScanLine,
  Sparkles,
  Timer,
} from "lucide-react";
import type { InvestigationScenario, Sector, Zone } from "@/lib/types";
import {
  TIMELINE,
  ZONE_STAGGER,
  ZOOM_TILE_STEP,
  SCREENING_TILE_STEP,
  SCREENING_WAVE_STEP,
  formatStopwatch,
  isRunning,
  screeningProgressAt,
  zoomProgressAt,
  type Phase,
} from "@/lib/timeline";
import {
  GRID_SIZE,
  heatAlpha,
  heatColor,
  severityColor,
} from "@/lib/visuals";

export interface MapLayers {
  heatmap: boolean;
  zones: boolean;
  grid: boolean;
}

interface MapStageProps {
  scenario: InvestigationScenario;
  phase: Phase;
  elapsed: number;
  displayMs: number;
  selectedZone: Zone["id"] | null;
  onSelectZone: (id: Zone["id"] | null) => void;
  layers: MapLayers;
  onToggleLayer: (key: keyof MapLayers) => void;
}

function tileRevealAt(sector: Sector): number {
  return (
    TIMELINE.screeningStart +
    sector.wave * SCREENING_WAVE_STEP +
    sector.withinWave * SCREENING_TILE_STEP
  );
}

function currentWaveAt(elapsed: number): number {
  if (elapsed < TIMELINE.screeningStart) return 0;
  return Math.min(
    7,
    Math.floor(
      (elapsed - TIMELINE.screeningStart) / SCREENING_WAVE_STEP,
    ),
  );
}

export function MapStage({
  scenario,
  phase,
  elapsed,
  displayMs,
  selectedZone,
  onSelectZone,
  layers,
  onToggleLayer,
}: MapStageProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [hoveredSector, setHoveredSector] = useState<Sector | null>(null);

  const sectorById = useMemo(
    () => new Map(scenario.sectors.map((sector) => [sector.id, sector])),
    [scenario.sectors],
  );

  const inZoom =
    phase === "reinspecting" &&
    elapsed >= TIMELINE.reinspectStart &&
    elapsed < TIMELINE.zoomOutStart;
  const running = isRunning(phase);
  const screeningProgress = screeningProgressAt(elapsed);
  const zoomProgress = zoomProgressAt(elapsed);
  const signalAvailable = [
    "screening",
    "reinspecting",
    "finalizing",
    "complete",
  ].includes(phase);
  const showHeat =
    layers.heatmap &&
    (phase === "screening" ||
      phase === "finalizing" ||
      phase === "complete");
  const showGrid =
    layers.grid ||
    phase === "planning" ||
    phase === "screening" ||
    inZoom;
  const currentWave = currentWaveAt(elapsed);

  const visibleZones = scenario.zones.filter((zone) => {
    if (!layers.zones) return false;
    if (phase !== "finalizing" && phase !== "complete") return false;
    return (
      elapsed >=
      TIMELINE.zoomOutStart + 150 + (zone.priority - 1) * ZONE_STAGGER
    );
  });

  const zoomScanning =
    elapsed >= TIMELINE.zoomScanStart && elapsed < TIMELINE.reinspectEnd;
  const zoomComplete = elapsed >= TIMELINE.reinspectEnd;

  async function toggleFullscreen() {
    const node = stageRef.current;
    if (!node) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await node.requestFullscreen();
    } catch {
      // Fullscreen can be blocked by embedded browsers; the stage remains usable.
    }
  }

  let statusText = "16 × 16 grid ready";
  if (phase === "planning") statusText = "Building investigation grid";
  else if (phase === "screening")
    statusText =
      elapsed < TIMELINE.screeningEnd
        ? `Screening wave ${currentWave + 1} of 8`
        : "Evaluating ambiguous sectors";
  else if (phase === "finalizing") statusText = "Ranking inspection priorities";
  else if (phase === "complete") statusText = "3 priorities ready for review";
  else if (phase === "stopped") statusText = "Assessment stopped";

  return (
    <section
      ref={stageRef}
      className={`map-stage phase-${phase} ${inZoom ? "is-zoomed" : ""}`}
      aria-label="Aerial assessment map"
    >
      <div className="stage-frame">
        {inZoom ? (
          <div className="zoom-layer" key="zoom">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              alt={`High-resolution NOAA aerial crop of sector ${scenario.reinspection.sectorId}, selected for autonomous reinspection`}
              className="aerial-img"
              draggable={false}
              src={scenario.zoomImage}
            />
            <div className="aerial-grade" />
            <div className="zoom-cell-grid" aria-hidden="true">
              {scenario.reinspection.subScores.map((score, index) => {
                const revealed =
                  elapsed >=
                  TIMELINE.zoomScanStart + index * ZOOM_TILE_STEP;
                const row = Math.floor(index / 8);
                const col = index % 8;
                return (
                  <span
                    className={`zoom-cell ${revealed ? "is-revealed" : ""}`}
                    key={index}
                    style={{
                      background: heatColor(score, heatAlpha(score)),
                      left: `${col * 12.5}%`,
                      top: `${row * 12.5}%`,
                    }}
                  />
                );
              })}
            </div>
            <div className="zoom-grid-lines" aria-hidden="true" />
            {zoomScanning ? (
              <div
                className="scan-beam zoom-beam"
                style={{ top: `${zoomProgress * 100}%` }}
                aria-hidden="true"
              />
            ) : null}
            <div className="zoom-reticle" aria-hidden="true">
              <span />
              <span />
              <span />
              <span />
            </div>

            <div className="stage-top-left">
              <div className="stage-source-tag">
                <span className="live-dot is-amber" />
                Reinspection · sector {scenario.reinspection.sectorId}
              </div>
              <div className="stage-source-sub">
                8 × 8 nested grid · 64 sub-tiles · from original capture
              </div>
            </div>

            <div className="stage-top-right">
              <div className="stopwatch is-live">
                <Timer aria-hidden="true" size={15} />
                <span>{formatStopwatch(displayMs)}</span>
              </div>
            </div>

            <div className="zoom-agent-callout">
              <div className="agent-avatar" aria-hidden="true">
                <Sparkles size={16} />
              </div>
              <div className="agent-copy">
                <div className="agent-copy-head">
                  <span>FIRSTLIGHT agent</span>
                  <span className="agent-copy-time">
                    {zoomComplete ? "Reinspection complete" : "Investigating uncertainty"}
                  </span>
                </div>
                <p>&ldquo;{scenario.reinspection.quote}&rdquo;</p>
              </div>
            </div>

            <div className="zoom-verdict">
              <div className="zoom-verdict-row">
                <span>CONFIDENCE</span>
                <span className="zoom-verdict-values">
                  {Math.round(scenario.reinspection.confidenceBefore * 100)}%
                  <span className="verdict-arrow">→</span>
                  <strong>
                    {Math.round(
                      (zoomComplete
                        ? scenario.reinspection.confidenceAfter
                        : scenario.reinspection.confidenceBefore) * 100,
                    )}
                    %
                  </strong>
                </span>
              </div>
              <div className="zoom-verdict-bar" aria-hidden="true">
                <span
                  style={{
                    width: `${
                      (zoomComplete
                        ? scenario.reinspection.confidenceAfter
                        : scenario.reinspection.confidenceBefore) * 100
                    }%`,
                  }}
                />
              </div>
              <div className="zoom-verdict-label">
                {zoomComplete
                  ? scenario.reinspection.refinedFinding
                  : "Resolving ambiguous visual signal"}
              </div>
            </div>
          </div>
        ) : (
          <div className="overview-layer" key="overview">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              alt={`NOAA aerial assessment imagery of ${scenario.provenance.location}, captured after Hurricane Ian`}
              className="aerial-img"
              draggable={false}
              src={scenario.image}
            />
            <div className="aerial-grade" />
            <div className="aerial-vignette" aria-hidden="true" />

            {showHeat ? (
              <div className="tile-layer" aria-hidden="true">
                {scenario.sectors.map((sector) => {
                  const revealAt = tileRevealAt(sector);
                  const revealed = elapsed >= revealAt;
                  const flagged =
                    revealed &&
                    elapsed >= revealAt + 250 &&
                    scenario.uncertainSectorIds.includes(sector.id) &&
                    phase === "screening";
                  return (
                    <span
                      className={`tile-cell ${revealed ? "is-revealed" : ""} ${
                        flagged ? "is-flagged" : ""
                      }`}
                      key={sector.id}
                      onMouseEnter={() => setHoveredSector(sector)}
                      onMouseLeave={() =>
                        setHoveredSector((current) =>
                          current?.id === sector.id ? null : current,
                        )
                      }
                      style={{
                        background: heatColor(
                          sector.score,
                          heatAlpha(sector.score),
                        ),
                        height: `${100 / GRID_SIZE}%`,
                        left: `${(sector.col / GRID_SIZE) * 100}%`,
                        top: `${(sector.row / GRID_SIZE) * 100}%`,
                        width: `${100 / GRID_SIZE}%`,
                      }}
                    />
                  );
                })}
              </div>
            ) : null}

            {showGrid ? (
              <div className="grid-lines" aria-hidden="true" />
            ) : null}

            {phase === "screening" && elapsed < TIMELINE.screeningEnd ? (
              <>
                <div
                  className="scan-beam"
                  style={{ top: `${Math.min(100, screeningProgress * 106)}%` }}
                  aria-hidden="true"
                />
                <div className="scan-wash" aria-hidden="true" />
              </>
            ) : null}

            {visibleZones.map((zone) => {
              const ids = [zone.sectorId, zone.adjacentSectorId].filter(
                Boolean,
              ) as string[];
              return ids.map((sectorId, index) => {
                const sector = sectorById.get(sectorId);
                if (!sector) return null;
                const isPrimary = index === 0;
                const dimmed =
                  selectedZone !== null && selectedZone !== zone.id;
                return (
                  <button
                    aria-label={`Zone ${zone.id}, priority ${zone.priority}: ${zone.finding}. Select to highlight.`}
                    aria-pressed={selectedZone === zone.id}
                    className={`zone-box ${isPrimary ? "is-primary" : "is-adjacent"} ${
                      selectedZone === zone.id ? "is-selected" : ""
                    } ${dimmed ? "is-dimmed" : ""}`}
                    key={`${zone.id}-${sectorId}`}
                    onClick={() =>
                      onSelectZone(selectedZone === zone.id ? null : zone.id)
                    }
                    style={{
                      ["--zone-color" as string]: severityColor(zone.severity),
                      height: `${100 / GRID_SIZE}%`,
                      left: `${(sector.col / GRID_SIZE) * 100}%`,
                      top: `${(sector.row / GRID_SIZE) * 100}%`,
                      width: `${100 / GRID_SIZE}%`,
                    }}
                    type="button"
                  >
                    {isPrimary ? (
                      <>
                        <span className="zone-badge">{zone.id}</span>
                        <span className="zone-pulse" aria-hidden="true" />
                      </>
                    ) : null}
                  </button>
                );
              });
            })}

            <div className="stage-top-left">
              <div className="stage-source-tag">
                <span
                  className={`live-dot ${
                    phase === "complete"
                      ? "is-green"
                      : phase === "screening"
                        ? "is-amber"
                        : ""
                  }`}
                />
                NOAA NGS · Aerial assessment imagery
              </div>
              <div className="stage-source-sub">
                {scenario.provenance.location} · {scenario.provenance.capturedLabel}
              </div>
            </div>

            <div className="stage-top-right">
              <div className={`stopwatch ${running ? "is-live" : ""}`}>
                <Timer aria-hidden="true" size={15} />
                <span>{formatStopwatch(displayMs)}</span>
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

            {!inZoom ? (
              <div
                aria-label="Map layers"
                className="stage-layers"
                role="group"
              >
                <button
                  aria-pressed={layers.heatmap}
                  className={`layer-chip ${layers.heatmap ? "is-on" : ""}`}
                  disabled={!signalAvailable}
                  onClick={() => onToggleLayer("heatmap")}
                  title={
                    signalAvailable
                      ? "Toggle damage signal heatmap"
                      : "Signal appears during screening"
                  }
                  type="button"
                >
                  {layers.heatmap ? (
                    <Eye aria-hidden="true" size={13} />
                  ) : (
                    <EyeOff aria-hidden="true" size={13} />
                  )}
                  Signal
                </button>
                <button
                  aria-pressed={layers.zones}
                  className={`layer-chip ${layers.zones ? "is-on" : ""}`}
                  disabled={!signalAvailable}
                  onClick={() => onToggleLayer("zones")}
                  title="Toggle prioritized inspection zones"
                  type="button"
                >
                  <ScanLine aria-hidden="true" size={13} />
                  Zones
                </button>
                <button
                  aria-pressed={layers.grid}
                  className={`layer-chip ${layers.grid ? "is-on" : ""}`}
                  onClick={() => onToggleLayer("grid")}
                  title="Toggle 16 × 16 investigation grid"
                  type="button"
                >
                  <Grid3X3 aria-hidden="true" size={13} />
                  Grid
                </button>
              </div>
            ) : null}

            <div className="stage-bottom-left">
              <span className="coord-icon" aria-hidden="true">
                <Crosshair size={13} />
              </span>
              <span>{scenario.provenance.coordinates}</span>
              <span className="coord-divider" aria-hidden="true" />
              <span>{scenario.provenance.groundSampleDistance}</span>
            </div>

            {!inZoom ? (
              <div className={`stage-status ${running ? "is-running" : ""}`}>
                {running ? <span className="status-spinner" aria-hidden="true" /> : null}
                <span>{statusText}</span>
              </div>
            ) : null}

            {hoveredSector && showHeat && !inZoom ? (
              <div className="sector-tooltip" role="status">
                <span className="sector-tooltip-id">{hoveredSector.id}</span>
                <span>
                  signal {Math.round(hoveredSector.score * 100)}
                </span>
                <span>worker {String(hoveredSector.worker + 1).padStart(2, "0")}</span>
              </div>
            ) : null}

            {phase === "idle" || phase === "stopped" ? (
              <div className="idle-hint">
                <span className="idle-hint-dot" aria-hidden="true" />
                <span>
                  {phase === "stopped"
                    ? "Assessment stopped — run again when ready"
                    : "Press Space to begin investigation"}
                </span>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}
