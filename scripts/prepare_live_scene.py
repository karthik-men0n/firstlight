"""Build the live scene's overview images and metadata from the NOAA GeoTIFF.

Coordinates and pixel size are read from the file's own georeferencing.
Usage: python scripts/prepare_live_scene.py
"""
import json
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

Image.MAX_IMAGE_PIXELS = None
ROOT = Path(__file__).resolve().parents[1]
TILE = "20220929aC0820430w264330n.tif"
GRID = 16

source = Image.open(ROOT / "scripts" / ".cache" / TILE)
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
    "location": "Lee County, Florida",
    "captured": "29 Sep 2022",
    "credit": "NOAA National Geodetic Survey",
}
(ROOT / "src" / "data" / "scene.json").write_text(json.dumps(meta, indent=2) + "\n")
print(json.dumps(meta, indent=2))
