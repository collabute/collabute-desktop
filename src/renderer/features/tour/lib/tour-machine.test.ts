import {
  canGoBack,
  initialTourState,
  isLastStep,
  tourProgress,
  tourReducer,
  type TourAction,
  type TourState,
} from "./tour-machine";

const COUNT = 4;

function run(actions: TourAction[], from: TourState = initialTourState) {
  return actions.reduce(tourReducer, from);
}

describe("tour machine", () => {
  it("starts on the first step", () => {
    const state = run([{ type: "start", count: COUNT }]);
    expect(state.status).toBe("active");
    expect(state.index).toBe(0);
    expect(state.visit).toBe(1);
  });

  it("finishes at once when there are no steps", () => {
    const state = run([{ type: "start", count: 0 }]);
    expect(state.status).toBe("done");
    expect(state.outcome).toBe("finished");
  });

  it("starts only once", () => {
    const started = run([
      { type: "start", count: COUNT },
      { type: "next", count: COUNT },
    ]);
    expect(tourReducer(started, { type: "start", count: COUNT })).toBe(started);
  });

  it("moves forward and back", () => {
    const state = run([
      { type: "start", count: COUNT },
      { type: "next", count: COUNT },
      { type: "next", count: COUNT },
      { type: "back" },
    ]);
    expect(state.index).toBe(1);
    expect(state.direction).toBe(-1);
    expect(state.visit).toBe(4);
  });

  it("stays put on Back from the first step", () => {
    const started = run([{ type: "start", count: COUNT }]);
    expect(tourReducer(started, { type: "back" })).toBe(started);
    expect(canGoBack(started)).toBe(false);
  });

  it("finishes after Next on the last step", () => {
    const state = run([
      { type: "start", count: 2 },
      { type: "next", count: 2 },
      { type: "next", count: 2 },
    ]);
    expect(state.status).toBe("done");
    expect(state.outcome).toBe("finished");
    expect(state.index).toBe(1);
  });

  it("records a skip", () => {
    const state = run([
      { type: "start", count: COUNT },
      { type: "next", count: COUNT },
      { type: "skip" },
    ]);
    expect(state.status).toBe("done");
    expect(state.outcome).toBe("skipped");
    expect(state.index).toBe(1);
  });

  it("ignores moves once done", () => {
    const done = run([{ type: "start", count: COUNT }, { type: "finish" }]);
    expect(tourReducer(done, { type: "next", count: COUNT })).toBe(done);
    expect(tourReducer(done, { type: "skip" })).toBe(done);
    expect(tourReducer(done, { type: "missing", index: 0, count: COUNT })).toBe(
      done
    );
  });

  it("passes over a missing step going forward", () => {
    const state = run([
      { type: "start", count: COUNT },
      { type: "next", count: COUNT },
      { type: "missing", index: 1, count: COUNT },
    ]);
    expect(state.index).toBe(2);
    expect(state.missing).toEqual([1]);
  });

  it("passes over a missing step going back", () => {
    const state = run([
      { type: "start", count: COUNT },
      { type: "next", count: COUNT },
      { type: "next", count: COUNT },
      { type: "back" },
      { type: "missing", index: 1, count: COUNT },
    ]);
    expect(state.index).toBe(0);
    expect(state.direction).toBe(-1);
  });

  it("turns forward when nothing earlier is left", () => {
    const state = run([
      { type: "start", count: COUNT },
      { type: "next", count: COUNT },
      { type: "next", count: COUNT },
      { type: "back" },
      { type: "missing", index: 1, count: COUNT },
      { type: "missing", index: 0, count: COUNT },
    ]);
    expect(state.index).toBe(2);
    expect(state.direction).toBe(1);
    expect(canGoBack(state)).toBe(false);
  });

  it("doesn't go back to a step it already found missing", () => {
    const state = run([
      { type: "start", count: COUNT },
      { type: "missing", index: 0, count: COUNT },
    ]);
    expect(state.index).toBe(1);
    expect(tourReducer(state, { type: "back" })).toBe(state);
  });

  it("skips a known missing step without waiting on it again", () => {
    const state = run([
      { type: "start", count: COUNT },
      { type: "next", count: COUNT },
      { type: "missing", index: 1, count: COUNT },
      { type: "back" },
    ]);
    expect(state.index).toBe(0);
  });

  it("ignores a stale missing report", () => {
    const state = run([
      { type: "start", count: COUNT },
      { type: "next", count: COUNT },
    ]);
    expect(
      tourReducer(state, { type: "missing", index: 0, count: COUNT })
    ).toBe(state);
  });

  it("finishes when no steps remain", () => {
    const state = run([
      { type: "start", count: 2 },
      { type: "missing", index: 0, count: 2 },
      { type: "missing", index: 1, count: 2 },
    ]);
    expect(state.status).toBe("done");
    expect(state.outcome).toBe("finished");
  });

  it("counts progress among the steps still on offer", () => {
    const state = run([
      { type: "start", count: COUNT },
      { type: "next", count: COUNT },
      { type: "missing", index: 1, count: COUNT },
    ]);
    expect(tourProgress(state, COUNT)).toEqual({ position: 2, total: 3 });
    expect(isLastStep(state, COUNT)).toBe(false);
    const last = tourReducer(state, { type: "next", count: COUNT });
    expect(isLastStep(last, COUNT)).toBe(true);
  });
});
