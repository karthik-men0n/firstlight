# FIRSTLIGHT

**An AI agent that decides where people should look first after a hurricane.**

FIRSTLIGHT screens every sector of a post-hurricane aerial image on Modal GPUs, then lets Claude investigate its own uncertainty: it requests full-resolution reinspection of the sectors it doubts, can rule candidates out, and returns up to three zones for human review. Built for the Modal general track of the UK AI Agents Lab Pre-Christmas Hack.

**[Watch the two-minute demo](demo/firstlight-submission.mp4)**

![FIRSTLIGHT live interface](docs/screenshot.png)

## What the agent decides, what runs on Modal, what comes back

```mermaid
sequenceDiagram
    participant B as Browser
    participant N as Next.js server
    participant C as Claude
    participant M as Modal (T4 GPUs)
    B->>N: Start live investigation
    N->>C: NOAA overview with sector labels + tools
    C->>N: screen_scene(what to look for)
    par 8 batches of 32 sectors
        N->>M: Screener.screen(...)
        M-->>N: Scores, container ID, GPU timing
    end
    N->>C: Top 20 sectors
    C->>N: inspect_sectors(the sectors it doubts)
    N->>M: Full-resolution crop + 16 sub-tiles each
    M-->>N: Crops and scores
    N->>C: Crops
    C->>N: submit_assessment(0–3 zones + ruled out)
    N-->>B: Every event streamed live (NDJSON)
```

| Part | Where | File |
|---|---|---|
| GPU worker: CLIP ViT-L/14 fp16, up to 4 T4 containers | Modal | `modal_app/firstlight_modal.py` |
| Connection to Modal using the official JavaScript SDK | Next.js server | `src/lib/live/modal.ts` |
| Agent loop and tools | Next.js server | `src/lib/live/agent.ts` |
| Streaming API route | Next.js server | `src/app/api/investigate/route.ts` |
| Live interface | Browser | `src/components/live/` |
| Multi-image triage | Browser + Next.js + Modal | `src/components/batch/`, `src/lib/batch/`, `src/app/api/batch/` |
| NOAA tile fetch + overview assets | Python / Pillow | `scripts/prepare_live_scene.py` |

The worker has no public URL. The server finds the deployed class by name using your Modal credentials. Container IDs, GPU names, cold-start status and inference timings shown on the page are read inside the Modal containers. The map only shows containers that actually returned work.

## Measured results (16 Dec 2026)

The benchmark is in [`src/data/benchmark.json`](src/data/benchmark.json) and is also shown in the app under **Benchmark**. It uses the same CLIP ViT-L/14 fp16 model, labels and 256 inputs in both arms, one warm-up fan-out, then five warm runs on T4 GPUs:

| Metric | Measured |
|---|---:|
| Sequential screening (one batch at a time, warm) | **6.06 s** |
| Parallel screening (8 batches fanned out, warm) | **1.60 s** |
| Measured warm speed-up | **3.8×** |
| GPU containers that did work in the parallel arm | **4** |
| Cold first fan-out (container start + model load + screening) | **11.81 s** |

End-to-end live runs measured in the browser took **19.2 s, 21.3 s and 23.5 s** across four GPU containers, including Claude planning, screening, four full-resolution reinspections and writing the assessment. An earlier run took 33.1 s: no containers were being kept warm, and the first one to start finished every batch before any others were ready. **The end-to-end path misses the original ten-second target; the benchmark above measures GPU screening only.**

These runs kept four T4 containers warm (`MIN_CONTAINERS = 4`), so the batches spread across all four straight away. The default is now `MIN_CONTAINERS = 0`: GPUs start only when needed, which costs nothing while idle but makes the first run slower. To repeat these results, set it to 4 and redeploy; at $0.00015 per T4 GPU-second, the warm pool costs about **$2.16/hour** of GPU time until you set it back. Each container handles one batch at a time, which is Modal's default; `@modal.concurrent(max_inputs=1, target_inputs=1)` only states it explicitly.

## Run it

Needs Python 3.11+, Node 22+, a [Modal token](https://modal.com/settings/tokens) and an [Anthropic API key](https://platform.claude.com/settings/keys).

```bash
npm install
npm run setup   # asks for both keys, checks them, fetches the NOAA tile, deploys the worker
npm run dev     # http://localhost:3000
```

`npm run setup` saves keys to `.env.local` (gitignored). Run it again to change a key or redeploy. The dev server listens only on `127.0.0.1`; add authentication and a spend cap before exposing it publicly.

Useful commands:

```bash
npm run benchmark   # warm sequential vs parallel Modal benchmark -> src/data/benchmark.json
npm run record-demo # narrated demo videos -> demo/*.mp4 (start the production server first)
npm run check       # typecheck + unit tests + production build
npm run build && npm run start
```

## Demo videos

- [`demo/firstlight-demo.mp4`](demo/firstlight-demo.mp4) — 2:17 narrated walkthrough of the recorded `/story` route, following the shot list in `docs/DEMO.md`. It makes no Modal or Claude calls.
- [`demo/firstlight-batch-demo.mp4`](demo/firstlight-batch-demo.mp4) — 1:14 live multi-image demo of `/batch`, including a real Modal + Claude run, red/yellow priorities, and enlarged source-image close-ups.
- The separate voiceover script is in [`demo/voiceover-script.md`](demo/voiceover-script.md), with machine-readable narration in `demo/narration.json` and matching `.srt` subtitles beside each video.

`npm run record-demo` uses a production server on `http://127.0.0.1:3005`, Chrome, `ffmpeg`/`ffprobe`, and `edge-tts` installed in `.venv` (`python -m pip install edge-tts`). Intermediate files go to the gitignored `demo/.build/` folder.

`npm run benchmark` uses the Modal credentials already saved in `.env.local`. It creates an ephemeral Modal app, runs the benchmark, and writes the report. Stop the deployed app first if your workspace GPU quota is tight; the deployed four-container pool and the benchmark pool together ask for eight T4s.

## What the interface shows

- **Mission brief:** Cape Coral, Florida; NOAA NGS Hurricane Ian aerial assessment imagery captured 29 Sep 2022; 16 × 16 grid; ~0.3 m source pixels; ~88 m sectors.
- **Live run:** the real timer, Claude's actual decisions and tool inputs, progressive sector scores as Modal batches return, inspected-sector outlines, final review-zone badges, full-resolution crops, and observed container activity.
- **Assessment:** Claude's summary, 0–3 candidate zones with evidence, a concrete check and confidence, plus sectors it ruled out after closer inspection.
- **Method & safeguards:** what is live versus what it cannot tell you, CLIP limitations, runtime, cost and human-review limits.
- **Benchmark:** measured sequential versus parallel screening and cold-start time.

**Several images at once:** <http://localhost:3000/batch> takes 2 to 8 images. Claude looks at all of them and chooses what to search for, Modal runs one GPU job per image in parallel (`Screener.screen_image`), and Claude ranks which to open first. Claude also points to one 8 × 8 sector in each source image. The overview shows the affected areas with red (**open first**) and yellow (**check next**) priorities; scrolling to the next section shows enlarged source-image crops around those sectors, with no generated pixels. The timeline uses timestamps recorded inside the containers. In measured runs on 16 Dec 2026, eight images took 1.8 s on four warm T4s for 6.0 s of work, and about 18–19 s end to end including Claude. The eight sample images are NOAA post-storm pictures from 29 and 30 September 2022; their coordinates are in `src/data/samples.json`.

**Story:** <http://localhost:3000/story> is a scrolling Situation, Task, Action, Result presentation. It replays one recorded run (`src/data/story-run.json`), so it makes no Modal or Claude calls. The story is split into **15 snap-aligned beats** (one viewport per narration step) with no navigation bar: scroll, use one mouse-wheel/trackpad gesture per beat, or press `Space` / `↓` / `→` / `PageDown` (`↑` / `←` / `PageUp` to go back, `Home` / `End` for the ends). A thin line at the top shows reading progress. Animations run when a beat becomes active, so counters and GPU bars never freeze halfway. Pointer-dragging a before/after slider returns focus to the story, so the next `Space`, `PageDown` or arrow key continues the story; a keyboard-focused slider keeps `←` / `→` for adjusting the comparison, and `Escape` releases it. Its "before" pictures are USDA NAIP images from December 2021, read from [NOAA Digital Coast](https://coastalimagery.blob.core.windows.net/digitalcoast/FL_NAIP_2021_9572/index.html). The Fort Myers Beach "after" picture is NOAA flight `20220930b`. The agent itself does not see any "before" pictures.

See [`docs/DEMO.md`](docs/DEMO.md) for a two-minute recording script and accuracy guardrails.

## Limits — please keep these visible

- CLIP scores **rank sectors for a closer look**. They are not damage probabilities and have not been validated against ground truth.
- There is no pre-storm image, so every finding is a candidate that needs human verification. Construction sites, bare slabs and storm damage can look alike from above.
- The demo covers **one 4,707 px NOAA tile** in Cape Coral, Lee County, Florida — not a whole disaster or a live event.
- The agent may return fewer than three zones, or none, when the evidence is thin. Lowering concern after a closer look is treated as a good result.
- The benchmark excludes Claude planning, image upload, reinspection crops and browser streaming. Cold starts are reported separately because they dominate short jobs.
- Four warm T4 containers cost roughly $2.16/hour at the example rate. Each live run also spends Anthropic credit. The local server allows one run at a time.
- Emergency professionals remain responsible for tasking and deployment decisions.

## Imagery and provenance

- Source: NOAA National Geodetic Survey, Hurricane Ian aerial assessment imagery, flight `20220929a`, tile `20220929aC0820430w264330n.tif` (4,707 × 4,707 RGB GeoTIFF, sha256 `3e48a16e…16c2b`).
- Archive: <https://stormscdn.ngs.noaa.gov/downloads/20220929a_RGB.tar> (only the tile's byte range is fetched).
- Coordinates and pixel size are read from the GeoTIFF's own tags: 26.7187° N, 82.0687° W; ≈0.30 m/pixel; ≈88 m sectors.
- `scripts/prepare_live_scene.py` creates `public/imagery/scene-overview.jpg` and the sector-labelled `scene-grid.jpg` that Claude sees. No generative imagery or inpainting is used.
- The eight batch samples in `public/samples/` are NOAA NGS post-storm aerial pictures from flights `20220929a`, `20220930a` and `20220930b`; their coordinates are listed in `src/data/samples.json`. Their close-ups are cropped from the uploaded source pixels by the browser.
- NOAA-produced U.S. federal imagery is generally public domain in the US, subject to attribution and any third-party terms; verify before reuse.
- Landing page: <https://oceanservice.noaa.gov/news/sep22/ngs-storm-imagery-ian.html> · Viewer: <https://storms.ngs.noaa.gov/storms/ian/index.html>
