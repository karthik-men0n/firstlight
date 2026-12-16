// Re-voices the recorded story demo with SperoTTS and exports a cut under two
// minutes. The picture is reused, so nothing is recorded again.
// Run with: npm run voice            (or: npm run voice -- spero-m1)
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { askHidden, mergeEnv } from "./keys.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const demo = path.join(root, "demo");
const work = path.join(demo, ".build", "spero");
const envFile = path.join(root, ".env.local");
const voice = process.argv[2] ?? "spero-f1";
const api = process.env.SPERO_BASE_URL ?? "https://api.spero.audio/v1";
const TRIM = 2.5; // silent seconds before the first line
const SPEED = 1.13; // brings 2:17 under two minutes

function fail(message) {
  console.error(`\n${message}`);
  process.exit(1);
}

function tool(name, args) {
  const result = spawnSync(name, ["-v", "error", ...args], { encoding: "utf8" });
  if (result.status !== 0) fail(`${name} failed: ${result.stderr || result.error?.message}`);
  return result.stdout.trim();
}
const duration = (file) =>
  Number(tool("ffprobe", ["-show_entries", "format=duration", "-of", "csv=p=0", file]));

const existing = existsSync(envFile) ? readFileSync(envFile, "utf8") : "";
let key = process.env.SPERO_API_KEY ?? parseEnv(existing).SPERO_API_KEY;
const isNew = !key;
if (!key) {
  if (!process.stdin.isTTY) fail("Run this in a terminal so you can paste your key: npm run voice");
  console.log("Paste your SperoTTS API key, from https://spero.audio/dashboard. It is not shown.");
  key = await askHidden("SperoTTS key: ");
}
if (!key || /\s/.test(key)) fail("That does not look like an API key.");

const story = JSON.parse(readFileSync(path.join(demo, "narration.json"), "utf8")).story;
const starts = [...readFileSync(path.join(demo, "firstlight-demo.srt"), "utf8").matchAll(/(\d+):(\d+):(\d+),(\d+) -->/g)].map(
  ([, h, m, s, ms]) => Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms) / 1000,
);
if (starts.length !== story.length) fail("The subtitles and the narration have different numbers of lines.");
const picture = path.join(demo, "firstlight-demo.mp4");
const total = duration(picture);

mkdirSync(work, { recursive: true });
const clips = [];
for (const [i, { text }] of story.entries()) {
  process.stdout.write(`\rVoicing line ${i + 1} of ${story.length}...`);
  const response = await fetch(`${api}/audio/speech`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "spero-v1", input: text, voice, response_format: "wav" }),
    signal: AbortSignal.timeout(120_000),
  }).catch((error) => fail(`Could not reach SperoTTS: ${error.message}`));
  if (response.status === 401 || response.status === 403) {
    fail(`SperoTTS did not accept the key.${isNew ? "" : " Remove SPERO_API_KEY from .env.local to enter another."}`);
  }
  if (!response.ok) fail(`SperoTTS returned ${response.status}: ${(await response.text()).slice(0, 300)}`);
  if (isNew && i === 0) writeFileSync(envFile, mergeEnv(existing, { SPERO_API_KEY: key }), { mode: 0o600 });
  const file = path.join(work, `${i + 1}.wav`);
  writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  const room = (starts[i + 1] ?? total) - starts[i] - 0.3;
  clips.push({ file, start: starts[i], tempo: Math.max(1, duration(file) / room) });
}

console.log("\nBuilding the video...");
const filters = clips.map(
  ({ start, tempo }, i) => `[${i + 1}:a]aresample=48000,atempo=${tempo.toFixed(4)},adelay=${Math.round(start * 1000)}:all=1[c${i}]`,
);
const output = path.join(demo, "firstlight-demo-spero.mp4");
tool("ffmpeg", [
  "-y", "-i", picture, ...clips.flatMap(({ file }) => ["-i", file]),
  "-filter_complex",
  [
    ...filters,
    `${clips.map((_, i) => `[c${i}]`).join("")}amix=inputs=${clips.length}:normalize=0,apad=whole_dur=${total},atrim=${TRIM}:${total},asetpts=PTS-STARTPTS,atempo=${SPEED},loudnorm=I=-16:TP=-1.5[a]`,
    `[0:v]trim=start=${TRIM},setpts=(PTS-STARTPTS)/${SPEED},fps=25[v]`,
  ].join(";"),
  "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
  "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-movflags", "+faststart", output,
]);
const fastest = Math.max(...clips.map(({ tempo }) => tempo));
console.log(`Ready: demo/firstlight-demo-spero.mp4 (${duration(output).toFixed(0)} seconds, voice ${voice})`);
if (fastest > 1.15) console.log("Some lines were sped up to fit. Try another voice if they sound rushed.");
