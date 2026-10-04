import { describe, expect, it } from "bun:test";
import { parseDictationAllowance } from "./dictation-allowance";

describe("dictation allowance", () => {
  it("keeps a free allowance", () => {
    expect(
      parseDictationAllowance({
        allowed: true,
        limited: true,
        used: 12,
        limit: 2000,
      })
    ).toEqual({
      allowed: true,
      limited: true,
      used: 12,
      limit: 2000,
      reason: undefined,
    });
  });

  it("drops a malformed payload", () => {
    expect(parseDictationAllowance({ allowed: true, used: "12" })).toBeNull();
  });
});
