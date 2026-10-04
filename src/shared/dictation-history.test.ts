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
  it("keeps the newest transcript first and drops the oldest past ten", () => {
    let history: DictationHistoryEntry[] = [];
    for (let index = 0; index < DICTATION_HISTORY_LIMIT + 2; index += 1) {
      history = rememberDictation(history, `note ${index}`, "2026-10-04T12:00:00.000Z", String(index));
    }

    expect(history).toHaveLength(DICTATION_HISTORY_LIMIT);
    expect(history[0]?.text).toBe("note 11");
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
});
