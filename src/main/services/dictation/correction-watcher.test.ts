import { describe, expect, it } from "bun:test";
import { CorrectionWatcher } from "./correction-watcher";
import type { DictationCorrection } from "./dictation-learning";
import type { FocusedField } from "./focused-field";

const PASTED = "Thanks Behrouz, see you.";

/** Each read returns the next value; a string means the same field, null no field. */
function watcher(values: (string | { other: string } | null)[]) {
  const found: DictationCorrection[] = [];
  let released = 0;
  let clock = 0;
  const reads = [...values];
  const instance = new CorrectionWatcher({
    reader: {
      read: async () => {
        const next = reads.length ? reads.shift()! : (values.at(-1) ?? null);
        if (next === null) return null;
        return typeof next === "string"
          ? { element: "field", value: next }
          : { element: "other", value: next.other };
      },
      sameField: (a: FocusedField, b: FocusedField) => a.element === b.element,
      release: () => {
        released += 1;
      },
    },
    onCorrection: (correction) => found.push(correction),
    now: () => clock,
    sleep: async (ms) => {
      clock += ms;
    },
  });
  return { instance, found, released: () => released };
}

describe("CorrectionWatcher", () => {
  it("learns a fix once it holds still", async () => {
    const fixed = PASTED.replace("Behrouz", "Behrooz");
    const { instance, found } = watcher([PASTED, PASTED, "Thanks Behr, see you.", fixed, fixed]);
    await instance.watch(PASTED);
    expect(found).toEqual([{ heard: "Behrouz", corrected: "Behrooz" }]);
  });

  it("stops when focus moves to another field", async () => {
    const { instance, found } = watcher([
      PASTED,
      { other: PASTED.replace("Behrouz", "Behrooz") },
    ]);
    await instance.watch(PASTED);
    expect(found).toEqual([]);
  });

  it("ignores a field that doesn't hold the pasted text", async () => {
    const { instance, found, released } = watcher(["Something else", "Something elze"]);
    await instance.watch(PASTED);
    expect(found).toEqual([]);
    expect(released()).toBe(1);
  });

  it("gives up after the window", async () => {
    const { instance, found } = watcher([PASTED]);
    await instance.watch(PASTED);
    expect(found).toEqual([]);
  });
});
