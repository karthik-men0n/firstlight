// Runs the warm sequential-versus-parallel Modal benchmark using the keys in
// .env.local. Writes src/data/benchmark.json. Run with: npm run benchmark
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const windows = process.platform === "win32";
const modal = path.join(root, ".venv", windows ? "Scripts" : "bin", windows ? "modal.exe" : "modal");
const envFile = path.join(root, ".env.local");

if (!existsSync(modal)) {
  console.error('Modal CLI is not installed. Run "npm run setup" first.');
  process.exit(1);
}
if (!existsSync(envFile)) {
  console.error('No .env.local found. Run "npm run setup" first.');
  process.exit(1);
}

const saved = parseEnv(readFileSync(envFile, "utf8"));
if (!saved.MODAL_TOKEN_ID || !saved.MODAL_TOKEN_SECRET) {
  console.error("Modal credentials are missing from .env.local. Run \"npm run setup\" again.");
  process.exit(1);
}

const result = spawnSync(
  modal,
  ["run", "modal_app/firstlight_modal.py::benchmark"],
  {
    cwd: root,
    stdio: "inherit",
    env: {
      ...process.env,
      MODAL_TOKEN_ID: saved.MODAL_TOKEN_ID,
      MODAL_TOKEN_SECRET: saved.MODAL_TOKEN_SECRET,
      PYTHONUTF8: "1",
    },
  },
);

process.exit(result.status ?? 1);
