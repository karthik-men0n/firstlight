import Anthropic from "@anthropic-ai/sdk";
import { rankImages, type BatchImage } from "@/lib/batch/agent";
import { MAX_IMAGES, MAX_IMAGE_BYTES, type BatchEvent } from "@/lib/batch/types";
import { connectModalImages } from "@/lib/live/modal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Every run spends Modal and Anthropic credit, so allow one at a time.
let running = false;

const refuse = (status: number, message: string) => Response.json({ message }, { status });

function explain(error: unknown): string {
  if (error instanceof Anthropic.AuthenticationError) {
    return 'Claude rejected the key. Run "npm run setup" to replace it.';
  }
  if (error instanceof Anthropic.APIError) return `Claude API: ${error.message}`;
  return error instanceof Error ? error.message : "Unknown error";
}

async function readImages(request: Request): Promise<BatchImage[] | string> {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_IMAGES * MAX_IMAGE_BYTES + 100_000) return "Those images are too large together.";
  const files = (await request.formData()).getAll("images").filter((item): item is File => item instanceof File);
  if (files.length < 2 || files.length > MAX_IMAGES) return `Choose between 2 and ${MAX_IMAGES} images.`;
  const images: BatchImage[] = [];
  for (const file of files) {
    if (file.size > MAX_IMAGE_BYTES) return `${file.name} is too large.`;
    const jpeg = new Uint8Array(await file.arrayBuffer());
    if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) return `${file.name} is not a JPEG.`;
    images.push({ jpeg, base64: Buffer.from(jpeg).toString("base64") });
  }
  return images;
}

export async function POST(request: Request) {
  // A form post from another website would otherwise be able to start a paid run.
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.headers.get("host")) return refuse(403, "Wrong origin.");
  if (running) return refuse(409, "A run is already in progress.");
  running = true;
  let images: BatchImage[] | string;
  try {
    images = await readImages(request);
  } catch {
    images = "The images could not be read.";
  }
  if (typeof images === "string") {
    running = false;
    return refuse(400, images);
  }
  const batch = images;
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const emit = (event: BatchEvent) => {
        if (!request.signal.aborted) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      const started = performance.now();
      try {
        if (!process.env.ANTHROPIC_API_KEY) {
          throw new Error('No Anthropic key yet. Run "npm run setup" to connect.');
        }
        const screenImage = await connectModalImages().catch((error) => {
          throw new Error(`Modal connection failed: ${explain(error)} Run "npm run setup" to connect.`);
        });
        emit({ type: "connected" });
        const client = new Anthropic();
        await rankImages({
          createMessage: (params) => client.beta.messages.create(params, { signal: request.signal }),
          screenImage,
          images: batch,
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
