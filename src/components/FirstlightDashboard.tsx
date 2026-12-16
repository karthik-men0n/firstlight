"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { BookOpen, ChevronRight } from "lucide-react";
import { AssessmentPanel } from "@/components/AssessmentPanel";
import { BrandMark } from "@/components/BrandMark";
import { InfoModal, type ModalKind } from "@/components/InfoModal";
import { MapStage, type MapLayers } from "@/components/MapStage";
import { MissionSidebar } from "@/components/MissionSidebar";
import { useInvestigation } from "@/hooks/useInvestigation";
import { getScenario } from "@/lib/scenario";
import { TIMELINE, isRunning } from "@/lib/timeline";
import type { Zone } from "@/lib/types";

const INITIAL_LAYERS: MapLayers = {
  heatmap: true,
  zones: true,
  grid: false,
};

export function FirstlightDashboard() {
  const scenario = useMemo(() => getScenario(), []);
  const investigation = useInvestigation();
  const { phase, status, elapsed, finalElapsed } = investigation;
  const [selectedZone, setSelectedZone] = useState<Zone["id"] | null>(null);
  const [layers, setLayers] = useState<MapLayers>(INITIAL_LAYERS);
  const [modal, setModal] = useState<ModalKind | null>(null);

  const running = isRunning(phase);
  const complete = phase === "complete";
  const displayMs = complete
    ? (finalElapsed ?? TIMELINE.complete)
    : elapsed;

  const handleStart = useCallback(() => {
    setSelectedZone(null);
    setLayers((current) => ({
      ...current,
      heatmap: true,
      zones: true,
    }));
    investigation.start();
  }, [investigation]);

  const handleToggleLayer = useCallback((key: keyof MapLayers) => {
    setLayers((current) => ({ ...current, [key]: !current[key] }));
  }, []);

  useEffect(() => {
    if (phase !== "finalizing" && phase !== "complete") {
      setSelectedZone(null);
    }
  }, [phase]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && modal) {
        setModal(null);
        return;
      }
      if (event.code !== "Space" || modal) return;
      if (phase !== "idle" && phase !== "stopped") return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"].includes(
          target.tagName,
        )
      ) {
        return;
      }
      event.preventDefault();
      handleStart();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleStart, modal, phase]);

  useEffect(() => {
    if (!modal) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [modal]);

  const statusLabel =
    phase === "idle"
      ? "System ready"
      : running
        ? "Analysis running"
        : complete
          ? "Review ready"
          : "Standing by";
  const statusClass = running
    ? "is-running"
    : complete
      ? "is-complete"
      : phase === "stopped"
        ? "is-stopped"
        : "is-ready";

  return (
    <div className="app-shell">
      <div className="ambient-glow glow-one" aria-hidden="true" />
      <div className="ambient-glow glow-two" aria-hidden="true" />

      <header className="topbar">
        <div className="topbar-left">
          <a
            aria-label="FIRSTLIGHT home"
            className="brand"
            href="#top"
            onClick={(event) => {
              event.preventDefault();
              investigation.reset();
            }}
          >
            <BrandMark size={31} />
            <span className="brand-copy">
              <span className="brand-name">FIRSTLIGHT</span>
              <span className="brand-sub">Disaster intelligence</span>
            </span>
          </a>
          <span className="topbar-divider" aria-hidden="true" />
          <nav aria-label="Mission breadcrumb" className="breadcrumb">
            <span>Missions</span>
            <ChevronRight aria-hidden="true" size={12} />
            <span>Hurricane Ian · 2022</span>
            <ChevronRight aria-hidden="true" size={12} />
            <strong>Sanibel Island</strong>
          </nav>
        </div>

        <div className="topbar-right">
          <span
            className="demo-pill"
            title="Real NOAA imagery with a pre-scripted demonstration analysis profile."
          >
            <span className="live-dot is-amber" aria-hidden="true" />
            Demo dataset · simulated inference
          </span>
          <button
            className="topbar-button"
            onClick={() => setModal("method")}
            type="button"
          >
            <BookOpen aria-hidden="true" size={14} />
            Method
          </button>
          <div
            aria-live="polite"
            className={`system-status ${statusClass}`}
            role="status"
          >
            <span className="system-status-dot" aria-hidden="true" />
            {statusLabel}
          </div>
        </div>
      </header>

      <main className="workspace" id="top">
        <MissionSidebar
          displayMs={displayMs}
          elapsed={elapsed}
          finalElapsed={finalElapsed}
          onStart={handleStart}
          onStop={investigation.stop}
          phase={phase}
          scenario={scenario}
        />

        <div className="center-column">
          <MapStage
            displayMs={displayMs}
            elapsed={elapsed}
            layers={layers}
            onSelectZone={setSelectedZone}
            onToggleLayer={handleToggleLayer}
            phase={phase}
            scenario={scenario}
            selectedZone={selectedZone}
          />
        </div>

        <AssessmentPanel
          elapsed={elapsed}
          finalElapsed={finalElapsed}
          onOpenBenchmark={() => setModal("benchmark")}
          onOpenMethod={() => setModal("method")}
          onSelectZone={setSelectedZone}
          phase={phase}
          scenario={scenario}
          selectedZone={selectedZone}
        />
      </main>

      <footer className="app-footer">
        <span className="footer-left">
          <span className="footer-dot" aria-hidden="true" />
          Research demo · human verification required
        </span>
        <span className="footer-center">
          {scenario.provenance.credit} · {scenario.provenance.location} ·{" "}
          {scenario.provenance.capturedLabel}
        </span>
        <span className="footer-right">
          FIRSTLIGHT <span aria-hidden="true">/</span> Every second matters
        </span>
      </footer>

      {modal ? (
        <InfoModal
          kind={modal}
          onClose={() => setModal(null)}
          scenario={scenario}
        />
      ) : null}

      <span className="sr-only" aria-live="polite">
        {running
          ? "FIRSTLIGHT investigation in progress"
          : complete
            ? "Assessment complete. Three candidate inspection zones are ready for human review."
            : phase === "stopped"
              ? "Assessment stopped"
              : "FIRSTLIGHT ready"}
      </span>
    </div>
  );
}
