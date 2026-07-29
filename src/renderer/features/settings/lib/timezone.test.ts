import { describe, expect, it } from "bun:test";
import { getTimezoneOptions } from "./timezone";

describe("getTimezoneOptions", () => {
  it("keeps UTC and the detected device timezone available", () => {
    const options = getTimezoneOptions("Asia/Dubai");

    expect(options[0]).toBe("UTC");
    expect(options[1]).toBe("Asia/Dubai");
    expect(new Set(options).size).toBe(options.length);
  });
});
