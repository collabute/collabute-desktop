import { useCallback, useEffect, useReducer, useRef } from "react";
import { AnimatePresence } from "framer-motion";
import {
  canGoBack,
  initialTourState,
  isLastStep,
  tourProgress,
  tourReducer,
  type TourState,
} from "../lib/tour-machine";
import { useAnchorRect } from "../lib/use-anchor-rect";
import { TourCard } from "./tour-card";
import { TourSpotlight } from "./tour-spotlight";

export interface TourStep {
  id: string;
  /** Matches an element's data-tour-anchor value. */
  anchor: string;
  eyebrow: string;
  title: string;
  /** Italic second line of the headline, like the onboarding headlines. */
  turn?: string;
  body: string;
  /** Preferred side of the anchor, in logical terms; the engine maps start/end for RTL and flips on collision. */
  side?: "top" | "bottom" | "start" | "end";
  /** Extra padding around the anchor's rectangle, px. */
  padding?: number;
  /** Replaces the last step's Done button, e.g. "Connect your tools". Selecting it finishes the tour. */
  action?: { label: string; onSelect: () => void };
}

export type TourEvent =
  | { type: "started" }
  | { type: "step_viewed" | "next" | "back"; stepId: string; index: number }
  | { type: "skipped" | "finished"; stepId: string; index: number };

export interface TourHostProps {
  steps: TourStep[];
  /** The tour shows only while true; false pauses it and keeps the current step. */
  run: boolean;
  onEvent?: (event: TourEvent) => void;
  /** Called once, after the exit animation starts. */
  onFinish: (reason: "finished" | "skipped") => void;
}

/**
 * A spotlight tour over whatever is on screen. It never navigates: a step
 * whose anchor isn't there is passed over. The layer is mounted in <body>
 * only while the tour runs.
 */
export function TourHost({ steps, run, onEvent, onFinish }: TourHostProps) {
  const [state, dispatch] = useReducer(tourReducer, initialTourState);
  const count = steps.length;
  const latest = useRef({ steps, state, onEvent, onFinish });
  latest.current = { steps, state, onEvent, onFinish };
  const started = useRef(false);
  const ended = useRef(false);
  const viewedVisit = useRef(0);
  const actedVisit = useRef(0);

  const emit = useCallback((event: TourEvent) => {
    latest.current.onEvent?.(event);
  }, []);

  useEffect(() => {
    if (!run || state.status !== "idle") return;
    if (!started.current) {
      started.current = true;
      emit({ type: "started" });
    }
    dispatch({ type: "start", count });
  }, [run, state.status, count, emit]);

  useEffect(() => {
    if (state.status !== "done" || ended.current) return;
    ended.current = true;
    const reason = state.outcome ?? "finished";
    emit({
      type: reason,
      stepId: latest.current.steps[state.index]?.id ?? "",
      index: state.index,
    });
    latest.current.onFinish(reason);
  }, [state.status, state.outcome, state.index, emit]);

  /** Runs a control once per visit, so a double click can't skip a step. */
  const act = useCallback((handler: (current: TourState) => void) => {
    const current = latest.current.state;
    if (current.status !== "active" || actedVisit.current === current.visit) {
      return;
    }
    actedVisit.current = current.visit;
    handler(current);
  }, []);

  const stepAt = (current: TourState) =>
    latest.current.steps[current.index] as TourStep;

  const next = () =>
    act((current) => {
      const step = stepAt(current);
      if (isLastStep(current, latest.current.steps.length)) {
        dispatch({ type: "finish" });
        step.action?.onSelect();
        return;
      }
      emit({ type: "next", stepId: step.id, index: current.index });
      dispatch({ type: "next", count: latest.current.steps.length });
    });

  const back = () => {
    if (!canGoBack(latest.current.state)) return;
    act((current) => {
      emit({ type: "back", stepId: stepAt(current).id, index: current.index });
      dispatch({ type: "back" });
    });
  };

  const skip = () =>
    act((current) =>
      dispatch({
        type: isLastStep(current, latest.current.steps.length)
          ? "finish"
          : "skip",
      })
    );

  const viewed = useCallback(() => {
    const current = latest.current.state;
    if (current.status !== "active" || viewedVisit.current === current.visit) {
      return;
    }
    viewedVisit.current = current.visit;
    emit({
      type: "step_viewed",
      stepId: latest.current.steps[current.index]?.id ?? "",
      index: current.index,
    });
  }, [emit]);

  const missing = useCallback(() => {
    const current = latest.current.state;
    dispatch({
      type: "missing",
      index: current.index,
      count: latest.current.steps.length,
    });
  }, []);

  const step = steps[state.index];
  const showing = run && state.status === "active" && step !== undefined;
  const progress = tourProgress(state, count);

  return (
    <AnimatePresence>
      {showing ? (
        <TourLayer
          key="tour"
          step={step}
          position={progress.position}
          total={progress.total}
          canGoBack={canGoBack(state)}
          last={isLastStep(state, count)}
          onNext={next}
          onBack={back}
          onSkip={skip}
          onViewed={viewed}
          onMissing={missing}
        />
      ) : null}
    </AnimatePresence>
  );
}

function TourLayer({
  step,
  onViewed,
  onMissing,
  ...card
}: {
  step: TourStep;
  position: number;
  total: number;
  canGoBack: boolean;
  last: boolean;
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
  onViewed: () => void;
  onMissing: () => void;
}) {
  const anchor = useAnchorRect(step.anchor, step.padding);
  const lastRect = useRef(anchor.status === "found" ? anchor.rect : null);
  if (anchor.status === "found") lastRect.current = anchor.rect;

  useEffect(() => {
    if (anchor.status === "found") onViewed();
    if (anchor.status === "missing") onMissing();
  }, [anchor.status, onViewed, onMissing]);

  return (
    <>
      <TourSpotlight rect={lastRect.current} stepKey={step.id} />
      <AnimatePresence mode="wait" propagate>
        {anchor.status === "found" ? (
          <TourCard key={step.id} step={step} rect={anchor.rect} {...card} />
        ) : null}
      </AnimatePresence>
    </>
  );
}
