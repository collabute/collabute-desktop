import { describe, expect, it } from "bun:test";
import {
  DICTATION_HISTORY_LIMIT,
  parseDictationHistory,
  rememberDictation,
  type DictationHistoryEntry,
} from "./dictation-history";

function entry(id: string, text: string): DictationHistoryEntry {
  return { id, text, createdAt: "2026-10-04T12:00:00.000Z" };
}

describe("dictation history", () => {
  it("keeps the newest transcript first and drops the oldest past the limit", () => {
    let history: DictationHistoryEntry[] = [];
    for (let index = 0; index < DICTATION_HISTORY_LIMIT + 2; index += 1) {
      history = rememberDictation(history, `note ${index}`, "2026-10-04T12:00:00.000Z", String(index));
    }

    expect(history).toHaveLength(DICTATION_HISTORY_LIMIT);
    expect(history[0]?.text).toBe(`note ${DICTATION_HISTORY_LIMIT + 1}`);
    expect(history.at(-1)?.text).toBe("note 2");
  });

  it("ignores a blank transcript", () => {
    const history = [entry("1", "Keep this")];
    expect(rememberDictation(history, "   ", "2026-10-04T12:00:00.000Z", "2")).toEqual(history);
  });

  it("drops malformed stored entries", () => {
    expect(
      parseDictationHistory([
        entry("1", " Morning meetings "),
        { id: 2, text: "no" },
        null,
        { id: "3", text: "   " },
      ])
    ).toEqual([entry("1", "Morning meetings")]);
  });

  it("still reads history stored before the limit was raised", () => {
    const stored = Array.from({ length: 10 }, (_, index) =>
      entry(String(index), `old note ${index}`)
    );
    expect(parseDictationHistory(JSON.parse(JSON.stringify(stored)))).toEqual(stored);
  });

  it("drops the oldest entries once the history gets too long", () => {
    const long = "word ".repeat(4_000).trim();
    let history: DictationHistoryEntry[] = [];
    for (let index = 0; index < 300; index += 1) {
      history = rememberDictation(history, long, "2026-10-04T12:00:00.000Z", String(index));
    }
    expect(history.length).toBeLessThan(300);
    expect(history[0]?.id).toBe("299");
    const total = history.reduce((sum, item) => sum + item.text.length, 0);
    expect(total).toBeLessThanOrEqual(1_000_000);
  });
});
