import { describe, expect, it } from "bun:test";
import { parseDictationAllowance } from "./dictation-allowance";

describe("dictation allowance", () => {
  it("keeps an unlimited allowance", () => {
    expect(
      parseDictationAllowance({
        allowed: true,
        limited: false,
        used: 0,
        limit: null,
      })
    ).toEqual({
      allowed: true,
      limited: false,
      used: 0,
      limit: null,
      reason: undefined,
    });
  });

  it("keeps a past-due block", () => {
    expect(
      parseDictationAllowance({
        allowed: false,
        limited: true,
        used: 0,
        limit: null,
        reason: "PAST_DUE",
      })
    ).toMatchObject({ allowed: false, reason: "PAST_DUE" });
  });

  it("drops a malformed payload", () => {
    expect(parseDictationAllowance({ allowed: true, used: "12" })).toBeNull();
  });
});
