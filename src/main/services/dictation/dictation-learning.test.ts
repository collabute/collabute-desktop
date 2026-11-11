import { describe, expect, it } from "bun:test";
import { DICTATION_DICTIONARY_LIMIT } from "../../../shared/dictation-dictionary";
import {
  editDistance,
  findDictationCorrection,
  learnDictationCorrection,
  undoLearnedCorrection,
} from "./dictation-learning";

const PASTED = "Thanks Behrouz, see you on Monday.";
const BEFORE = `Hi team. ${PASTED}`;

describe("findDictationCorrection", () => {
  it("learns a fixed name", () => {
    expect(
      findDictationCorrection(PASTED, BEFORE, BEFORE.replace("Behrouz", "Behrooz"))
    ).toEqual({ heard: "Behrouz", corrected: "Behrooz" });
  });

  it("learns a name at the end of a sentence without its full stop", () => {
    const pasted = "I talked to Behrouz.";
    expect(
      findDictationCorrection(pasted, pasted, "I talked to Behrooz.")
    ).toEqual({ heard: "Behrouz", corrected: "Behrooz" });
  });

  it("learns a spoken form joined into one word", () => {
    const pasted = "Open collab ute now";
    expect(findDictationCorrection(pasted, pasted, "Open Collabute now")).toEqual({
      heard: "collab ute",
      corrected: "Collabute",
    });
  });

  it("learns a Persian spelling fix", () => {
    const pasted = "فردا با کلابیوت جلسه داریم";
    expect(
      findDictationCorrection(pasted, pasted, "فردا با کالابیوت جلسه داریم")
    ).toEqual({ heard: "کلابیوت", corrected: "کالابیوت" });
  });

  it("ignores deleting a word", () => {
    expect(
      findDictationCorrection(PASTED, BEFORE, BEFORE.replace("Behrouz, ", ""))
    ).toBeNull();
    expect(
      findDictationCorrection(PASTED, BEFORE, BEFORE.replace(" on Monday", ""))
    ).toBeNull();
  });

  it("ignores rewriting the sentence", () => {
    expect(
      findDictationCorrection(PASTED, BEFORE, "Hi team. Let's talk tomorrow instead.")
    ).toBeNull();
    expect(
      findDictationCorrection(PASTED, BEFORE, BEFORE.replace("Behrouz", "everyone"))
    ).toBeNull();
  });

  it("ignores typing more after the paste", () => {
    expect(findDictationCorrection(PASTED, BEFORE, `${BEFORE} Bring snacks.`)).toBeNull();
  });

  it("ignores edits outside the pasted text", () => {
    expect(
      findDictationCorrection(PASTED, BEFORE, BEFORE.replace("team", "tean"))
    ).toBeNull();
  });

  it("ignores a change of case only", () => {
    const pasted = "ask behrooz";
    expect(findDictationCorrection(pasted, pasted, "ask Behrooz")).toBeNull();
  });

  it("ignores a word still being typed over", () => {
    expect(
      findDictationCorrection(PASTED, BEFORE, BEFORE.replace("Behrouz", "Behr"))
    ).toBeNull();
  });

  it("ignores short everyday words, which are grammar", () => {
    const pasted = "better then ever";
    expect(findDictationCorrection(pasted, pasted, "better than ever")).toBeNull();
  });

  it("ignores a field that doesn't hold the pasted text", () => {
    expect(findDictationCorrection(PASTED, "Other text", "Other test")).toBeNull();
  });
});

describe("editDistance", () => {
  it("counts insertions, deletions and substitutions", () => {
    expect(editDistance("behrouz", "behrooz")).toBe(1);
    expect(editDistance("kitten", "sitting")).toBe(3);
    expect(editDistance("", "abc")).toBe(3);
  });
});

describe("learnDictationCorrection", () => {
  const correction = { heard: "Behrouz", corrected: "Behrooz" };

  it("adds a learned entry first", () => {
    const old = { id: "a", from: "collab ute", to: "Collabute" };
    const result = learnDictationCorrection([old], correction, "b");
    expect(result?.entries).toEqual([
      { id: "b", from: "Behrouz", to: "Behrooz", learned: true },
      old,
    ]);
    expect(result?.previous).toBeUndefined();
  });

  it("updates an entry for the same word, and undo puts it back", () => {
    const old = { id: "a", from: "behrouz", to: "Behruz" };
    const result = learnDictationCorrection([old], correction, "b");
    expect(result?.entries).toEqual([
      { id: "a", from: "behrouz", to: "Behrooz", learned: true },
    ]);
    expect(undoLearnedCorrection(result!.entries, result!)).toEqual([old]);
  });

  it("updates the entry that wrote the misspelling, ignoring case", () => {
    const old = { id: "a", from: "behruz", to: "behrouz" };
    expect(learnDictationCorrection([old], correction, "b")?.entries).toEqual([
      { id: "a", from: "behruz", to: "Behrooz", learned: true },
    ]);
  });

  it("skips a fix it already knows", () => {
    expect(
      learnDictationCorrection(
        [{ id: "a", from: "Behrouz", to: "Behrooz" }],
        correction,
        "b"
      )
    ).toBeNull();
  });

  it("respects the dictionary limit", () => {
    const full = Array.from({ length: DICTATION_DICTIONARY_LIMIT }, (_, i) => ({
      id: `${i}`,
      from: `word${i}`,
      to: `Word${i}`,
    }));
    expect(learnDictationCorrection(full, correction, "b")).toBeNull();
  });

  it("undo removes a new entry, but not one edited since", () => {
    const result = learnDictationCorrection([], correction, "b")!;
    expect(undoLearnedCorrection(result.entries, result)).toEqual([]);
    expect(
      undoLearnedCorrection([{ ...result.entry, to: "Behroz" }], result)
    ).toBeNull();
  });
});
