import Anthropic from "@anthropic-ai/sdk";
import scene from "@/data/scene.json";
import type { Assessment, LiveEvent, SectorScore } from "./events";
import { SECTOR_IDS, sectorBox, subBoxes, type Box } from "./grid";
import type { ScreenFn } from "./modal";

export const MODEL = "claude-opus-5-5";
const BATCH = 32;
const MAX_TURNS = 8;
const MAX_INSPECTIONS = 4;

type BetaMessage = Anthropic.Beta.BetaMessage;
type Params = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
export type CreateMessage = (params: Params) => Promise<BetaMessage>;

export const strings = (description: string) => ({
  type: "array" as const,
  items: { type: "string" as const },
  description,
});
export const object = (properties: Record<string, unknown>) => ({
  type: "object" as const,
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
export const text = (description: string) => ({ type: "string" as const, description });

export const LABELS = {
  concern_labels: strings(
    "2-5 short noun phrases for possible damage, each completing 'an aerial photo of ...'",
  ),
  benign_labels: strings(
    "3-6 short noun phrases for harmless look-alikes and ordinary ground cover",
  ),
};

const TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: "screen_scene",
    description:
      "Screen all 256 sectors in parallel on Modal GPUs with zero-shot CLIP. Returns the highest-scoring sectors. Scores rank sectors; they are not damage probabilities.",
    strict: true,
    input_schema: object({ reason: text("One sentence: your search strategy"), ...LABELS }),
  },
  {
    name: "inspect_sectors",
    description: `Re-examine up to ${MAX_INSPECTIONS} sectors at full source resolution on Modal GPUs. Returns the full-resolution crop of each sector and the scores of its 16 sub-tiles.`,
    strict: true,
    input_schema: object({
      sectors: strings("Sector ids such as F7"),
      reason: text("One sentence: what is ambiguous and what you expect to resolve"),
      ...LABELS,
    }),
  },
  {
    name: "submit_assessment",
    description: "Finish with the sectors a human should look at first.",
    strict: true,
    input_schema: object({
      summary: text("Two sentences for an emergency coordinator"),
      zones: {
        type: "array",
        description: "0-3 sectors in priority order. Include only what the crops support.",
        items: object({
          sector: text("Sector id"),
          finding: text("Candidate finding, under 12 words"),
          evidence: text("What is visible in the crop"),
          action: text("What the human reviewer should check"),
          confidence: { type: "string", enum: ["low", "medium", "high"] },
        }),
      },
      dismissed: {
        type: "array",
        description: "Sectors that scored high but look harmless up close",
        items: object({ sector: text("Sector id"), reason: text("Why it is not damage") }),
      },
    }),
  },
];

const SYSTEM = `You are FIRSTLIGHT, an agent that decides where human reviewers should look first in post-hurricane aerial imagery.

Work in this order: screen the whole scene, inspect the sectors where the screening score and your own view of the image leave real doubt, then submit. You may inspect more than once.

The screening model is weak at telling damage from construction. Bare slabs, trenches and block walls on a tidy lot usually mean a house being built, not one destroyed. Trust the full-resolution crop over the score. Lowering your concern after a closer look is a good result, and so is reporting fewer than three zones. There is no pre-storm image, so phrase findings as candidates.`;

export class InputError extends Error {}

interface Labels {
  concern: string[];
  benign: string[];
}

export function readLabels(input: Record<string, unknown>): Labels {
  const clean = (value: unknown, max: number) =>
    (Array.isArray(value) ? value : [])
      .map((item) => String(item).trim().slice(0, 80))
      .filter(Boolean)
      .slice(0, max);
  const labels = {
    concern: clean(input.concern_labels, 5),
    benign: clean(input.benign_labels, 6),
  };
  if (!labels.concern.length || !labels.benign.length) {
    throw new InputError("Both concern_labels and benign_labels need at least one entry.");
  }
  return labels;
}

export async function investigate({
  createMessage,
  screen,
  gridImage,
  emit,
  signal,
}: {
  createMessage: CreateMessage;
  screen: ScreenFn;
  /** Base64 JPEG of the overview with sector names drawn on it. */
  gridImage: string;
  emit: (event: LiveEvent) => void;
  signal?: AbortSignal;
}): Promise<Assessment> {
  const scores = new Map<string, number>();
  let calls = 0;

  async function runOnModal(job: string, boxes: Box[], labels: Labels, ids: string[], crop = false) {
    const callId = `call-${++calls}`;
    emit({ type: "dispatch", callId, job, tiles: boxes.length });
    const started = performance.now();
    const output = await screen(boxes, labels.concern, labels.benign, crop);
    const sectors: SectorScore[] = ids.map((id, i) => ({ id, ...output.results[i] }));
    emit({
      type: "result",
      callId,
      worker: output.worker,
      roundTripMs: Math.round(performance.now() - started),
      sectors,
    });
    return { output, sectors };
  }

  async function screenScene(input: Record<string, unknown>) {
    const labels = readLabels(input);
    const batches = Array.from({ length: SECTOR_IDS.length / BATCH }, (_, i) =>
      SECTOR_IDS.slice(i * BATCH, (i + 1) * BATCH),
    );
    const done = await Promise.all(
      batches.map((ids, i) =>
        runOnModal(`Screen batch ${i + 1}/${batches.length}`, ids.map((id) => sectorBox(id)!), labels, ids),
      ),
    );
    const all = done.flatMap((batch) => batch.sectors).sort((a, b) => b.score - a.score);
    all.forEach((sector) => scores.set(sector.id, sector.score));
    return JSON.stringify({ screened: all.length, top: all.slice(0, 20) });
  }

  async function inspectSectors(input: Record<string, unknown>) {
    const labels = readLabels(input);
    const requested = Array.isArray(input.sectors) ? input.sectors.map(String) : [];
    const ids = [...new Set(requested)].filter((id) => sectorBox(id)).slice(0, MAX_INSPECTIONS);
    if (!ids.length) throw new InputError("No valid sector ids. Use A1 to P16.");
    const blocks = await Promise.all(
      ids.map(async (id) => {
        const box = sectorBox(id)!;
        const { output } = await runOnModal(`Inspect ${id}`, [box, ...subBoxes(box, 4)], labels, [id], true);
        const image = Buffer.from(output.crop!).toString("base64");
        const [whole, ...parts] = output.results;
        emit({
          type: "inspection",
          sector: id,
          before: scores.get(id) ?? whole.score,
          after: Math.max(...parts.map((part) => part.score)),
          label: whole.label,
          image,
        });
        return [
          {
            type: "text" as const,
            text: JSON.stringify({ sector: id, whole, subTileScores: parts.map((part) => part.score) }),
          },
          {
            type: "image" as const,
            source: { type: "base64" as const, media_type: "image/jpeg" as const, data: image },
          },
        ];
      }),
    );
    return blocks.flat();
  }

  const messages: Anthropic.Beta.BetaMessageParam[] = [
    {
      role: "user",
      content: [
        { type: "image", source: { type: "base64", media_type: "image/jpeg", data: gridImage } },
        {
          type: "text",
          text: `NOAA aerial image, ${scene.location}, captured ${scene.captured}, the day after Hurricane Ian made landfall. 16 x 16 sectors, A1 top left to P16 bottom right, about ${scene.sectorMetres} m each. Find the sectors that most need human inspection.`,
        },
      ],
    },
  ];

  for (let turn = 1; turn <= MAX_TURNS; turn++) {
    signal?.throwIfAborted();
    emit({ type: "thinking", turn });
    const message = await createMessage({
      model: MODEL,
      max_tokens: 16000,
      system: SYSTEM,
      tools: TOOLS,
      output_config: { effort: "low" },
      cache_control: { type: "ephemeral" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages,
    });
    if (message.stop_reason === "refusal") throw new Error("Claude declined this request.");
    if (message.stop_reason === "max_tokens") throw new Error("Claude's reply was cut off.");

    messages.push({ role: "assistant", content: message.content });
    const uses = message.content.filter((block) => block.type === "tool_use");
    if (!uses.length) {
      messages.push({ role: "user", content: "Continue with a tool call, or call submit_assessment." });
      continue;
    }

    const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
    for (const use of uses) {
      const input = use.input as Record<string, unknown>;
      if (use.name === "submit_assessment") {
        const assessment = input as unknown as Assessment;
        assessment.zones = assessment.zones.filter((zone) => sectorBox(zone.sector)).slice(0, 3);
        emit({ type: "assessment", assessment });
        return assessment;
      }
      emit({
        type: "decision",
        tool: use.name,
        reason: String(input.reason ?? ""),
        detail: [input.sectors, input.concern_labels]
          .filter(Array.isArray)
          .map((list) => list.join(", "))
          .join(" · "),
      });
      signal?.throwIfAborted();
      try {
        const content =
          use.name === "screen_scene" ? await screenScene(input) : await inspectSectors(input);
        results.push({ type: "tool_result", tool_use_id: use.id, content });
      } catch (error) {
        // Bad input goes back to Claude to correct; a Modal failure ends the run.
        if (!(error instanceof InputError)) throw error;
        results.push({
          type: "tool_result",
          tool_use_id: use.id,
          is_error: true,
          content: error.message,
        });
      }
    }
    messages.push({ role: "user", content: results });
  }
  throw new Error(`No assessment after ${MAX_TURNS} turns.`);
}
