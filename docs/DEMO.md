# Two-minute demo

The `/story` page is the recommended route for the two-minute video. It replays a real recorded run, so it makes no Modal or Claude calls and does not depend on a GPU cold start. A live-run script is kept below as a fallback.

**Submission video:** `demo/firstlight-submission.mp4` (1:59) joins the story with the live multi-image run.

Rendered narrated clips are in `demo/`: `firstlight-demo.mp4` (2:17 story walkthrough), `firstlight-batch-demo.mp4` (1:14 live multi-image demo), and `voiceover-script.md`. Re-record both with `npm run record-demo` while the production server is running on port 3005.

## Recorded story route — recommended

Open <http://localhost:3000/story>. The story has **15 snap-aligned beats**, one clean landing point per narration step. There is no navigation bar; only a thin reading-progress line at the top.

### Controls

| Action | Control |
|---|---|
| Next beat | One mouse-wheel / trackpad gesture down, or `Space`, `↓`, `→`, `PageDown` |
| Previous beat | One mouse-wheel / trackpad gesture up, or `↑`, `←`, `PageUp` |
| First / last beat | `Home` / `End` |
| Before/after sliders | Drag horizontally. After a pointer drag, focus returns to the story so the next key continues it |
| Keyboard on a focused slider | `←` / `→` adjust the comparison; `Space`, `PageDown`, `↓` continue the story; `Escape` releases focus |

One wheel gesture or key press advances exactly one beat. A wheel lock stays active until the trackpad/wheel stream has been quiet for 200 ms, so long inertial swipes cannot jump two beats. `prefers-reduced-motion` disables the transitions and animations.

### 120-second shot list

| Time | Beat | On screen | Narration cue |
|---|---|---|---|
| 0:00–0:07 | 01 · Situation | Fort Myers Beach, December 2021 | “After a hurricane, the hard question is not what happened. It is where to look first.” |
| 0:07–0:14 | 02 · Situation | Wipe to the same streets after Ian | “Then Hurricane Ian arrived. Same streets, two days after landfall.” |
| 0:14–0:20 | 03 · Situation | After image, 452 images copy | “One NOAA flight returned 452 large images. Somebody has to study every one.” |
| 0:20–0:26 | 04 · Situation | After image, tighter crop | “The hard part is not seeing. It is deciding what deserves attention first.” |
| 0:26–0:33 | 05 · Task | Cape Coral image, no grid | “So take one of those images — Cape Coral, the day after landfall.” |
| 0:33–0:40 | 06 · Task | 256 counter sweeps the grid | “Check all of it. Two hundred and fifty-six sectors. No skipping water, trees or empty ground.” |
| 0:40–0:47 | 07 · Task | Three zones light up | “Give people a short list: three places at most, with evidence, doubts and what to check.” |
| 0:47–0:55 | 08 · Action | Claude’s search labels | “Claude decides what to look for: collapsed houses, debris, roofs torn off — contrasted with intact homes and construction.” |
| 0:55–1:03 | 09 · Action | Four GPU bars fill; heatmap spreads | “Modal puts the image on four T4 GPUs. All 256 sectors scored in one point two seconds.” |
| 1:03–1:11 | 10 · Action | Four full-resolution crops appear | “A high score is not an answer. Claude asks for closer looks at the four sectors it doubts.” |
| 1:11–1:19 | 11 · Action | Three zone badges; M6 crop dims to ruled out | “Three to check. One ruled out. M6 looks like a house still being built.” |
| 1:19–1:26 | 12 · Result | Headline: 17.5 seconds | “From a whole neighbourhood to three places in 17.5 seconds. Warm screening was 3.8 times faster across four GPUs — 1.6 seconds instead of 6.1.” |
| 1:26–1:39 | 13 · Result | P6 slider — drag right | “Its first choice was P6. But nine months earlier that lot was empty, so it was probably still being built. The agent never saw the before picture.” |
| 1:39–1:47 | 14 · Result | M6 slider — drag right | “M6 is the same story: an empty field before, which fits what the agent concluded after looking closer.” |
| 1:47–2:00 | 15 · Result | Closing line and **Run it live** | “FIRSTLIGHT does not replace the people who decide. It gets them to the right picture sooner. Next, we give the agent the before picture too.” |

## Live-run fallback

Use this only if you want to show a fresh run. Numbers in Claude’s findings change between runs; narrate the mechanism, then point at what the run actually returns.

### Before recording

- [ ] `npm run start` is serving <http://localhost:3000> and the deployed Modal worker shows four tasks (`modal app list`).
- [ ] Make the GitHub repository public or invite the judges. It is currently private.
- [ ] Leave about $2.16/hour of warm T4 capacity running only for the recording window.
- [ ] Rehearse once so the page is warm. Do not show `.env.local` or the terminal.

### Script

| Time | Picture | Say |
|---|---|---|
| 0:00–0:12 | Idle dashboard, NOAA aerial image | “After a hurricane, teams get thousands of aerial images. The hard question is not what happened — it is where to look first.” |
| 0:12–0:25 | Click **Start live investigation**; timer runs, Claude plans | “FIRSTLIGHT is a live agent. Claude sees the whole scene and decides what possible damage to search for — here, damaged roofs, debris and fallen trees, contrasted with intact homes and construction.” |
| 0:25–0:45 | Scores spread across map, four worker cells light up | “Modal splits the image into 256 sectors and screens them on four T4 GPUs with CLIP. You can see each batch return and which container did the work. These scores only rank sectors for a closer look — they are not damage probabilities.” |
| 0:45–1:10 | Claude requests reinspection; white outlines and full-resolution crops appear | “Scores bunch together, so Claude investigates its own uncertainty. It picks the sectors it doubts, Modal returns full-resolution crops and 16 sub-tile scores, and Claude can change its mind. In this run it checked four sectors and ruled some out as construction or ordinary storm debris.” |
| 1:10–1:32 | Assessment cards; numbered map badges | “What comes back is short and evidence-backed: up to three candidate zones, what is visible, what a person should check, and what was ruled out. There is no pre-storm image, so a human still verifies every finding.” |
| 1:32–1:48 | Open **Benchmark** | “We measured the worker honestly. Warm sequential screening took 6.06 seconds; the same eight batches fanned across four containers took 1.60 seconds — a 3.8-times speed-up. A cold first fan-out took 11.8 seconds.” |
| 1:48–2:00 | Close modal, back to assessment | “End to end this run took about twenty seconds, so we have not hit ten seconds yet. But the agent already knows where to send people first — and every second we remove from that loop matters.” |

## Accuracy guardrails

- Say **candidate**, **possible**, **rank for a closer look** — never “confirmed damage”.
- In the live app, the scene is one NOAA tile in Cape Coral, Lee County, Florida — not Sanibel or the causeway. The story’s opening before/after is Fort Myers Beach; keep the two locations distinct.
- Do not claim a four-GPU speed-up from a run that used one container. Use the measured benchmark numbers or read the current **Benchmark** dialog.
- The story’s P6 point is important: the wreckage is real, but the December 2021 image shows an empty lot, so it was probably a house under construction. The live agent does not see before pictures.
- Mention that end-to-end live latency is 19–24 seconds, not under ten. The story replays a recorded 17.5-second run; the 3.8× figure is warm screening only.
- Mention that each live run spends Modal and Anthropic credit and the local demo has no login. The recorded story costs nothing.
