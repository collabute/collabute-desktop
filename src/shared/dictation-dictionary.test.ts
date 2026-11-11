import { describe, expect, it } from "bun:test";
import {
  applyDictationDictionary,
  DICTATION_DICTIONARY_LIMIT,
  DICTATION_VOCABULARY_LIMIT,
  dictationVocabulary,
  parseDictationDictionary,
  type DictationReplacement,
} from "./dictation-dictionary";

function rule(from: string, to: string, id = from): DictationReplacement {
  return { id, from, to };
}

describe("applyDictationDictionary", () => {
  it("replaces a spoken form ignoring case", () => {
    expect(
      applyDictationDictionary("I use Collab Ute every day", [
        rule("collab ute", "Collabute"),
      ])
    ).toBe("I use Collabute every day");
  });

  it("matches whole words only", () => {
    const rules = [rule("ann", "Anne")];
    expect(applyDictationDictionary("Ann planned the annual review", rules)).toBe(
      "Anne planned the annual review"
    );
  });

  it("keeps punctuation around the match", () => {
    expect(
      applyDictationDictionary("Ask behrooz, then (behrooz).", [
        rule("behrooz", "Behrooz"),
      ])
    ).toBe("Ask Behrooz, then (Behrooz).");
  });

  it("tolerates extra spaces, line breaks and hyphens inside a spoken form", () => {
    const rules = [rule("collab ute", "Collabute")];
    expect(applyDictationDictionary("collab   ute and collab\nute and collab-ute", rules)).toBe(
      "Collabute and Collabute and Collabute"
    );
  });

  it("prefers the longer spoken form", () => {
    const rules = [rule("collab", "Collab"), rule("collab ute", "Collabute")];
    expect(applyDictationDictionary("collab ute or collab", rules)).toBe(
      "Collabute or Collab"
    );
  });

  it("never rewrites a replacement a second time", () => {
    const rules = [rule("a", "b"), rule("b", "c")];
    expect(applyDictationDictionary("a b", rules)).toBe("b c");
  });

  it("treats regex characters in the spoken form literally", () => {
    expect(applyDictationDictionary("c++ and cxx", [rule("c++", "C++")])).toBe(
      "C++ and cxx"
    );
    expect(applyDictationDictionary("node.js nodexjs", [rule("node.js", "Node.js")])).toBe(
      "Node.js nodexjs"
    );
  });

  it("works on Persian and Arabic words", () => {
    expect(
      applyDictationDictionary("سلام کلابیوت جان", [rule("کلابیوت", "Collabute")])
    ).toBe("سلام Collabute جان");
    expect(applyDictationDictionary("کلابیوتی", [rule("کلابیوت", "Collabute")])).toBe(
      "کلابیوتی"
    );
  });

  it("leaves text alone with no rules", () => {
    expect(applyDictationDictionary("hello there", [])).toBe("hello there");
  });

  it("inserts the written form literally, even with $ signs", () => {
    expect(applyDictationDictionary("price", [rule("price", "$& $1")])).toBe("$& $1");
  });
});

describe("parseDictationDictionary", () => {
  it("drops malformed, blank and duplicate entries", () => {
    expect(
      parseDictationDictionary([
        rule(" collab  ute ", " Collabute ", "1"),
        { id: "2", from: "x" },
        null,
        rule("   ", "Empty", "3"),
        rule("COLLAB UTE", "Other", "4"),
        rule("sarah", "Sara", "5"),
      ])
    ).toEqual([rule("collab ute", "Collabute", "1"), rule("sarah", "Sara", "5")]);
  });

  it("returns an empty list for stored junk", () => {
    expect(parseDictationDictionary("nope")).toEqual([]);
    expect(parseDictationDictionary(undefined)).toEqual([]);
  });

  it("keeps at most the limit", () => {
    const many = Array.from({ length: DICTATION_DICTIONARY_LIMIT + 5 }, (_, index) =>
      rule(`word${index}`, `Word${index}`, String(index))
    );
    expect(parseDictationDictionary(many)).toHaveLength(DICTATION_DICTIONARY_LIMIT);
  });
});

describe("learned entries", () => {
  it("keeps the learned mark and drops anything else", () => {
    expect(
      parseDictationDictionary([
        { id: "a", from: "behrouz", to: "Behrooz", learned: true },
        { id: "b", from: "collab ute", to: "Collabute", learned: "yes" },
      ])
    ).toEqual([
      { id: "a", from: "behrouz", to: "Behrooz", learned: true },
      { id: "b", from: "collab ute", to: "Collabute" },
    ]);
  });
});

describe("dictationVocabulary", () => {
  it("lists each written form once, newest first, without long phrases", () => {
    expect(
      dictationVocabulary([
        rule("behrouz", "Behrooz"),
        rule("behruz", "behrooz"),
        rule("collab ute", "Collabute"),
        rule("sig", "x".repeat(101)),
      ])
    ).toEqual(["Behrooz", "Collabute"]);
  });

  it("caps the list", () => {
    const entries = Array.from({ length: 150 }, (_, i) => rule(`w${i}`, `W${i}`));
    expect(dictationVocabulary(entries)).toHaveLength(DICTATION_VOCABULARY_LIMIT);
  });
});
