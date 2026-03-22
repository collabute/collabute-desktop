import { describe, expect, it } from "bun:test";
import {
  BEHAVIORAL_EVENTS,
} from "./events";
import {
  applyHeuristicSignal,
  createEmptyHeuristicState,
} from "./heuristics";

function addAction(
  state: ReturnType<typeof createEmptyHeuristicState>,
  timestamp: number,
  kind: "search" | "shortcut" | "pointer" | "meeting" | "ticket" | "context",
  feature?: "search" | "recording" | "settings" | "meeting" | "ticket" | "inbox",
) {
  return applyHeuristicSignal(
    state,
    {
      type: "action",
      kind,
      feature,
      contextTarget: kind === "context" ? "meeting" : undefined,
      timestamp,
    },
    timestamp,
  );
}

describe("analytics heuristics", () => {
  it("emits frequent searcher once after the threshold is reached", () => {
    let state = createEmptyHeuristicState("user-1", Date.UTC(2026, 0, 1));
    const base = Date.UTC(2026, 0, 1);
    const emitted: string[] = [];

    for (let index = 0; index < 10; index += 1) {
      const result = addAction(
        state,
        base + index * 6 * 60 * 60 * 1000,
        "search",
        "search",
      );
      state = result.nextState;
      emitted.push(...result.events.map((event) => event.name));
    }

    expect(emitted).toContain(BEHAVIORAL_EVENTS.PATTERN_IDENTIFIED_FREQUENT_SEARCHER);
    expect(
      emitted.filter(
        (event) => event === BEHAVIORAL_EVENTS.PATTERN_IDENTIFIED_FREQUENT_SEARCHER,
      ),
    ).toHaveLength(1);
  });

  it("tracks streak start, continuation, and break", () => {
    let state = createEmptyHeuristicState("user-1", Date.UTC(2026, 0, 1));

    const day1 = applyHeuristicSignal(state, { type: "session" }, Date.UTC(2026, 0, 1));
    state = day1.nextState;

    const day2 = applyHeuristicSignal(state, { type: "session" }, Date.UTC(2026, 0, 2));
    state = day2.nextState;
    expect(day2.events.map((event) => event.name)).toContain(BEHAVIORAL_EVENTS.STREAK_STARTED);

    const day3 = applyHeuristicSignal(state, { type: "session" }, Date.UTC(2026, 0, 3));
    state = day3.nextState;
    expect(day3.events.map((event) => event.name)).toContain(BEHAVIORAL_EVENTS.STREAK_CONTINUED);

    const day6 = applyHeuristicSignal(state, { type: "session" }, Date.UTC(2026, 0, 6));
    expect(day6.events.map((event) => event.name)).toContain(BEHAVIORAL_EVENTS.STREAK_BROKEN);
  });

  it("emits abandonment and rediscovery once after a long gap", () => {
    let state = createEmptyHeuristicState("user-1", Date.UTC(2026, 0, 1));

    for (let day = 0; day < 3; day += 1) {
      const result = addAction(
        state,
        Date.UTC(2026, 0, 1 + day),
        "meeting",
        "meeting",
      );
      state = result.nextState;
    }

    const rediscovered = addAction(
      state,
      Date.UTC(2026, 1, 5),
      "meeting",
      "meeting",
    );

    expect(rediscovered.events.map((event) => event.name)).toContain(
      BEHAVIORAL_EVENTS.FEATURE_ABANDONED,
    );
    expect(rediscovered.events.map((event) => event.name)).toContain(
      BEHAVIORAL_EVENTS.FEATURE_REDISCOVERED,
    );

    const repeated = addAction(
      rediscovered.nextState,
      Date.UTC(2026, 1, 6),
      "meeting",
      "meeting",
    );

    expect(
      repeated.events.map((event) => event.name).includes(BEHAVIORAL_EVENTS.FEATURE_ABANDONED),
    ).toBe(false);
    expect(
      repeated.events.map((event) => event.name).includes(BEHAVIORAL_EVENTS.FEATURE_REDISCOVERED),
    ).toBe(false);
  });

  it("deduplicates milestone events", () => {
    let state = createEmptyHeuristicState("user-1", Date.UTC(2026, 0, 1));
    let milestoneEvents = 0;

    for (let index = 0; index < 12; index += 1) {
      const result = addAction(
        state,
        Date.UTC(2026, 0, 1 + index),
        "meeting",
        "meeting",
      );
      state = result.nextState;
      milestoneEvents += result.events.filter(
        (event) => event.name === BEHAVIORAL_EVENTS.MILESTONE_ACHIEVED_10_MEETINGS,
      ).length;
    }

    expect(milestoneEvents).toBe(1);
  });
});
