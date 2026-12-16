"""Synthesize demo narration with edge-tts (pip install edge-tts)."""

from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path

import edge_tts


async def synthesize(item: dict, voice: str, rate: str, target: Path, semaphore: asyncio.Semaphore) -> None:
    async with semaphore:
        for attempt in range(3):
            try:
                await edge_tts.Communicate(item["text"], voice, rate=rate).save(str(target))
                print(f"tts {item['key']}")
                return
            except Exception as error:  # noqa: BLE001
                if attempt == 2:
                    raise RuntimeError(f"TTS failed for {item['key']}: {error}") from error
                await asyncio.sleep(1.5 * (attempt + 1))


async def main() -> None:
    root = Path(__file__).resolve().parent.parent
    script = json.loads((root / "demo" / "narration.json").read_text(encoding="utf-8"))
    output = root / "demo" / ".build" / "audio"
    output.mkdir(parents=True, exist_ok=True)

    items = [
        {"key": f"{section}-{item['id']}", "text": item["text"]}
        for section in ("story", "batch")
        for item in script[section]
    ]
    semaphore = asyncio.Semaphore(4)
    await asyncio.gather(
        *(
            synthesize(item, script["voice"], script["rate"], output / f"{item['key']}.mp3", semaphore)
            for item in items
        )
    )


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except Exception as error:  # noqa: BLE001
        print(error, file=sys.stderr)
        sys.exit(1)
