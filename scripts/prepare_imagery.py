#!/usr/bin/env python3
"""Reproducibly prepare FIRSTLIGHT's NOAA imagery assets and demo scenario.

The raw source is one 4,707 x 4,707 RGB GeoTIFF from NOAA's public Hurricane
Ian aerial assessment archive. NOAA distributes each flight as an uncompressed
tar; this script fetches only the byte range for the selected tile using HTTP
Range requests. Nothing is generated or synthesized -- the dashboard image and
the reinspection crop both come directly from that capture.

Usage:
    python scripts/prepare_imagery.py

Requires: pillow, numpy.
"""

from __future__ import annotations

import hashlib
import json
import math
import sys
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

Image.MAX_IMAGE_PIXELS = None

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "scripts" / ".cache"
PUBLIC_IMAGERY = ROOT / "public" / "imagery"
DATA_DIR = ROOT / "src" / "data"

SOURCE_TAR = "https://stormscdn.ngs.noaa.gov/downloads/20220929a_RGB.tar"
SOURCE_TILE = "20220929aC0820430w264330n.tif"
SOURCE_OFFSET = 2_249_166_336
SOURCE_SIZE = 8_409_908
SOURCE_SHA256 = "3e48a16e61b4b15e169a8d2b516dafb134c791be9b95656be436e3b67ae16c2b"

# Pixel boxes are in the 4,707 x 4,707 source tile (origin: top-left).
OVERVIEW_BOX = (1600, 700, 4000, 3100)  # 2,400 x 2,400 px
REINSPECTION_BOX = (3550, 1600, 3700, 1750)  # exact sector N7, 150 x 150 px

OUTPUT_SIZE = 1800
ZOOM_OUTPUT_SIZE = 1024
COLS = "ABCDEFGHIJKLMNOP"


def fetch_source_tile() -> Path:
    CACHE.mkdir(parents=True, exist_ok=True)
    destination = CACHE / SOURCE_TILE
    if destination.exists():
        digest = hashlib.sha256(destination.read_bytes()).hexdigest()
        if digest == SOURCE_SHA256:
            return destination
        destination.unlink()

    print(f"Fetching {SOURCE_TILE} ({SOURCE_SIZE / 1_000_000:.1f} MB byte range)...")
    request = urllib.request.Request(
        SOURCE_TAR,
        headers={
            "User-Agent": "FIRSTLIGHT-demo-preparation/0.1",
            "Range": f"bytes={SOURCE_OFFSET}-{SOURCE_OFFSET + SOURCE_SIZE - 1}",
        },
    )
    with urllib.request.urlopen(request, timeout=120) as response:
        data = response.read()
    if len(data) != SOURCE_SIZE:
        raise RuntimeError(f"Short read: got {len(data)} bytes, expected {SOURCE_SIZE}")
    digest = hashlib.sha256(data).hexdigest()
    if digest != SOURCE_SHA256:
        raise RuntimeError(f"Source checksum mismatch: {digest}")
    destination.write_bytes(data)
    return destination


def luminance(rgb: np.ndarray) -> np.ndarray:
    return 0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2]


def gradient_magnitude(lum: np.ndarray) -> np.ndarray:
    gy, gx = np.gradient(lum)
    return np.sqrt(gx * gx + gy * gy)


def normalise(values: np.ndarray, low: float, high: float) -> np.ndarray:
    lo = float(values.min())
    hi = float(values.max())
    if math.isclose(lo, hi):
        return np.full_like(values, (low + high) / 2, dtype=float)
    return low + (values - lo) / (hi - lo) * (high - low)


def base_tile_scores(overview: Image.Image) -> dict[str, float]:
    """Cheap, explainable visual salience used ONLY for the demo heatmap.

    This is deliberately not presented as a damage classifier. It rewards
    bright built surfaces, local contrast and edge density so the illustrative
    signal broadly follows human-made structure in the scene. Candidate
    findings are anchored to visually checked sectors in the scenario below.
    """
    arr = np.asarray(overview.convert("RGB"), dtype=float)
    h, w, _ = arr.shape
    cell_w = w / 16
    cell_h = h / 16
    raw: dict[str, float] = {}
    for row in range(16):
        for col in range(16):
            x0, x1 = round(col * cell_w), round((col + 1) * cell_w)
            y0, y1 = round(row * cell_h), round((row + 1) * cell_h)
            tile = arr[y0:y1, x0:x1]
            lum = luminance(tile)
            edges = gradient_magnitude(lum)
            bright_fraction = float(np.mean(lum > 165))
            raw[f"{COLS[col]}{row + 1}"] = (
                0.48 * float(np.mean(edges)) / 18.0
                + 0.32 * float(np.std(lum)) / 42.0
                + 0.58 * bright_fraction
            )
    values = np.array(list(raw.values()), dtype=float)
    normalised = normalise(values, 0.08, 0.68)
    return {key: float(value) for key, value in zip(raw.keys(), normalised)}


def nested_sub_scores(crop: Image.Image) -> list[float]:
    """Eight-by-eight sub-tile signals from the actual N7 pixels."""
    arr = np.asarray(crop.convert("RGB"), dtype=float)
    h, w, _ = arr.shape
    values: list[float] = []
    for row in range(8):
        for col in range(8):
            x0, x1 = round(col * w / 8), round((col + 1) * w / 8)
            y0, y1 = round(row * h / 8), round((row + 1) * h / 8)
            tile = arr[y0:y1, x0:x1]
            lum = luminance(tile)
            edges = gradient_magnitude(lum)
            values.append(
                0.62 * float(np.clip((np.mean(lum) - 82) / 75, 0, 1.3))
                + 0.38 * float(np.clip(np.mean(edges) / 15, 0, 1.3))
            )
    normalised = normalise(np.array(values), 0.16, 0.94)
    grid = normalised.reshape(8, 8)
    smoothed = grid.copy()
    for r in range(8):
        for c in range(8):
            r0, r1 = max(0, r - 1), min(8, r + 2)
            c0, c1 = max(0, c - 1), min(8, c + 2)
            smoothed[r, c] = 0.72 * grid[r, c] + 0.28 * float(grid[r0:r1, c0:c1].mean())
    return [round(float(v), 3) for v in smoothed.reshape(-1)]


# Hand-authored, visually checked scenario anchors. Coordinates refer to the
# sectors printed on the 16 x 16 overview grid. Confidence values describe the
# demonstration agent's candidate signal, not a measured probability of damage.
OVERRIDES: dict[str, dict[str, object]] = {
    "N7": {
        "score": 0.92,
        "confidence": 0.54,
        "category": "structural",
        "note": "Pale slab with irregular material along its edge; could be a bare pad or debris.",
    },
    "N11": {
        "score": 0.86,
        "confidence": 0.81,
        "category": "structural",
        "note": "Slab-like footprint with irregular debris around the perimeter.",
    },
    "M15": {
        "score": 0.80,
        "confidence": 0.74,
        "category": "structural",
        "note": "Mottled roof surface with branches and light debris in the yard.",
    },
    "K6": {
        "score": 0.71,
        "confidence": 0.56,
        "category": "debris",
        "note": "Light framing and scattered material beside a residence.",
    },
    "M6": {
        "score": 0.64,
        "confidence": 0.44,
        "category": "uncertain",
        "note": "Small bright cluster near the road; may be debris, a vehicle, or equipment.",
    },
    "O7": {
        "score": 0.58,
        "confidence": 0.39,
        "category": "uncertain",
        "note": "Uniform pale pad beside the road; could be a clean slab.",
    },
    "O11": {"score": 0.52, "confidence": 0.67, "category": "debris"},
    "P11": {"score": 0.56, "confidence": 0.72, "category": "structural"},
    "N12": {"score": 0.45, "confidence": 0.76, "category": "clear"},
    "L6": {"score": 0.57, "confidence": 0.65, "category": "debris"},
}


def build_sectors(base_scores: dict[str, float]) -> list[dict[str, object]]:
    uncertain = {"N7", "K6", "M6", "O7"}
    sectors: list[dict[str, object]] = []
    for row in range(16):
        for col in range(16):
            sector_id = f"{COLS[col]}{row + 1}"
            score = base_scores[sector_id]
            confidence = round(min(0.94, 0.5 + score * 0.42), 2)
            category = "clear" if score < 0.5 else "debris" if score < 0.7 else "structural"
            note = None
            override = OVERRIDES.get(sector_id)
            if override:
                score = float(override.get("score", score))
                confidence = float(override.get("confidence", confidence))
                category = str(override.get("category", category))
                note = override.get("note")
            if sector_id in uncertain and not override:
                category = "uncertain"
            sector: dict[str, object] = {
                "id": sector_id,
                "col": col,
                "row": row,
                "score": round(float(score), 3),
                "confidence": round(float(confidence), 2),
                "category": category,
                "worker": (col + row * 3) % 4,
                "wave": row // 2,
                "withinWave": (row % 2) * 16 + col,
            }
            if note:
                sector["note"] = note
            sectors.append(sector)
    return sectors


def build_scenario(
    overview: Image.Image, nested_scores: list[float], source_digest: str
) -> dict[str, object]:
    sectors = build_sectors(base_tile_scores(overview))
    return {
        "id": "ian-20220929-sanibel",
        "name": "Hurricane Ian · Sanibel Island",
        "shortName": "Sanibel Island",
        "provenance": {
            "title": "Hurricane Ian — Sanibel Island aerial assessment",
            "location": "Sanibel Island, Florida",
            "region": "Lee County · Gulf Coast",
            "coordinates": "26.4323° N · 82.0422° W",
            "capturedAt": "2022-09-29",
            "capturedLabel": "29 Sep 2022",
            "collector": "NOAA National Geodetic Survey",
            "source": "NOAA NGS Hurricane Ian aerial assessment imagery",
            "sourceUrl": "https://oceanservice.noaa.gov/news/sep22/ngs-storm-imagery-ian.html",
            "viewerUrl": "https://storms.ngs.noaa.gov/storms/ian/index.html",
            "license": "NOAA-produced U.S. federal imagery. Verify attribution and any third-party terms before reuse.",
            "credit": "Imagery: NOAA National Geodetic Survey",
            "imageWidth": OUTPUT_SIZE,
            "imageHeight": OUTPUT_SIZE,
            "groundSampleDistance": "≈18 cm source pixels",
            "notes": (
                "Direct crop from NOAA flight 20220929a, source tile "
                f"{SOURCE_TILE} (sha256 {source_digest[:16]}…), resampled for the dashboard. "
                "No generative imagery. Coordinates are approximate."
            ),
        },
        "image": "/imagery/sanibel-overview.jpg",
        "zoomImage": "/imagery/sanibel-n7-reinspection.jpg",
        "sectors": sectors,
        "zones": [
            {
                "id": "A",
                "priority": 1,
                "sectorId": "N7",
                "severity": "critical",
                "finding": "Possible structure loss / debris field",
                "evidence": (
                    "Exposed slab with irregular pale debris along its edge. "
                    "Reinspection resolved a bare-pad ambiguity and raised confidence from 54% to 87%."
                ),
                "action": "Request structural search and damage assessment",
                "confidence": 0.87,
                "initialConfidence": 0.54,
                "signalStrength": 0.92,
            },
            {
                "id": "B",
                "priority": 2,
                "sectorId": "N11",
                "severity": "high",
                "finding": "Possible structure loss / debris field",
                "evidence": (
                    "Slab-like footprint with irregular material around its perimeter, "
                    "immediately north of an intact home."
                ),
                "action": "Request rapid structural inspection",
                "confidence": 0.81,
                "signalStrength": 0.86,
            },
            {
                "id": "C",
                "priority": 3,
                "sectorId": "M15",
                "adjacentSectorId": "L15",
                "severity": "elevated",
                "finding": "Possible roof-surface damage and yard debris",
                "evidence": (
                    "Mottled roof surface with branches and light debris scattered "
                    "through the yard of a residence."
                ),
                "action": "Request roof and occupant-safety check",
                "confidence": 0.74,
                "signalStrength": 0.80,
            },
        ],
        "uncertainSectorIds": ["N7", "K6", "M6", "O7"],
        "reinspection": {
            "sectorId": "N7",
            "subScores": nested_scores,
            "confidenceBefore": 0.54,
            "confidenceAfter": 0.87,
            "quote": (
                "Sector N7 shows a strong structural signal, but at overview resolution "
                "the pale rectangle could be a bare pad. I need to know whether the irregular "
                "material is debris. Requesting a higher-resolution reinspection."
            ),
            "evidence": (
                "The nested scan concentrates signal along the slab edges and an irregular "
                "pile at the northern edge — more consistent with structure loss and scattered "
                "debris than a clean pad."
            ),
            "residualUncertainty": (
                "No pre-event baseline is available in this demo, so the prior structure and "
                "cause cannot be confirmed. Ground verification is still required."
            ),
            "hypothesis": "Possible structure loss vs. bare concrete pad",
            "refinedFinding": "Likely structure loss with debris field",
        },
        "benchmark": {
            "sequentialMs": 21400,
            "parallelMs": 7550,
            "workers": 4,
            "gpu": "T4",
            "note": (
                "Illustrative demo profile for the animated choreography — not a hardware "
                "measurement. Connect the Modal worker to record real warm and cold timings."
            ),
        },
        "disclaimer": (
            "Research demonstration only. Candidate findings come from a simulated analysis "
            "of real NOAA imagery and require verification by qualified human reviewers. "
            "Do not use for life-safety or deployment decisions."
        ),
    }


def main() -> int:
    source_path = fetch_source_tile()
    PUBLIC_IMAGERY.mkdir(parents=True, exist_ok=True)
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    source = Image.open(source_path).convert("RGB")
    if source.size != (4707, 4707):
        raise RuntimeError(f"Unexpected source dimensions: {source.size}")

    overview_crop = source.crop(OVERVIEW_BOX)
    overview = overview_crop.resize(
        (OUTPUT_SIZE, OUTPUT_SIZE), Image.Resampling.LANCZOS
    )
    overview_path = PUBLIC_IMAGERY / "sanibel-overview.jpg"
    overview.save(overview_path, "JPEG", quality=88, optimize=True, progressive=True)

    zoom_crop = source.crop(REINSPECTION_BOX)
    nested_scores = nested_sub_scores(zoom_crop)
    zoom = zoom_crop.resize(
        (ZOOM_OUTPUT_SIZE, ZOOM_OUTPUT_SIZE), Image.Resampling.LANCZOS
    )
    zoom = ImageEnhance.Contrast(zoom).enhance(1.045)
    zoom = zoom.filter(ImageFilter.UnsharpMask(radius=1.4, percent=72, threshold=2))
    zoom_path = PUBLIC_IMAGERY / "sanibel-n7-reinspection.jpg"
    zoom.save(zoom_path, "JPEG", quality=91, optimize=True, progressive=True)

    source_digest = hashlib.sha256(source_path.read_bytes()).hexdigest()
    scenario = build_scenario(overview_crop, nested_scores, source_digest)
    scenario_path = DATA_DIR / "sanibel.json"
    scenario_path.write_text(
        json.dumps(scenario, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

    provenance = {
        "source": {
            "collector": "NOAA National Geodetic Survey",
            "flight": "20220929a",
            "archive_url": SOURCE_TAR,
            "tile": SOURCE_TILE,
            "byte_range": [SOURCE_OFFSET, SOURCE_OFFSET + SOURCE_SIZE - 1],
            "tile_sha256": source_digest,
            "tile_dimensions": list(source.size),
            "landing_page": "https://oceanservice.noaa.gov/news/sep22/ngs-storm-imagery-ian.html",
            "viewer": "https://storms.ngs.noaa.gov/storms/ian/index.html",
        },
        "overview": {
            "asset": "/imagery/sanibel-overview.jpg",
            "crop_box_in_source_px": list(OVERVIEW_BOX),
            "output_px": [OUTPUT_SIZE, OUTPUT_SIZE],
            "approximate_center": {"lat": 26.4323, "lon": -82.0422},
        },
        "reinspection": {
            "asset": "/imagery/sanibel-n7-reinspection.jpg",
            "sector": "N7",
            "crop_box_in_source_px": list(REINSPECTION_BOX),
            "native_crop_px": [
                REINSPECTION_BOX[2] - REINSPECTION_BOX[0],
                REINSPECTION_BOX[3] - REINSPECTION_BOX[1],
            ],
            "output_px": [ZOOM_OUTPUT_SIZE, ZOOM_OUTPUT_SIZE],
            "note": "Direct crop from the original capture, resampled for display.",
        },
        "handling": (
            "Resampled and contrast-adjusted for display. No generative imagery, no "
            "inpainting, and no content added or removed."
        ),
    }
    (PUBLIC_IMAGERY / "provenance.json").write_text(
        json.dumps(provenance, indent=2) + "\n", encoding="utf-8"
    )

    print(f"Overview: {overview_path.relative_to(ROOT)} ({overview_path.stat().st_size / 1024:.0f} KB)")
    print(f"Reinspection: {zoom_path.relative_to(ROOT)} ({zoom_path.stat().st_size / 1024:.0f} KB)")
    print(f"Scenario: {scenario_path.relative_to(ROOT)} · {len(scenario['sectors'])} sectors")
    print(f"Sub-scores: min={min(nested_scores):.2f} max={max(nested_scores):.2f}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
