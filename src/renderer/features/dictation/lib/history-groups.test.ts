import { describe, expect, it } from "bun:test";
import { dictationDayKey } from "@shared/dictation-stats";
import { dayFromKey, groupDictationHistory } from "./history-groups";

function at(day: number, hour: number): string {
  return new Date(2026, 9, day, hour).toISOString();
}

const ENTRIES = [
  { id: "1", text: "Ship the Dictation page", createdAt: at(27, 15) },
  { id: "2", text: "Lunch with   Sara", createdAt: at(27, 12) },
  { id: "3", text: "Call the bank", createdAt: at(26, 9) },
  { id: "4", text: "Old note", createdAt: "" },
];

describe("groupDictationHistory", () => {
  it("groups consecutive entries by local day", () => {
    const groups = groupDictationHistory(ENTRIES, "");
    expect(groups.map((group) => group.day)).toEqual([
      dictationDayKey(new Date(2026, 9, 27)),
      dictationDayKey(new Date(2026, 9, 26)),
      "",
    ]);
    expect(groups[0]?.entries.map((entry) => entry.id)).toEqual(["1", "2"]);
  });

  it("filters ignoring case and spacing", () => {
    const groups = groupDictationHistory(ENTRIES, "with sara");
    expect(groups).toHaveLength(1);
    expect(groups[0]?.entries.map((entry) => entry.id)).toEqual(["2"]);
    expect(groupDictationHistory(ENTRIES, "nothing like this")).toEqual([]);
  });
});

describe("dayFromKey", () => {
  it("reads a day key back as local midnight", () => {
    expect(dayFromKey("2026-10-27")?.getDate()).toBe(27);
    expect(dayFromKey("")).toBeNull();
  });
});
