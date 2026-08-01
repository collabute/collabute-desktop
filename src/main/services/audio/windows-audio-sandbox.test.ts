import { describe, expect, it } from "bun:test";
import { float32ToBase64 } from "./windows-audio-sandbox";

describe("Windows audio sandbox encoding", () => {
  it("round-trips Float32 chunks without Node Buffer access", () => {
    const input = new Float32Array([0, 0.25, -0.5, 1]);
    const encoded = float32ToBase64(input);
    const decoded = Uint8Array.from(atob(encoded), (character) =>
      character.charCodeAt(0)
    );
    const output = new Float32Array(
      decoded.buffer,
      decoded.byteOffset,
      input.length
    );

    expect(Array.from(output)).toEqual(Array.from(input));
    expect(float32ToBase64.toString()).not.toContain("Buffer");
    expect(float32ToBase64.toString()).not.toContain("require(");
    expect(float32ToBase64.toString()).not.toContain("process.");
  });
});
