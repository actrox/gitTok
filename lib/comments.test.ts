import { describe, expect, it } from "vitest";
import { checkComment, MAX_COMMENT_LENGTH } from "./comments";

describe("checkComment", () => {
  it("accepts a normal comment and trims it", () => {
    expect(checkComment("  这个项目不错  ")).toEqual({ ok: true, text: "这个项目不错" });
  });

  it("rejects empty comments", () => {
    expect(checkComment("   ").ok).toBe(false);
  });

  it("rejects comments over the length limit", () => {
    expect(checkComment("a".repeat(MAX_COMMENT_LENGTH + 1)).ok).toBe(false);
  });

  it("blocks Chinese profanity even with spaces and punctuation", () => {
    expect(checkComment("你是 傻 逼 吗").ok).toBe(false);
    expect(checkComment("傻*逼").ok).toBe(false);
  });

  it("blocks English profanity and leetspeak", () => {
    expect(checkComment("what the fuck").ok).toBe(false);
    expect(checkComment("sh1t").ok).toBe(false);
  });

  it("does not block normal words that contain a blocked fragment", () => {
    expect(checkComment("This class is for grass and grapes.").ok).toBe(true);
  });
});
