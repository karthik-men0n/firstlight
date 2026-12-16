// Connects FIRSTLIGHT to Modal and Claude: takes both keys, checks them, saves
// them to .env.local (ignored by git) and deploys the GPU worker.
// Run with: npm run setup
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import Anthropic from "@anthropic-ai/sdk";
import { mergeEnv, parseAnthropicKey, parseModalToken } from "./keys.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const windows = process.platform === "win32";
const bin = (name) =>
  path.join(root, ".venv", windows ? "Scripts" : "bin", windows ? `${name}.exe` : name);
const envFile = path.join(root, ".env.local");

function fail(message) {
  console.error(`\n${message}`);
  process.exit(1);
}

function run(command, args, options = {}) {
  return spawnSync(command, args, { cwd: root, stdio: "inherit", ...options });
}

/** Reads one line without showing it. */
function askHidden(question) {
  process.stdout.write(question);
  const { stdin } = process;
  stdin.setRawMode(true);
  stdin.setEncoding("utf8");
  stdin.resume();
  return new Promise((resolve) => {
    let value = "";
    const onData = (chunk) => {
      for (const char of chunk) {
        if (char === "\u0003") {
          stdin.setRawMode(false);
          process.stdout.write("\n");
          process.exit(130);
        }
        if (char === "\r" || char === "\n") {
          stdin.off("data", onData);
          stdin.setRawMode(false);
          stdin.pause();
          process.stdout.write(value ? " received\n" : "\n");
          return resolve(value.trim());
        }
        value = char === "\u007f" || char === "\b" ? value.slice(0, -1) : value + char;
      }
    };
    stdin.on("data", onData);
  });
}

if (!process.stdin.isTTY) fail("Run this in a terminal so you can paste your keys: npm run setup");

// 1. Local tools and imagery
if (!existsSync(bin("modal"))) {
  console.log("Installing the Modal command-line tool...");
  if (!existsSync(bin("python")) && run(windows ? "python" : "python3", ["-m", "venv", ".venv"]).status !== 0) {
    fail("Could not create a Python environment. Install Python 3.11 or newer, then try again.");
  }
  if (run(bin("python"), ["-m", "pip", "install", "-q", "modal", "pillow", "numpy"]).status !== 0) {
    fail("Could not install the Modal tool.");
  }
}
if (!existsSync(path.join(root, "scripts", ".cache", "20220929aC0820430w264330n.tif"))) {
  console.log("Fetching the NOAA image (8.4 MB)...");
  for (const script of ["prepare_imagery.py", "prepare_live_scene.py"]) {
    if (run(bin("python"), [path.join("scripts", script)]).status !== 0) fail("Could not prepare the image.");
  }
}

// 2. Both keys
const existing = existsSync(envFile) ? readFileSync(envFile, "utf8") : "";
const saved = parseEnv(existing);
console.log("\nPaste each key and press Enter. Nothing you paste is shown.");
console.log("Press Enter on its own to keep a key you have already saved.\n");

console.log("1. Modal token, from https://modal.com/settings/tokens");
console.log("   You can paste the whole 'modal token set ...' command.");
const modalInput = await askHidden("   Modal token: ");
let { id, secret } = parseModalToken(modalInput);
if (id && !secret) secret = parseModalToken(await askHidden("   Token secret (starts with as-): ")).secret;
if (!modalInput) ({ MODAL_TOKEN_ID: id, MODAL_TOKEN_SECRET: secret } = saved);
if (!id || !secret) fail("That is not a full Modal token. It has an ID starting ak- and a secret starting as-.");

console.log("\n2. Anthropic API key, from https://platform.claude.com/settings/keys");
const claudeInput = await askHidden("   Anthropic key: ");
const apiKey = claudeInput ? parseAnthropicKey(claudeInput) : saved.ANTHROPIC_API_KEY;
if (!apiKey) fail("That is not an Anthropic API key. It starts with sk-ant-.");

// 3. Check both before saving anything
const modalEnv = {
  ...process.env,
  MODAL_TOKEN_ID: id,
  MODAL_TOKEN_SECRET: secret,
  PYTHONUTF8: "1", // Modal prints symbols that older Windows consoles reject
};
process.stdout.write("\nChecking Modal... ");
const check = run(bin("modal"), ["app", "list"], { env: modalEnv, stdio: "pipe", encoding: "utf8" });
if (check.status !== 0) fail(`Modal did not accept the token.\n${(check.stderr || check.stdout).trim()}`);
console.log("connected");

process.stdout.write("Checking Claude... ");
try {
  await new Anthropic({ apiKey, authToken: null }).models.retrieve("claude-opus-5-5");
} catch (error) {
  fail(
    error instanceof Anthropic.AuthenticationError
      ? "Anthropic did not accept the key."
      : `Could not reach Claude: ${error.message}`,
  );
}
console.log("connected");

writeFileSync(
  envFile,
  mergeEnv(existing, { MODAL_TOKEN_ID: id, MODAL_TOKEN_SECRET: secret, ANTHROPIC_API_KEY: apiKey }),
  { mode: 0o600 },
);
console.log("Saved to .env.local, which git ignores.");

// 4. Deploy
console.log("\nDeploying the GPU worker to Modal. The first time takes a few minutes.\n");
if (run(bin("modal"), ["deploy", "modal_app/firstlight_modal.py"], { env: modalEnv }).status !== 0) {
  fail("The keys are saved, but the worker did not deploy. The reason is above.");
}
console.log("\nReady. Start the app with: npm run dev");
