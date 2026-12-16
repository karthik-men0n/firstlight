"""Fetch one NOAA GeoTIFF tile and build the live scene's overview assets.

Only the selected tile's byte range is downloaded from NOAA's public tar
archive. Coordinates and pixel size come from the file's own GeoTIFF tags.
Usage: python scripts/prepare_live_scene.py
"""
import hashlib
import json
import urllib.request
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

Image.MAX_IMAGE_PIXELS = None
ROOT = Path(__file__).resolve().parents[1]
TILE = "20220929aC0820430w264330n.tif"
GRID = 16
ARCHIVE = "https://stormscdn.ngs.noaa.gov/downloads/20220929a_RGB.tar"
OFFSET = 2_249_166_336
SIZE = 8_409_908
SHA256 = "3e48a16e61b4b15e169a8d2b516dafb134c791be9b95656be436e3b67ae16c2b"
CACHE = ROOT / "scripts" / ".cache"


def fetch_tile() -> Path:
    CACHE.mkdir(parents=True, exist_ok=True)
    target = CACHE / TILE
    if target.exists() and hashlib.sha256(target.read_bytes()).hexdigest() == SHA256:
        return target
    print(f"Fetching NOAA tile {TILE} ({SIZE / 1_000_000:.1f} MB byte range)...")
    request = urllib.request.Request(
        ARCHIVE,
        headers={"User-Agent": "FIRSTLIGHT/0.1", "Range": f"bytes={OFFSET}-{OFFSET + SIZE - 1}"},
    )
    with urllib.request.urlopen(request, timeout=120) as response:
        data = response.read()
    if len(data) != SIZE or hashlib.sha256(data).hexdigest() != SHA256:
        raise RuntimeError("NOAA tile download was incomplete or failed its checksum.")
    target.write_bytes(data)
    return target


source = Image.open(fetch_tile())
scale_x, scale_y, _ = source.tag_v2[33550]
_, _, _, west, north, _ = source.tag_v2[33922]
size = source.size[0]
lat, lon = north - scale_y * size / 2, west + scale_x * size / 2

out = ROOT / "public" / "imagery"
overview = source.convert("RGB").resize((1568, 1568), Image.Resampling.LANCZOS)
overview.save(out / "scene-overview.jpg", quality=88)

# The agent sees the same overview with sector names drawn on it.
draw = ImageDraw.Draw(overview)
font = ImageFont.load_default(16)
for i in range(GRID):
    line = round(i * 1568 / GRID)
    draw.line([(line, 0), (line, 1568)], fill=(120, 220, 200))
    draw.line([(0, line), (1568, line)], fill=(120, 220, 200))
    for row in range(GRID):
        draw.text((line + 4, round(row * 1568 / GRID) + 3), f"{'ABCDEFGHIJKLMNOP'[i]}{row + 1}",
                  fill="white", font=font, stroke_width=2, stroke_fill="black")
overview.save(out / "scene-grid.jpg", quality=85)

meta = {
    "tile": TILE,
    "sourceSize": size,
    "latitude": round(lat, 4),
    "longitude": round(lon, 4),
    "metresPerPixel": round(scale_y * 111_000, 2),
    "sectorMetres": round(scale_y * 111_000 * size / GRID),
    "location": "Cape Coral, Florida",
    "region": "Lee County · Gulf Coast",
    "captured": "29 Sep 2022",
    "credit": "NOAA National Geodetic Survey",
}
(ROOT / "src" / "data" / "scene.json").write_text(json.dumps(meta, indent=2) + "\n")
print(json.dumps(meta, indent=2))
