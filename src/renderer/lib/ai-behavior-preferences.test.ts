import { describe, expect, it } from "bun:test";
import {
  formatAiBehaviorFocusDomain,
  formatAiBehaviorProactivity,
  formatAiBehaviorResponseStyle,
  normalizeAiBehaviorPreferences,
} from "./ai-behavior-preferences";

describe("AI behavior preference display helpers", () => {
  it("formats proactivity, response style, and focus domains", () => {
    expect(formatAiBehaviorProactivity("only_when_asked")).toBe(
      "Only when asked"
    );
    expect(formatAiBehaviorResponseStyle("detailed")).toBe("Detailed");
    expect(formatAiBehaviorFocusDomain("decision-tracker")).toBe(
      "Decision tracking"
    );
  });

  it("normalizes invalid or duplicate values to safe UI defaults", () => {
    expect(
      normalizeAiBehaviorPreferences({
        proactivityLevel: "too_much" as never,
        responseStyle: "verbose" as never,
        focusDomains: [
          "task-triage",
          "unknown-domain" as never,
          "task-triage",
        ],
        updatedAt: "2026-05-18T00:00:00.000Z",
      })
    ).toEqual({
      proactivityLevel: "suggest",
      responseStyle: "concise",
      focusDomains: ["task-triage"],
      updatedAt: "2026-05-18T00:00:00.000Z",
    });
  });
});
