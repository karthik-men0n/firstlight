// Records the narrated FIRSTLIGHT demo videos from the production build.
//
// Prerequisites: ffmpeg + ffprobe on PATH, Chrome, and edge-tts in .venv
// (python -m pip install edge-tts). Start the production server first:
//   npm run start -- -p 3005
// Then run:
//   npm run record-demo

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEMO = path.join(ROOT, "demo");
const BUILD = path.join(DEMO, ".build");
const AUDIO = path.join(BUILD, "audio");
const RAW = path.join(BUILD, "raw");
const BASE_URL = process.argv[2] || process.env.DEMO_URL || "http://127.0.0.1:3005";
const CHROME =
  process.env.CHROME_PATH ||
  (process.platform === "win32"
    ? "C:/Program Files/Google/Chrome/Application/chrome.exe"
    : undefined);
const VIEWPORT = { width: 1920, height: 1080 };
const FPS = 25;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const sleepUntil = async (epoch) => {
  const remaining = epoch - Date.now();
  if (remaining > 0) await sleep(remaining);
};

function run(command, args, { quiet = false } = {}) {
  const result = spawnSync(command, args, {
    cwd: ROOT,
    encoding: "utf8",
    stdio: quiet ? "pipe" : "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const detail = [result.stderr, result.stdout].filter(Boolean).join("\n").trim();
    throw new Error(`${command} exited with ${result.status}${detail ? `:\n${detail}` : ""}`);
  }
  return result.stdout ?? "";
}

function probeDuration(file) {
  const out = spawnSync(
    "ffprobe",
    ["-v", "error", "-show_entries", "format=duration", "-of", "default=nk=1:nw=1", file],
    { cwd: ROOT, encoding: "utf8" },
  );
  if (out.status !== 0) throw new Error(`Could not read duration of ${file}: ${out.stderr}`);
  return Number(out.stdout.trim());
}

function formatClock(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

function srtTime(seconds) {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const rest = ms % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(rest).padStart(3, "0")}`;
}

function writeSrt(lines, file) {
  const body = lines
    .map(
      (line, i) =>
        `${i + 1}\n${srtTime(line.offset)} --> ${srtTime(line.offset + line.dur + 0.12)}\n${line.text}\n`,
    )
    .join("\n");
  fs.writeFileSync(file, body, "utf8");
}

async function buildAudio(lines, duration, wavPath, srtPath) {
  const args = ["-y", "-hide_banner", "-loglevel", "error"];
  for (const line of lines) args.push("-i", line.file);

  const filters = lines.map(
    (line, i) =>
      `[${i}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,adelay=${Math.max(0, Math.round(line.offset * 1000))}:all=1[a${i}]`,
  );
  const mixed = lines.map((_, i) => `[a${i}]`).join("");
  filters.push(
    `${mixed}amix=inputs=${lines.length}:duration=longest:dropout_transition=0:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,apad=pad_dur=2,atrim=duration=${duration.toFixed(3)},aresample=48000[out]`,
  );

  args.push(
    "-filter_complex",
    filters.join(";"),
    "-map",
    "[out]",
    "-ar",
    "48000",
    "-ac",
    "2",
    "-c:a",
    "pcm_s16le",
    wavPath,
  );
  run("ffmpeg", args, { quiet: true });
  writeSrt(lines, srtPath);
}

function encodeVideo(raw, audio, output, { duration, thumbnailAt, thumbnail }) {
  const fadeOutStart = Math.max(0, duration - 0.85);
  const videoFilter = [
    `fps=${FPS}`,
    "scale=1920:1080:flags=lanczos",
    "format=yuv420p",
    "fade=t=in:st=0:d=0.45",
    `fade=t=out:st=${fadeOutStart.toFixed(3)}:d=0.8`,
  ].join(",");
  run(
    "ffmpeg",
    [
      "-y",
      "-hide_banner",
      "-loglevel",
      "error",
      "-i",
      raw,
      "-i",
      audio,
      "-vf",
      videoFilter,
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-c:v",
      "libx264",
      "-preset",
      "medium",
      "-crf",
      "18",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-movflags",
      "+faststart",
      "-t",
      duration.toFixed(3),
      output,
    ],
    { quiet: true },
  );
  if (thumbnail) {
    run(
      "ffmpeg",
      [
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-ss",
        Math.max(0, thumbnailAt).toFixed(3),
        "-i",
        output,
        "-frames:v",
        "1",
        "-q:v",
        "2",
        thumbnail,
      ],
      { quiet: true },
    );
  }
}

function ensureAudio() {
  fs.mkdirSync(AUDIO, { recursive: true });
  const script = JSON.parse(fs.readFileSync(path.join(DEMO, "narration.json"), "utf8"));
  const missing = ["story", "batch"].some((section) =>
    script[section].some((item) => !fs.existsSync(path.join(AUDIO, `${section}-${item.id}.mp3`))),
  );
  if (!missing) return script;
  console.log("Synthesizing narration with edge-tts...");
  run(".venv/Scripts/python.exe", ["scripts/synthesize_narration.py"]);
  return script;
}

function loadLines(script, section) {
  return script[section].map((item) => {
    const file = path.join(AUDIO, `${section}-${item.id}.mp3`);
    return { ...item, file, dur: probeDuration(file) };
  });
}

async function dragSlider(page, index, startAt) {
  await sleepUntil(startAt);
  const slider = page.locator('input[type="range"]').nth(index);
  const box = await slider.boundingBox();
  if (!box) return;
  const y = box.y + box.height * 0.5;
  const x0 = box.x + box.width * 0.1;
  const x1 = box.x + box.width * 0.82;
  await page.mouse.move(x0, y);
  await page.mouse.down();
  for (let step = 1; step <= 24; step++) {
    await page.mouse.move(x0 + ((x1 - x0) * step) / 24, y, { steps: 2 });
    await page.waitForTimeout(65);
  }
  await page.mouse.up();
}

async function scrollFor(page, until, pixels) {
  while (Date.now() < until - 350) {
    await page.mouse.wheel(0, pixels);
    await sleep(Math.min(650, Math.max(180, until - Date.now() - 300)));
  }
}

async function newRecording(browser, name) {
  const dir = path.join(RAW, `${name}-${Date.now()}`);
  fs.mkdirSync(dir, { recursive: true });
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    recordVideo: { dir, size: VIEWPORT },
  });
  const videoEpoch = Date.now();
  const page = await context.newPage();
  return { context, page, videoEpoch };
}

async function recordStory(browser, script) {
  console.log("Recording story demo...");
  const items = loadLines(script, "story");
  const plan = [];
  let cursor = 0;
  for (const item of items) {
    const beatDuration = Math.max(item.target, 0.65 + item.dur + 0.9);
    plan.push({ ...item, sceneOffset: cursor, beatDuration });
    cursor += beatDuration;
  }
  const tail = 1.2;
  const sceneDuration = cursor + tail;

  const { context, page, videoEpoch } = await newRecording(browser, "story");
  await page.goto(`${BASE_URL}/story`, { waitUntil: "networkidle", timeout: 60_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(
    () => Array.from(document.images).every((image) => image.complete && image.naturalWidth > 0),
    null,
    { timeout: 30_000 },
  );
  await page.waitForTimeout(350);

  const sceneBase = Date.now() + 1200;
  await sleepUntil(sceneBase);
  const lines = plan.map((beat) => ({
    ...beat,
    offset: (sceneBase - videoEpoch) / 1000 + beat.sceneOffset + 0.65,
  }));

  for (let i = 0; i < plan.length; i++) {
    const beat = plan[i];
    const beatStart = sceneBase + beat.sceneOffset * 1000;
    await sleepUntil(beatStart);
    if (i > 0) await page.keyboard.press("PageDown");
    if (beat.beat === 13 || beat.beat === 14) {
      await dragSlider(page, beat.beat - 13, beatStart + 950);
    }
  }

  await sleepUntil(sceneBase + sceneDuration * 1000);
  const video = page.video();
  await context.close();
  const raw = await video.path();
  const rawDuration = probeDuration(raw);

  const wav = path.join(BUILD, "story-narration.wav");
  const srt = path.join(DEMO, "firstlight-demo.srt");
  const output = path.join(DEMO, "firstlight-demo.mp4");
  const thumbnail = path.join(DEMO, "firstlight-demo-thumbnail.jpg");
  await buildAudio(lines, rawDuration, wav, srt);
  encodeVideo(raw, wav, output, {
    duration: rawDuration,
    thumbnailAt: (sceneBase - videoEpoch) / 1000 + plan[11].sceneOffset + 2.2,
    thumbnail,
  });
  console.log(`story demo: ${formatClock(rawDuration)} -> ${path.relative(ROOT, output)}`);
  return { lines, duration: rawDuration };
}

async function recordBatch(browser, script) {
  console.log("Recording multi-image batch demo...");
  const items = loadLines(script, "batch");
  const { context, page, videoEpoch } = await newRecording(browser, "batch");
  await page.goto(`${BASE_URL}/batch`, { waitUntil: "networkidle", timeout: 60_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.getByRole("button", { name: /Use 8 NOAA images/i }).click();
  await page.getByRole("button", { name: /Rank 8 images/i }).waitFor({ timeout: 30_000 });
  await page.waitForFunction(() => document.querySelectorAll("figure").length === 8, null, {
    timeout: 30_000,
  });
  await page.waitForTimeout(500);

  const lines = [];
  const cue = (item, at) => {
    const line = { ...item, offset: (at - videoEpoch) / 1000 };
    lines.push(line);
    return at;
  };

  const readyAt = Date.now();
  const t1 = readyAt + 500;
  cue(items[0], t1);

  await sleepUntil(t1 + items[0].dur * 1000 + 900);
  const clickAt = Date.now();
  await page.getByRole("button", { name: /Rank 8 images/i }).click();
  const t2 = clickAt + 800;
  cue(items[1], t2);

  await page.getByText(/of work finished in/i).first().waitFor({ timeout: 60_000 });
  const screenedAt = Date.now();
  const t3 = Math.max(screenedAt + 500, t2 + items[1].dur * 1000 + 650);
  await sleepUntil(t3);
  cue(items[2], t3);

  const t4 = t3 + items[2].dur * 1000 + 650;
  await sleepUntil(t4);
  cue(items[3], t4);

  await page.waitForFunction(
    () => /^Finished in/.test((document.querySelector('[aria-live="polite"]')?.textContent || "").trim()),
    null,
    { timeout: 120_000 },
  );
  const doneAt = Date.now();
  const t5 = Math.max(doneAt + 650, t4 + items[3].dur * 1000 + 650);
  await sleepUntil(t5);
  cue(items[4], t5);

  await sleepUntil(t5 + 700);
  await page.evaluate(() =>
    document.querySelector("#affected-areas")?.scrollIntoView({ behavior: "smooth", block: "start" }),
  );
  await sleep(1150);

  const t6 = t5 + items[4].dur * 1000 + 650;
  await sleepUntil(t6);
  cue(items[5], t6);
  await scrollFor(page, t6 + items[5].dur * 1000 - 350, 58);

  const t7 = t6 + items[5].dur * 1000 + 650;
  await sleepUntil(t7);
  cue(items[6], t7);
  await page.evaluate(() =>
    document.querySelector("#closer-look")?.scrollIntoView({ behavior: "smooth", block: "start" }),
  );
  await sleep(1150);
  await scrollFor(page, t7 + items[6].dur * 1000 - 350, 72);

  const t8 = t7 + items[6].dur * 1000 + 650;
  await sleepUntil(t8);
  cue(items[7], t8);
  await sleep(900);
  await page.mouse.wheel(0, 70);

  const endAt = t8 + items[7].dur * 1000 + 1400;
  await sleepUntil(endAt);

  const video = page.video();
  await context.close();
  const raw = await video.path();
  const rawDuration = probeDuration(raw);

  const wav = path.join(BUILD, "batch-narration.wav");
  const srt = path.join(DEMO, "firstlight-batch-demo.srt");
  const output = path.join(DEMO, "firstlight-batch-demo.mp4");
  const thumbnail = path.join(DEMO, "firstlight-batch-demo-thumbnail.jpg");
  await buildAudio(lines, rawDuration, wav, srt);
  encodeVideo(raw, wav, output, {
    duration: rawDuration,
    thumbnailAt: (t6 + 1900 - videoEpoch) / 1000,
    thumbnail,
  });
  console.log(`batch demo: ${formatClock(rawDuration)} -> ${path.relative(ROOT, output)}`);
  return { lines, duration: rawDuration };
}

function writeScript(script, story, batch) {
  const rows = (lines) =>
    lines
      .map(
        (line) =>
          `| ${formatClock(line.offset)}–${formatClock(line.offset + line.dur)} | ${line.beat ? `Beat ${String(line.beat).padStart(2, "0")}` : `Line ${line.id}`} | ${line.text} |`,
      )
      .join("\n");
  const body = `# FIRSTLIGHT demo voiceover script

Voice: **${script.voice}** · rate **${script.rate}** · generated with \`edge-tts\`.
The narration text lives in \`demo/narration.json\`; \`scripts/record-demo.mjs\` records the screen, mixes these lines at the recorded timestamps, and exports the MP4 and SRT files.

## Main story demo — ${formatClock(story.duration)}

Source page: \`/story\` · file: \`demo/firstlight-demo.mp4\`

| Time | Beat | Narration |
|---|---|---|
${rows(story.lines)}

## Multi-image batch demo — ${formatClock(batch.duration)}

Source page: \`/batch\` · file: \`demo/firstlight-batch-demo.mp4\` · recorded from a real Modal + Claude run.

| Time | Line | Narration |
|---|---|---|
${rows(batch.lines)}

## Accuracy guardrails

- Say **candidate**, **possible**, or **rank for a closer look** — never confirmed damage.
- The story's opening before/after is Fort Myers Beach; the live investigation and batch samples are separate NOAA post-storm scenes.
- Warm screening speed-up is measured for GPU screening only (3.8×, 1.6s vs 6.1s). End-to-end live runs include Claude planning and ranking.
- The story replays a recorded 17.5-second run. The batch clip records one fresh live run, so its wording avoids exact image numbers and timings that can change.
- P6 and M6 look like houses under construction in the December 2021 before images; the agent never saw those before images.
`;
  fs.writeFileSync(path.join(DEMO, "voiceover-script.md"), body, "utf8");
}

async function main() {
  fs.mkdirSync(BUILD, { recursive: true });
  fs.mkdirSync(RAW, { recursive: true });
  const script = ensureAudio();
  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--disable-background-timer-throttling", "--disable-renderer-backgrounding"],
  });
  try {
    const story = await recordStory(browser, script);
    const batch = await recordBatch(browser, script);
    writeScript(script, story, batch);
    console.log(`wrote ${path.relative(ROOT, path.join(DEMO, "voiceover-script.md"))}`);
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
