# FIRSTLIGHT

An agent that decides where human reviewers should look first in aerial imagery taken after a hurricane. Built for the Modal general track of the UK AI Agents Lab Pre-Christmas Hack.

## What the agent decides, what runs on Modal, what comes back

```mermaid
sequenceDiagram
    participant B as Browser
    participant N as Next.js server
    participant C as Claude
    participant M as Modal (T4 GPUs)
    B->>N: Start investigation
    N->>C: Overview image and tools
    C->>N: screen_scene(what to look for)
    par 8 batches of 32 sectors
        N->>M: Screener.screen(...)
        M-->>N: Scores, container ID, GPU timing
    end
    N->>C: Top 20 sectors
    C->>N: inspect_sectors(the ones it doubts)
    N->>M: Full-resolution crop and 16 sub-tiles each
    M-->>N: Crops and scores
    N->>C: Crops
    C->>N: submit_assessment (0-3 zones, plus sectors ruled out)
    N-->>B: Every step, streamed live
```

| Part | Where | File |
|---|---|---|
| GPU worker (CLIP ViT-L/14, up to 4 T4 containers) | Modal | `modal_app/firstlight_modal.py` |
| Connection to Modal (official JavaScript SDK) | Next.js server | `src/lib/live/modal.ts` |
| Agent loop and tools | Next.js server | `src/lib/live/agent.ts` |
| Live page | Browser | `src/components/live/LiveInvestigation.tsx` |

The worker has no public URL. The server finds the deployed class by name using your Modal credentials. The container IDs and timings on the page are read inside the Modal containers.

## Run it

Needs Python 3.11+, Node 22+, a [Modal token](https://modal.com/settings/tokens) and an [Anthropic API key](https://platform.claude.com/settings/keys).

```bash
npm install
npm run setup   # asks for both keys, checks them, deploys the GPU worker
npm run dev     # http://localhost:3000
```

Setup saves the keys to `.env.local`, which git ignores. Run it again to change a key or redeploy.

The smoke test and the benchmark use Modal's own login, so run `modal setup` once first (the tool is in `.venv/Scripts` on Windows, `.venv/bin` elsewhere). The benchmark compares one batch at a time with all batches in parallel and writes `src/data/benchmark.json`.

```bash
modal run modal_app/firstlight_modal.py::main
modal run modal_app/firstlight_modal.py::benchmark
```

Each run spends Modal and Anthropic credit. The dev server only listens on this machine; add a login before hosting it publicly.

## Limits

- CLIP scores rank sectors for a closer look. They are not damage probabilities and have not been validated against ground truth.
- There is no pre-storm image, so every finding is a candidate that needs human verification.
- The scene is one NOAA tile from 29 September 2022 in Lee County, Florida.

Imagery: NOAA National Geodetic Survey.
