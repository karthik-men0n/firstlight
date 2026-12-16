import { readFile } from "node:fs/promises";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { investigate } from "@/lib/live/agent";
import type { LiveEvent } from "@/lib/live/events";
import { MODAL_APP, MODAL_CLASS, connectModal } from "@/lib/live/modal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Every run spends Modal and Anthropic credit, so allow one at a time.
let running = false;

function explain(error: unknown): string {
  if (error instanceof Anthropic.AuthenticationError) {
    return 'Claude rejected the key. Run "npm run setup" to replace it.';
  }
  if (error instanceof Anthropic.APIError) return `Claude API: ${error.message}`;
  return error instanceof Error ? error.message : "Unknown error";
}

export async function POST(request: Request) {
  if (running) return Response.json({ message: "A run is already in progress." }, { status: 409 });
  running = true;
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const emit = (event: LiveEvent) => {
        if (!request.signal.aborted) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      const started = performance.now();
      try {
        if (!process.env.ANTHROPIC_API_KEY) {
          throw new Error('No Anthropic key yet. Run "npm run setup" to connect.');
        }
        const screen = await connectModal().catch((error) => {
          throw new Error(`Modal connection failed: ${explain(error)} Run "npm run setup" to connect.`);
        });
        emit({ type: "connected", app: MODAL_APP, cls: MODAL_CLASS });
        const gridImage = await readFile(
          path.join(process.cwd(), "public", "imagery", "scene-grid.jpg"),
          "base64",
        );
        const client = new Anthropic();
        await investigate({
          createMessage: (params) => client.beta.messages.create(params, { signal: request.signal }),
          screen,
          gridImage,
          emit,
          signal: request.signal,
        });
        emit({ type: "done", totalMs: Math.round(performance.now() - started) });
      } catch (error) {
        emit({ type: "error", message: explain(error) });
      } finally {
        running = false;
        if (!request.signal.aborted) controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" },
  });
}
