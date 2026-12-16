import { describe, expect, it } from "vitest";
// @ts-expect-error plain JavaScript shared with the setup script
import { mergeEnv, parseAnthropicKey, parseModalToken } from "../scripts/keys.mjs";

describe("setup keys", () => {
  it("reads a Modal token from the full command or one part at a time", () => {
    expect(parseModalToken("modal token set --token-id ak-abc1 --token-secret as-def2 --profile=me")).toEqual({
      id: "ak-abc1",
      secret: "as-def2",
    });
    expect(parseModalToken("ak-abc1")).toEqual({ id: "ak-abc1", secret: null });
    expect(parseModalToken("nonsense")).toEqual({ id: null, secret: null });
  });

  it("only accepts Anthropic keys", () => {
    expect(parseAnthropicKey("  sk-ant-test_1-x ")).toBe("sk-ant-test_1-x");
    expect(parseAnthropicKey("sk-other")).toBeNull();
  });

  it("replaces old keys and keeps other settings", () => {
    expect(mergeEnv("OTHER=1\r\nKEY=old\r\n", { KEY: "new" })).toBe("OTHER=1\nKEY=new\n");
    expect(mergeEnv("", { KEY: "new" })).toBe("KEY=new\n");
  });
});
