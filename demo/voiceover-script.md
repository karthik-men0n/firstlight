# FIRSTLIGHT demo voiceover script

Voice: **en-US-AvaMultilingualNeural** · rate **+4%** · generated with `edge-tts`.
The narration text lives in `demo/narration.json`; `scripts/record-demo.mjs` records the screen, mixes these lines at the recorded timestamps, and exports the MP4 and SRT files.

## Main story demo — 2:17

Source page: `/story` · file: `demo/firstlight-demo.mp4`

| Time | Beat | Narration |
|---|---|---|
| 0:03–0:08 | Beat 01 | After a hurricane, the hard question is not what happened. It is where to look first. |
| 0:10–0:15 | Beat 02 | Then Hurricane Ian arrived. Same streets, two days after landfall. |
| 0:17–0:24 | Beat 03 | One NOAA flight returned four hundred and fifty-two large images. Somebody has to study every one. |
| 0:25–0:30 | Beat 04 | The hard part is not seeing. It is deciding what deserves attention first. |
| 0:31–0:36 | Beat 05 | So take one of those images. Cape Coral, the day after landfall. |
| 0:38–0:45 | Beat 06 | Check all of it. Two hundred and fifty-six sectors. No skipping water, trees, or empty ground. |
| 0:47–0:52 | Beat 07 | Give people a short list. Three places at most, with evidence, doubts, and what to check. |
| 0:54–1:02 | Beat 08 | Claude decides what to look for. Collapsed houses, debris, roofs torn off — contrasted with intact homes and construction. |
| 1:04–1:11 | Beat 09 | Modal puts the image on four T4 GPUs. All two hundred and fifty-six sectors, scored in one point two seconds. |
| 1:13–1:19 | Beat 10 | A high score is not an answer. Claude asks for closer looks at the four sectors it doubts. |
| 1:21–1:26 | Beat 11 | Three to check. One ruled out. M6 looks like a house still being built. |
| 1:29–1:41 | Beat 12 | From a whole neighborhood to three places, in seventeen point five seconds. Warm screening was three point eight times faster across four GPUs — one point six seconds, instead of six point one. |
| 1:43–1:52 | Beat 13 | Its first choice was P6. But nine months earlier, that lot was empty, so it was probably still being built. The agent never saw the before picture. |
| 1:56–2:03 | Beat 14 | M6 is the same story. An empty field before, which fits what the agent concluded after looking closer. |
| 2:05–2:13 | Beat 15 | FIRSTLIGHT does not replace the people who decide. It gets them to the right picture sooner. Next, we give the agent the before picture too. |

## Multi-image batch demo — 1:14

Source page: `/batch` · file: `demo/firstlight-batch-demo.mp4` · recorded from a real Modal + Claude run.

| Time | Line | Narration |
|---|---|---|
| 0:03–0:13 | Line 01 | A disaster is not one picture. It is hundreds. FIRSTLIGHT now triages several aerial images at once. Here are eight post-hurricane NOAA scenes. |
| 0:14–0:22 | Line 02 | Claude looks at every image, and decides what to search for. Modal sends one GPU job per image in parallel. |
| 0:23–0:31 | Line 03 | All eight images are scored at the same time across four T4 GPUs. Six seconds of work, finished in under two. |
| 0:31–0:38 | Line 04 | The timeline uses timestamps recorded inside each container, so you can see the four GPUs overlap. |
| 0:38–0:45 | Line 05 | Claude then ranks the images for human review. Red means open first. Yellow means check next. |
| 0:46–0:53 | Line 06 | It puts likely wreckage first: flattened beachfront blocks, boats piled against the marina, and flooding around homes. |
| 0:54–1:03 | Line 07 | Scroll to increased resolution, and each affected area opens into an enlarged crop taken directly from the source image. No generated pixels. |
| 1:04–1:10 | Line 08 | Every finding is a candidate that a human still verifies. FIRSTLIGHT gets people to the right picture sooner. |

## Accuracy guardrails

- Say **candidate**, **possible**, or **rank for a closer look** — never confirmed damage.
- The story's opening before/after is Fort Myers Beach; the live investigation and batch samples are separate NOAA post-storm scenes.
- Warm screening speed-up is measured for GPU screening only (3.8×, 1.6s vs 6.1s). End-to-end live runs include Claude planning and ranking.
- The story replays a recorded 17.5-second run. The batch clip records one fresh live run, so its wording avoids exact image numbers and timings that can change.
- P6 and M6 look like houses under construction in the December 2021 before images; the agent never saw those before images.
