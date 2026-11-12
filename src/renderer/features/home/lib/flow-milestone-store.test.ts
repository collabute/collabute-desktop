import { describe, expect, it } from "bun:test";
import { forgetShownMilestones, markMilestonesShown, pickMilestone } from "./flow-milestone-store";

function memoryStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    key: (index: number) => [...map.keys()][index] ?? null,
    get length() {
      return map.size;
    },
  };
}

describe("pickMilestone", () => {
  it("records what's reached silently the first time", () => {
    const storage = memoryStorage();
    expect(pickMilestone(storage, "u1", { totalWords: 5_500, streak: 3 })).toBeNull();
    expect(JSON.parse(storage.getItem("flow-milestones:shown:u1") ?? "")).toEqual([
      "words:1000",
      "words:2000",
      "words:5000",
      "streak:3",
    ]);
  });

  it("doesn't record a milestone until it's marked shown, so one never seen comes back", () => {
    const storage = memoryStorage({ "flow-milestones:shown:u1": "[]" });
    const first = pickMilestone(storage, "u1", { totalWords: 1_200, streak: 0 });
    expect(first?.milestone.value).toBe(1_000);
    expect(storage.getItem("flow-milestones:shown:u1")).toBe("[]");
    expect(pickMilestone(storage, "u1", { totalWords: 1_200, streak: 0 })?.milestone.value).toBe(1_000);

    markMilestonesShown(storage, "u1", first?.shown ?? []);
    expect(pickMilestone(storage, "u1", { totalWords: 1_200, streak: 0 })).toBeNull();
  });

  it("keeps each account's milestones apart", () => {
    const storage = memoryStorage({ "flow-milestones:shown:u1": '["words:1000"]', "flow-milestones:shown:u2": "[]" });
    expect(pickMilestone(storage, "u1", { totalWords: 1_200, streak: 0 })).toBeNull();
    expect(pickMilestone(storage, "u2", { totalWords: 1_200, streak: 0 })?.milestone.value).toBe(1_000);
  });
});

describe("markMilestonesShown", () => {
  it("adds to what's stored without dropping anything", () => {
    const storage = memoryStorage({ "flow-milestones:shown:u1": '["streak:3"]' });
    markMilestonesShown(storage, "u1", ["words:1000", "streak:3"]);
    expect(JSON.parse(storage.getItem("flow-milestones:shown:u1") ?? "")).toEqual(["streak:3", "words:1000"]);
  });
});

describe("forgetShownMilestones", () => {
  it("makes turning notes back on record old progress silently instead of celebrating it", () => {
    const storage = memoryStorage({
      "flow-milestones:shown:u1": '["words:1000"]',
      "flow-milestones:shown:u2": "[]",
      "flow-home:last-seen": "1",
    });
    forgetShownMilestones(storage);
    expect([...storage.map.keys()]).toEqual(["flow-home:last-seen"]);
    expect(pickMilestone(storage, "u1", { totalWords: 30_000, streak: 40 })).toBeNull();
    expect(pickMilestone(storage, "u1", { totalWords: 30_000, streak: 40 })).toBeNull();
  });
});
