"""FIRSTLIGHT's Modal app: parallel GPU screening of aerial imagery.

Deploy:     modal deploy modal_app/firstlight_modal.py
Smoke test: modal run modal_app/firstlight_modal.py::main
Benchmark:  modal run modal_app/firstlight_modal.py::benchmark

The Next.js server looks up the deployed class by name and calls `screen` once
per batch, so Modal fans the batches out across GPU containers. There is no
public URL: callers need this workspace's Modal credentials.

Scores are zero-shot CLIP similarities. They rank tiles for a closer look; they
are not probabilities of damage.
"""

from __future__ import annotations

import io
import json
import os
import time
from pathlib import Path

import modal

APP_NAME = "firstlight"
MODEL_ID = "openai/clip-vit-large-patch14"
GPU = "T4"
MAX_CONTAINERS = 4
# 0 means GPUs start only when needed and stop after scaledown_window idle seconds.
# Set this to 4 and redeploy before a demo or benchmark to keep four T4s warm; at
# $0.00015 per T4 GPU-second that costs about $2.16/hour of GPU time, used or not.
MIN_CONTAINERS = 0
SCENE_PATH = "/root/scene.tif"
LOCAL_SCENE = (
    Path(__file__).resolve().parent.parent
    / "scripts" / ".cache" / "20220929aC0820430w264330n.tif"
)


def download_model() -> None:
    from transformers import CLIPModel, CLIPProcessor

    CLIPModel.from_pretrained(MODEL_ID)
    CLIPProcessor.from_pretrained(MODEL_ID)


# Weights are baked into the image, so a cold start never waits on a download.
image = (
    modal.Image.debian_slim(python_version="3.11")
    .pip_install("torch==2.5.1", "transformers==4.46.3", "pillow==11.0.0", "numpy<2")
    .run_function(download_model)
    .add_local_file(LOCAL_SCENE, SCENE_PATH)
)

app = modal.App(APP_NAME, image=image)


@app.cls(
    gpu=GPU,
    min_containers=MIN_CONTAINERS,
    max_containers=MAX_CONTAINERS,
    scaledown_window=300,
    timeout=300,
)
@modal.concurrent(max_inputs=1, target_inputs=1)
class Screener:
    @modal.enter()
    def load(self) -> None:
        import torch
        from PIL import Image
        from transformers import CLIPModel, CLIPProcessor

        started = time.perf_counter()
        Image.MAX_IMAGE_PIXELS = None
        self.torch = torch
        self.model = CLIPModel.from_pretrained(MODEL_ID, torch_dtype=torch.float16)
        self.model = self.model.to("cuda").eval()
        self.processor = CLIPProcessor.from_pretrained(MODEL_ID)
        self.scene = Image.open(SCENE_PATH).convert("RGB")
        self.gpu_name = torch.cuda.get_device_name(0)
        self.load_ms = round((time.perf_counter() - started) * 1000)
        self.batches_served = 0

    @modal.method()
    def screen(self, boxes: list, concern: list, benign: list, return_first_crop: bool = False) -> dict:
        """Score [x0, y0, x1, y1] source-pixel boxes against two sets of text labels.

        Labels come from the agent, so it decides what to look for in each call.
        """
        crops = [self.scene.crop(tuple(int(v) for v in box)) for box in boxes]
        results, inference_ms = self._score(crops, concern, benign)

        first_crop = self._jpeg(crops[0], 768) if return_first_crop else None
        return {"results": results, "crop": first_crop, "worker": self._worker(inference_ms)}

    @modal.method()
    def screen_image(self, data: bytes, concern: list, benign: list, grid: int = 8, keep: int = 2) -> dict:
        """Score one whole uploaded JPEG as a grid x grid set of sectors.

        One call per image, so several images run on several GPUs at once.
        Returns every sector's score and the highest-scoring `keep` crops.
        """
        from PIL import Image

        started_at = time.time()
        picture = Image.open(io.BytesIO(data), formats=["JPEG"])
        width, height = picture.size
        if width * height > 20_000_000 or min(width, height) < grid * 8:
            raise ValueError("Image must be at most 20 megapixels and at least 64 pixels wide and high.")
        picture = picture.convert("RGB")
        crops = [
            picture.crop(
                (
                    width * col // grid,
                    height * row // grid,
                    width * (col + 1) // grid,
                    height * (row + 1) // grid,
                )
            )
            for row in range(grid)
            for col in range(grid)
        ]
        results, inference_ms = self._score(crops, concern, benign)
        ranked = sorted(range(len(results)), key=lambda i: results[i]["score"], reverse=True)
        return {
            "results": results,
            "crops": [{"index": i, "jpeg": self._jpeg(crops[i], 384)} for i in ranked[:keep]],
            "worker": self._worker(inference_ms),
            # Container clock, so the page can show which images overlapped.
            "startedAt": round(started_at * 1000),
            "finishedAt": round(time.time() * 1000),
        }

    def _jpeg(self, picture, size: int) -> bytes:
        buffer = io.BytesIO()
        picture.resize((size, size)).save(buffer, "JPEG", quality=88)
        return buffer.getvalue()

    def _score(self, crops: list, concern: list, benign: list) -> tuple[list, int]:
        torch = self.torch
        started = time.perf_counter()
        labels = [f"an aerial photo of {text}" for text in [*concern, *benign]]
        inputs = self.processor(
            text=labels, images=crops, return_tensors="pt", padding=True, truncation=True
        ).to("cuda")
        inputs["pixel_values"] = inputs["pixel_values"].half()
        with torch.inference_mode():
            probs = self.model(**inputs).logits_per_image.float().softmax(dim=-1).cpu()
        inference_ms = round((time.perf_counter() - started) * 1000)

        results = []
        for row in probs.tolist():
            best = max(range(len(row)), key=row.__getitem__)
            results.append(
                {
                    "score": round(sum(row[: len(concern)]), 4),
                    "label": [*concern, *benign][best],
                    "labelScore": round(row[best], 4),
                }
            )

        self.batches_served += 1
        return results, inference_ms

    def _worker(self, inference_ms: int) -> dict:
        # Read inside the container, so the UI can show where the work ran.
        return {
            "containerId": os.environ.get("MODAL_TASK_ID", "unknown"),
            "region": os.environ.get("MODAL_REGION", "unknown"),
            "gpu": self.gpu_name,
            "inferenceMs": inference_ms,
            "modelLoadMs": self.load_ms,
            "coldStart": self.batches_served == 1,
        }


CONCERN = ["a house with a damaged roof", "scattered storm debris", "fallen trees"]
BENIGN = ["an intact house", "a construction site", "grass", "water", "a road"]


def scene_batches(size: int = 32) -> list[list[list[int]]]:
    edge = 4707
    cuts = [round(i * edge / 16) for i in range(17)]
    boxes = [
        [cuts[c], cuts[r], cuts[c + 1], cuts[r + 1]] for r in range(16) for c in range(16)
    ]
    return [boxes[i : i + size] for i in range(0, len(boxes), size)]


@app.local_entrypoint()
def main() -> None:
    result = Screener().screen.remote(scene_batches()[0], CONCERN, BENIGN)
    print(json.dumps({"worker": result["worker"], "first": result["results"][:3]}, indent=2))


@app.local_entrypoint()
def benchmark(runs: int = 5) -> None:
    """Same model, batches and labels: one at a time, then fanned out. Warm only."""
    screener = Screener()
    batches = scene_batches()

    def fan_out() -> tuple[float, int]:
        started = time.perf_counter()
        out = list(
            screener.screen.map(batches, kwargs={"concern": CONCERN, "benign": BENIGN})
        )
        return time.perf_counter() - started, len({o["worker"]["containerId"] for o in out})

    cold, _ = fan_out()
    fan_out()
    sequential, parallel, used = [], [], []
    for _ in range(runs):
        started = time.perf_counter()
        for batch in batches:
            screener.screen.remote(batch, CONCERN, BENIGN)
        sequential.append(time.perf_counter() - started)
        seconds, containers = fan_out()
        parallel.append(seconds)
        used.append(containers)

    median = lambda values: sorted(values)[len(values) // 2]  # noqa: E731
    report = {
        "measuredAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "gpu": GPU,
        "tiles": sum(map(len, batches)),
        "runs": runs,
        "firstRunMs": round(cold * 1000),
        "sequentialMs": round(median(sequential) * 1000),
        "parallelMs": round(median(parallel) * 1000),
        "containersUsed": max(used),
    }
    target = Path(__file__).resolve().parent.parent / "src" / "data" / "benchmark.json"
    target.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2))
