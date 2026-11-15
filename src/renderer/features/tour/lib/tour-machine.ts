export type TourStatus = "idle" | "active" | "done";

export interface TourState {
  status: TourStatus;
  index: number;
  /** The way the last move went, so a missing anchor is passed the same way. */
  direction: 1 | -1;
  /** Steps whose anchor wasn't on screen; they're passed over from then on. */
  missing: number[];
  /** Bumps on every arrival at a step, so each visit is viewed once. */
  visit: number;
  outcome: "finished" | "skipped" | null;
}

export type TourAction =
  | { type: "start"; count: number }
  | { type: "next"; count: number }
  | { type: "back" }
  | { type: "skip" }
  | { type: "finish" }
  | { type: "missing"; index: number; count: number };

export const initialTourState: TourState = {
  status: "idle",
  index: 0,
  direction: 1,
  missing: [],
  visit: 0,
  outcome: null,
};

function available(
  missing: readonly number[],
  from: number,
  direction: 1 | -1,
  count: number
): number | null {
  for (let index = from; index >= 0 && index < count; index += direction) {
    if (!missing.includes(index)) return index;
  }
  return null;
}

function arrive(state: TourState, index: number, direction: 1 | -1): TourState {
  return {
    ...state,
    status: "active",
    index,
    direction,
    visit: state.visit + 1,
  };
}

function end(state: TourState, outcome: "finished" | "skipped"): TourState {
  return { ...state, status: "done", outcome };
}

/** The tour as a pure state machine; the host feeds it clicks and anchor reports. */
export function tourReducer(state: TourState, action: TourAction): TourState {
  if (action.type === "start") {
    if (state.status !== "idle") return state;
    if (action.count <= 0) return end(state, "finished");
    return arrive(state, 0, 1);
  }
  if (state.status !== "active") return state;

  switch (action.type) {
    case "next": {
      const index = available(state.missing, state.index + 1, 1, action.count);
      return index === null ? end(state, "finished") : arrive(state, index, 1);
    }
    case "back": {
      const index = available(state.missing, state.index - 1, -1, Infinity);
      return index === null ? state : arrive(state, index, -1);
    }
    case "skip":
      return end(state, "skipped");
    case "finish":
      return end(state, "finished");
    case "missing": {
      if (action.index !== state.index) return state;
      const missing = [...state.missing, state.index];
      const next = { ...state, missing };
      const onward = available(
        missing,
        state.index + state.direction,
        state.direction,
        action.count
      );
      if (onward !== null) return arrive(next, onward, state.direction);
      const turned = available(missing, state.index + 1, 1, action.count);
      return turned === null ? end(next, "finished") : arrive(next, turned, 1);
    }
  }
}

/** Whether Back has an earlier step to go to. */
export function canGoBack(state: TourState): boolean {
  return available(state.missing, state.index - 1, -1, Infinity) !== null;
}

/** Whether Next would end the tour. */
export function isLastStep(state: TourState, count: number): boolean {
  return available(state.missing, state.index + 1, 1, count) === null;
}

/** Where the current step sits among the steps still on offer, 1-based. */
export function tourProgress(
  state: TourState,
  count: number
): { position: number; total: number } {
  const shown = Array.from({ length: count }, (_, index) => index).filter(
    (index) => !state.missing.includes(index)
  );
  return { position: shown.indexOf(state.index) + 1, total: shown.length };
}
