"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, ChevronRight, Gauge, Images } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { LiveAssessment } from "@/components/live/LiveAssessment";
import { LiveInfoModal, type ModalKind } from "@/components/live/LiveInfoModal";
import { LiveMap } from "@/components/live/LiveMap";
import { LiveSidebar } from "@/components/live/LiveSidebar";
import type { BenchmarkReport, LiveEvent } from "@/lib/live/events";
import { scene } from "@/lib/live/scene";
import {
  INITIAL_RUN,
  reduceRun,
  summarizeRun,
  type RunState,
} from "@/lib/live/state";

interface LiveInvestigationProps {
  benchmark: BenchmarkReport | null;
}

export function LiveInvestigation({ benchmark }: LiveInvestigationProps) {
  const [run, setRun] = useState<RunState>(INITIAL_RUN);
  const [elapsed, setElapsed] = useState(0);
  const [modal, setModal] = useState<ModalKind | null>(null);
  const abort = useRef<AbortController | null>(null);
  const running = run.status === "running";
  const summary = useMemo(() => summarizeRun(run), [run]);
  const elapsedMs = run.totalMs ?? elapsed;

  useEffect(() => {
    if (!running) return;
    const started = performance.now();
    const timer = window.setInterval(
      () => setElapsed(performance.now() - started),
      100,
    );
    return () => window.clearInterval(timer);
  }, [running]);

  useEffect(() => () => abort.current?.abort(), []);

  const start = useCallback(async () => {
    const controller = new AbortController();
    abort.current = controller;
    setElapsed(0);
    setRun({ ...INITIAL_RUN, status: "running" });
    try {
      const response = await fetch("/api/investigate", {
        method: "POST",
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        const body = await response.json().catch(() => null);
        throw new Error(
          body?.message ?? `Server returned ${response.status}`,
        );
      }
      const reader = response.body
        .pipeThrough(new TextDecoderStream())
        .getReader();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line) as LiveEvent;
          setRun((state) => reduceRun(state, event));
        }
      }
      setRun((state) =>
        state.status === "running"
          ? {
              ...state,
              status: "error",
              thinking: false,
              error: "The connection closed before the run finished.",
            }
          : state,
      );
    } catch (error) {
      if (controller.signal.aborted) {
        setRun(INITIAL_RUN);
        setElapsed(0);
      } else {
        setRun((state) => ({
          ...state,
          status: "error",
          thinking: false,
          error: (error as Error).message,
        }));
      }
    }
  }, []);

  const stop = useCallback(() => {
    abort.current?.abort();
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && modal) {
        setModal(null);
        return;
      }
      if (event.code !== "Space" || modal || run.status !== "idle") return;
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
      void start();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modal, run.status, start]);

  useEffect(() => {
    if (!modal) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [modal]);

  const pill =
    run.status === "running"
      ? { label: "Live · Claude + Modal", className: "is-live" }
      : run.status === "done"
        ? { label: "Live run complete", className: "is-complete" }
        : run.status === "error"
          ? { label: "Run interrupted", className: "is-error" }
          : { label: "Live inference ready", className: "is-idle" };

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
            onClick={(event) => event.preventDefault()}
          >
            <BrandMark size={31} />
            <span className="brand-copy">
              <span className="brand-name">FIRSTLIGHT</span>
              <span className="brand-sub">Disaster intelligence</span>
            </span>
          </a>
          <span className="topbar-divider" aria-hidden="true" />
          <nav aria-label="Mission breadcrumb" className="breadcrumb">
            <span>Live investigation</span>
            <ChevronRight aria-hidden="true" size={12} />
            <span>Hurricane Ian · 2022</span>
            <ChevronRight aria-hidden="true" size={12} />
            <strong>{scene.location.replace(", Florida", "")}</strong>
          </nav>
        </div>

        <div className="topbar-right">
          <span className={`mode-pill ${pill.className}`}>
            <span className="live-dot" aria-hidden="true" />
            {pill.label}
          </span>
          <Link
            aria-label="Several images at once"
            className="topbar-button"
            href="/batch"
            style={{ textDecoration: "none" }}
          >
            <Images aria-hidden="true" size={13} />
            <span>Several images</span>
          </Link>
          <Link aria-label="Story" className="topbar-button" href="/story" style={{ textDecoration: "none" }}>
            <BookOpen aria-hidden="true" size={13} />
            <span>Story</span>
          </Link>
          <button
            className="topbar-button"
            onClick={() => setModal("method")}
            type="button"
          >
            <BookOpen aria-hidden="true" size={14} />
            Method
          </button>
          <button
            className="topbar-button"
            onClick={() => setModal("benchmark")}
            type="button"
          >
            <Gauge aria-hidden="true" size={14} />
            Benchmark
          </button>
        </div>
      </header>

      <main className="workspace" id="top">
        <LiveSidebar
          elapsedMs={elapsedMs}
          onStart={() => void start()}
          onStop={stop}
          run={run}
          scene={scene}
          summary={summary}
        />
        <div className="center-column">
          <LiveMap
            elapsedMs={elapsedMs}
            run={run}
            scene={scene}
            summary={summary}
          />
        </div>
        <LiveAssessment
          benchmark={benchmark}
          elapsedMs={elapsedMs}
          onOpenBenchmark={() => setModal("benchmark")}
          onOpenMethod={() => setModal("method")}
          run={run}
          summary={summary}
        />
      </main>

      <footer className="app-footer">
        <span className="footer-left">
          <span className="footer-dot" aria-hidden="true" />
          Live run · findings need human verification
        </span>
        <span className="footer-center">
          Imagery: {scene.credit} · {scene.location} · {scene.captured}
        </span>
        <span className="footer-right">
          FIRSTLIGHT <span aria-hidden="true">/</span> Every second matters
        </span>
      </footer>

      {modal ? (
        <LiveInfoModal
          benchmark={benchmark}
          kind={modal}
          onClose={() => setModal(null)}
        />
      ) : null}

      <span className="sr-only" aria-live="polite">
        {running
          ? `FIRSTLIGHT investigation in progress, ${summary.screenTiles} of 256 tiles scored`
          : run.status === "done"
            ? `Assessment complete. ${run.assessment?.zones.length ?? 0} review zones proposed.`
            : run.status === "error"
              ? `Run interrupted: ${run.error ?? "unknown error"}`
              : "FIRSTLIGHT live inference ready"}
      </span>
    </div>
  );
}
