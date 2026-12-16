import process from "node:process";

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

/** Reads one line without showing it. */
export function askHidden(question) {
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
