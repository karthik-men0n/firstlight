/** Accepts a bare token or the whole `modal token set ...` command Modal shows. */
export function parseModalToken(text) {
  return {
    id: text.match(/\bak-[A-Za-z0-9]+/)?.[0] ?? null,
    secret: text.match(/\bas-[A-Za-z0-9]+/)?.[0] ?? null,
  };
}

export function parseAnthropicKey(text) {
  return text.match(/\bsk-ant-[A-Za-z0-9_-]+/)?.[0] ?? null;
}

/** Sets the given variables in .env text and leaves every other line alone. */
export function mergeEnv(text, values) {
  const lines = text.split(/\r?\n/).filter((line) => !(line.split("=")[0].trim() in values));
  while (lines.at(-1) === "") lines.pop();
  return [...lines, ...Object.entries(values).map(([key, value]) => `${key}=${value}`), ""].join("\n");
}
