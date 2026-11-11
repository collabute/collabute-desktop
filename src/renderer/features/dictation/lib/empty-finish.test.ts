import { describe, expect, it } from "bun:test";
import { emptyFinishAction } from "./empty-finish";

describe("emptyFinishAction", () => {
  it("closes quietly when nothing was said and the stream held", () => {
    expect(emptyFinishAction(false)).toBe("discard");
  });

  it("tells the user when the stream dropped and no text came back", () => {
    expect(emptyFinishAction(true)).toBe("dropped");
  });
});
