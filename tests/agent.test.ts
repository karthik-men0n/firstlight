import { describe, expect, it, vi } from "vitest";
import { investigate, type CreateMessage } from "@/lib/live/agent";
import type { LiveEvent } from "@/lib/live/events";
import { SECTOR_IDS, sectorBox, subBoxes } from "@/lib/live/grid";
import type { ScreenFn } from "@/lib/live/modal";

const labels = { concern_labels: ["debris"], benign_labels: ["grass"], reason: "why" };
const worker = { containerId: "ta-1", region: "x", gpu: "T4", inferenceMs: 1, modelLoadMs: 1, coldStart: false };

const fakeScreen: ScreenFn = async (boxes, _c, _b, crop) => ({
  results: boxes.map((_, i) => ({ score: i / 100, label: "grass", labelScore: 1 })),
  crop: crop ? new Uint8Array([1, 2, 3]) : null,
  worker,
});

function claude(...turns: [string, Record<string, unknown>][]): CreateMessage {
  let i = 0;
  return (async () => {
    const [name, input] = turns[i++];
    return { stop_reason: "tool_use", content: [{ type: "tool_use", id: `t${i}`, name, input }] };
  }) as unknown as CreateMessage;
}
const submit = (sector: string) =>
  ["submit_assessment", { summary: "s", zones: [{ sector }], dismissed: [] }] as [string, Record<string, unknown>];

describe("grid", () => {
  it("covers the whole source image with no gaps", () => {
    expect(SECTOR_IDS).toHaveLength(256);
    expect(sectorBox("A1")!.slice(0, 2)).toEqual([0, 0]);
    expect(sectorBox("P16")!.slice(2)).toEqual([4707, 4707]);
    expect(sectorBox("A1")![2]).toBe(sectorBox("B1")![0]);
    expect(sectorBox("Q1")).toBeNull();
    expect(subBoxes([0, 0, 8, 8], 4)[15]).toEqual([6, 6, 8, 8]);
  });
});

describe("investigate", () => {
  it("fans out 8 batches, inspects Claude's sectors and returns the assessment", async () => {
    const events: LiveEvent[] = [];
    const screen = vi.fn(fakeScreen);
    const result = await investigate({
      createMessage: claude(["screen_scene", labels], ["inspect_sectors", { ...labels, sectors: ["F7", "Z9"] }], submit("F7")),
      screen,
      gridImage: "",
      emit: (event) => events.push(event),
    });
    expect(screen).toHaveBeenCalledTimes(9);
    expect(events.filter((e) => e.type === "inspection")).toMatchObject([{ sector: "F7" }]);
    expect(result.zones[0].sector).toBe("F7");
  });

  it("returns bad input to Claude instead of failing", async () => {
    const result = await investigate({
      createMessage: claude(["inspect_sectors", { ...labels, sectors: ["Z9"] }], submit("A1")),
      screen: fakeScreen, gridImage: "", emit: () => {},
    });
    expect(result.zones).toHaveLength(1);
  });

  it("stops when Modal fails", async () => {
    await expect(
      investigate({
        createMessage: claude(["screen_scene", labels]),
        screen: async () => { throw new Error("modal down"); },
        gridImage: "", emit: () => {},
      }),
    ).rejects.toThrow("modal down");
  });
});
