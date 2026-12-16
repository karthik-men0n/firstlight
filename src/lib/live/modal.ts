import { ModalClient } from "modal";
import type { Box } from "./grid";
import type { TileScore, WorkerInfo } from "./events";

export const MODAL_APP = "firstlight";
export const MODAL_CLASS = "Screener";

export interface ScreenResult {
  results: TileScore[];
  crop: Uint8Array | null;
  worker: WorkerInfo;
}

export type ScreenFn = (
  boxes: Box[],
  concern: string[],
  benign: string[],
  returnFirstCrop?: boolean,
) => Promise<ScreenResult>;

/**
 * Looks up the deployed GPU class. Credentials come from `modal setup`
 * (~/.modal.toml) or MODAL_TOKEN_ID / MODAL_TOKEN_SECRET. Each call becomes one
 * Modal input; concurrent calls are spread across GPU containers.
 */
async function connectWorker() {
  const client = new ModalClient();
  const cls = await client.cls.fromName(MODAL_APP, MODAL_CLASS);
  return cls.instance();
}

export async function connectModal(): Promise<ScreenFn> {
  const screen = (await connectWorker()).method("screen");
  return (boxes, concern, benign, returnFirstCrop = false) =>
    screen.remote([boxes, concern, benign, returnFirstCrop]);
}

export interface ImageResult {
  results: TileScore[];
  crops: { index: number; jpeg: Uint8Array }[];
  worker: WorkerInfo;
  startedAt: number;
  finishedAt: number;
}

export type ScreenImageFn = (jpeg: Uint8Array, concern: string[], benign: string[]) => Promise<ImageResult>;

/** One call per image; Modal spreads concurrent calls across the GPU containers. */
export async function connectModalImages(): Promise<ScreenImageFn> {
  const screenImage = (await connectWorker()).method("screen_image");
  return async (jpeg, concern, benign) => {
    const output = await screenImage.remote([jpeg, concern, benign]);
    // Millisecond timestamps are too big for 32 bits, so the SDK returns BigInts.
    return { ...output, startedAt: Number(output.startedAt), finishedAt: Number(output.finishedAt) };
  };
}
