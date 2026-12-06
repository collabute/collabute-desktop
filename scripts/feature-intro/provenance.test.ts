import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { readCapture, stampCapture } from "./provenance";

const png = readFileSync(
  path.resolve(
    import.meta.dir,
    "../../src/renderer/assets/feature-intros/2027.20-tour-1.png"
  )
);

describe("capture stamp", () => {
  it("round-trips and keeps the image bytes", () => {
    const stamp = { id: "2027.21-x", slide: "1", background: "dusk-lake" };
    const stamped = stampCapture(png, stamp);
    expect(readCapture(stamped)).toEqual(stamp);
    expect(stamped.length).toBeGreaterThan(png.length);
  });

  it("finds nothing on an unstamped PNG", () => {
    expect(readCapture(png)).toBeNull();
  });

  it("rejects a stamp with a bad CRC", () => {
    const stamped = stampCapture(png, { id: "a", slide: "1", background: "b" });
    const i = stamped.indexOf(Buffer.from('"id"', "latin1"));
    stamped[i + 6] ^= 1;
    expect(readCapture(stamped)).toBeNull();
  });
});
