import { describe, expect, it } from "vitest";
import { checkRanking, rankImages } from "@/lib/batch/agent";
import type { BatchEvent } from "@/lib/batch/types";
import type { CreateMessage } from "@/lib/live/agent";
import type { ScreenImageFn } from "@/lib/live/modal";

const labels = { concern_labels: ["debris"], benign_labels: ["grass"], reason: "why" };
const ranking = (...order: number[]) => ({
  summary: "s",
  images: order.map((image) => ({
    image,
    level: "check",
    column: 2,
    row: 5,
    finding: "Candidate debris",
    evidence: "Debris beside the road.",
    action: "Check the lot.",
    confidence: "medium",
  })),
});
const images = [1, 2, 3].map(() => ({ jpeg: new Uint8Array([255, 216]), base64: "" }));

function claude(...turns: [string, object][]): CreateMessage {
  let i = 0;
  return (async () => {
    const [name, input] = turns[i++];
    return { stop_reason: "tool_use", content: [{ type: "tool_use", id: `t${i}`, name, input }] };
  }) as unknown as CreateMessage;
}

describe("rankImages", () => {
  it("has every image on Modal before the first one returns", async () => {
    let active = 0;
    let peak = 0;
    const screenImage: ScreenImageFn = async () => {
      peak = Math.max(peak, ++active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active--;
      return {
        results: [{ score: 0.5, label: "debris", labelScore: 0.5 }],
        crops: [{ index: 0, jpeg: new Uint8Array([1]) }],
        worker: { containerId: "c", region: "r", gpu: "T4", inferenceMs: 1, modelLoadMs: 1, coldStart: false },
        startedAt: 0,
        finishedAt: 1,
      };
    };
    const events: BatchEvent[] = [];
    const result = await rankImages({
      // The first ranking skips an image, so Claude is asked to correct it.
      createMessage: claude(["screen_images", labels], ["submit_ranking", ranking(1, 2)], ["submit_ranking", ranking(3, 1, 2)]),
      screenImage,
      images,
      emit: (event) => events.push(event),
    });
    expect(peak).toBe(3);
    expect(events.filter((event) => event.type === "screened")).toHaveLength(3);
    expect(result.images.map((entry) => entry.image)).toEqual([3, 1, 2]);
  });

  it("rejects duplicate or missing images", () => {
    expect(() => checkRanking(ranking(1, 1), 2)).toThrow("exactly once");
    expect(() => checkRanking(ranking(1), 2)).toThrow("exactly once");
  });

  it("rejects a focus cell outside the 8 x 8 grid", () => {
    const bad = ranking(1, 2);
    bad.images[0].column = 8;
    expect(() => checkRanking(bad, 2)).toThrow("column");
    bad.images[0].column = 3;
    bad.images[1].row = -1;
    expect(() => checkRanking(bad, 2)).toThrow("row");
    expect(() => checkRanking({ summary: "s", images: "nope" }, 2)).toThrow("one entry");
  });
});
