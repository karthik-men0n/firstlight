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
export async function connectModal(): Promise<ScreenFn> {
  const client = new ModalClient();
  const cls = await client.cls.fromName(MODAL_APP, MODAL_CLASS);
  const screen = (await cls.instance()).method("screen");
  return (boxes, concern, benign, returnFirstCrop = false) =>
    screen.remote([boxes, concern, benign, returnFirstCrop]);
}
