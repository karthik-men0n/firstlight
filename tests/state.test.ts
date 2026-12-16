import { describe, expect, it } from "vitest";
import type { LiveEvent, WorkerInfo } from "@/lib/live/events";
import { INITIAL_RUN, reduceRun, summarizeRun, type RunState } from "@/lib/live/state";

const worker = (id: string, inferenceMs = 100): WorkerInfo => ({
  containerId: id,
  region: "us-west",
  gpu: "Tesla T4",
  inferenceMs,
  modelLoadMs: 900,
  coldStart: false,
});

const apply = (state: RunState, ...events: LiveEvent[]) =>
  events.reduce(reduceRun, state);

const score = (id: string, value: number) => ({
  id,
  score: value,
  label: "storm debris",
  labelScore: 0.4,
});

describe("live run reducer", () => {
  it("accumulates streamed screening results and keeps the screening score", () => {
    const state = apply(
      { ...INITIAL_RUN, status: "running" },
      { type: "connected", app: "firstlight", cls: "Screener" },
      { type: "thinking", turn: 1 },
      { type: "decision", tool: "screen_scene", reason: "find debris", detail: "debris" },
      { type: "dispatch", callId: "call-1", job: "Screen batch 1/8", tiles: 2 },
      {
        type: "result",
        callId: "call-1",
        worker: worker("ta-one"),
        roundTripMs: 820,
        sectors: [score("A1", 0.2), score("B1", 0.7)],
      },
      { type: "dispatch", callId: "call-2", job: "Inspect B1", tiles: 17 },
      {
        type: "result",
        callId: "call-2",
        worker: worker("ta-two"),
        roundTripMs: 700,
        sectors: [score("B1", 0.95)],
      },
    );

    expect(state.connected).toBe(true);
    expect(state.thinking).toBe(false);
    expect(state.decisions).toHaveLength(1);
    expect(state.scores.B1.score).toBe(0.7);
    expect(state.jobs.find((job) => job.callId === "call-2")?.worker?.containerId).toBe("ta-two");
  });

  it("tracks inspections, assessment, completion and errors", () => {
    const inspection: LiveEvent = {
      type: "inspection",
      sector: "B1",
      before: 0.7,
      after: 0.95,
      label: "debris",
      image: "abc",
    };
    const assessment = {
      summary: "Check B1.",
      zones: [
        {
          sector: "B1",
          finding: "Possible debris",
          evidence: "Visible fragments",
          action: "Verify on the ground",
          confidence: "low" as const,
        },
      ],
      dismissed: [{ sector: "A1", reason: "Looks like a driveway" }],
    };
    const state = apply(
      { ...INITIAL_RUN, status: "running", thinking: true },
      inspection,
      { type: "assessment", assessment },
      { type: "done", totalMs: 12345 },
    );
    expect(state.status).toBe("done");
    expect(state.thinking).toBe(false);
    expect(state.inspections).toHaveLength(1);
    expect(state.assessment?.zones[0].sector).toBe("B1");
    expect(state.totalMs).toBe(12345);

    const failed = reduceRun(state, { type: "error", message: "Modal unavailable" });
    expect(failed.status).toBe("error");
    expect(failed.error).toBe("Modal unavailable");
  });
});

describe("summarizeRun", () => {
  it("groups returned jobs by container and separates screening from reinspection", () => {
    const state = apply(
      { ...INITIAL_RUN, status: "running" },
      { type: "dispatch", callId: "a", job: "Screen batch 1/8", tiles: 32 },
      { type: "dispatch", callId: "b", job: "Screen batch 2/8", tiles: 32 },
      { type: "dispatch", callId: "c", job: "Screen batch 3/8", tiles: 32 },
      {
        type: "result",
        callId: "a",
        worker: worker("one", 100),
        roundTripMs: 500,
        sectors: [],
      },
      {
        type: "result",
        callId: "b",
        worker: worker("two", 80),
        roundTripMs: 450,
        sectors: [],
      },
      { type: "dispatch", callId: "d", job: "Inspect F7", tiles: 17 },
      {
        type: "result",
        callId: "d",
        worker: worker("one", 60),
        roundTripMs: 300,
        sectors: [],
      },
    );
    const summary = summarizeRun(state);
    expect(summary.screenDone).toBe(2);
    expect(summary.inspectDone).toBe(1);
    expect(summary.screenTiles).toBe(64);
    expect(summary.inspectionTiles).toBe(17);
    expect(summary.tilesBack).toBe(81);
    expect(summary.waiting).toBe(1);
    expect(summary.containers).toHaveLength(2);
    expect(summary.containers.find((entry) => entry.worker.containerId === "one")).toMatchObject({
      jobs: 2,
      tiles: 49,
      gpuMs: 160,
    });
  });
});
