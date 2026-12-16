# Two-minute demo script

Use a live run for the recording. Numbers in Claude's findings can change between runs; narrate the mechanism, then point at whatever the run actually returns.

## Before recording

- [ ] `npm run start` is serving <http://localhost:3000> and the deployed Modal worker shows four tasks (`modal app list`).
- [ ] Make the GitHub repository public or invite the judges. It is currently private.
- [ ] Close other GPU-heavy apps; leave about $2.16/hour of warm T4 capacity running only for the recording window.
- [ ] Rehearse once so the page is warm. Do not show `.env.local` or the terminal.

## Script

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
- Do not call the scene Sanibel or the causeway. It is one NOAA tile in Cape Coral, Lee County, Florida.
- Do not claim a four-GPU speed-up from a run that used one container. Use the measured benchmark numbers above or read the current **Benchmark** dialog.
- Mention that end-to-end latency is 19–24 seconds, not under ten.
- Mention that each run spends Modal and Anthropic credit and the local demo has no login.
