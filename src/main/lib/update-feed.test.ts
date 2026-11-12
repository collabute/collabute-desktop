import { describe, expect, it } from "bun:test";
import { isNoUpdateFeedBuild } from "./update-feed";

describe("isNoUpdateFeedBuild", () => {
  it("is true only for a build made with COLLABUTE_NO_UPDATE_FEED=1", () => {
    expect(isNoUpdateFeedBuild("1")).toBe(true);
    expect(isNoUpdateFeedBuild(" 1 ")).toBe(true);
  });

  it("leaves updates on in release builds", () => {
    for (const value of [undefined, "", "0", "true", "yes"]) {
      expect(isNoUpdateFeedBuild(value)).toBe(false);
    }
  });
});
