import { describe, expect, it } from "bun:test";
import {
  FLOW_CHROME_PROMPT_SNOOZE_MS,
  dismissFlowChromePrompt,
  getFlowChromePromptStorageKey,
  isFlowChromePromptSnoozed,
  readFlowChromePromptDismissedAt,
} from "./sidebar-prompt-dismissal";

class MemoryStorage {
  values = new Map<string, string>();
  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 10, 1, 12);

describe("sidebar Connect Chrome dismissal", () => {
  it("snoozes for seven days", () => {
    expect(FLOW_CHROME_PROMPT_SNOOZE_MS).toBe(7 * DAY);
  });

  it("shows before it was ever dismissed", () => {
    expect(isFlowChromePromptSnoozed(new MemoryStorage(), "u1", NOW)).toBe(
      false
    );
  });

  it("stays hidden for seven days after Dismiss", () => {
    const storage = new MemoryStorage();
    dismissFlowChromePrompt(storage, "u1", NOW);
    expect(readFlowChromePromptDismissedAt(storage, "u1")).toBe(NOW);
    expect(isFlowChromePromptSnoozed(storage, "u1", NOW)).toBe(true);
    expect(isFlowChromePromptSnoozed(storage, "u1", NOW + 3 * DAY)).toBe(true);
    expect(isFlowChromePromptSnoozed(storage, "u1", NOW + 7 * DAY - 1)).toBe(
      true
    );
  });

  it("comes back once seven days have passed", () => {
    const storage = new MemoryStorage();
    dismissFlowChromePrompt(storage, "u1", NOW);
    expect(isFlowChromePromptSnoozed(storage, "u1", NOW + 7 * DAY)).toBe(false);
    expect(isFlowChromePromptSnoozed(storage, "u1", NOW + 30 * DAY)).toBe(
      false
    );
  });

  it("is per account", () => {
    const storage = new MemoryStorage();
    dismissFlowChromePrompt(storage, "u1", NOW);
    expect(isFlowChromePromptSnoozed(storage, "u2", NOW)).toBe(false);
    expect(getFlowChromePromptStorageKey("u1")).not.toBe(
      getFlowChromePromptStorageKey("u2")
    );
  });

  it("ignores a stored value that isn't a time", () => {
    const storage = new MemoryStorage();
    storage.setItem(getFlowChromePromptStorageKey("u1"), "soon");
    expect(readFlowChromePromptDismissedAt(storage, "u1")).toBeNull();
    expect(isFlowChromePromptSnoozed(storage, "u1", NOW)).toBe(false);
  });

  it("shows again if the clock moved back by more than the snooze", () => {
    const storage = new MemoryStorage();
    dismissFlowChromePrompt(storage, "u1", NOW);
    expect(isFlowChromePromptSnoozed(storage, "u1", NOW - DAY)).toBe(true);
    expect(isFlowChromePromptSnoozed(storage, "u1", NOW - 8 * DAY)).toBe(false);
  });

  it("survives storage that throws", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(() => dismissFlowChromePrompt(broken, "u1", NOW)).not.toThrow();
    expect(isFlowChromePromptSnoozed(broken, "u1", NOW)).toBe(false);
  });
});
