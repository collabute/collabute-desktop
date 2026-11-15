import { useCallback, useEffect, useRef, useState } from "react";
import {
  FEATURE_INTROS,
  markIntrosSeen,
} from "@renderer/features/feature-intro";
import { ONBOARDING_EVENTS } from "@renderer/lib/analytics/events";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import {
  PRODUCT_ONBOARDING_TOUR_ID,
  activateProductOnboardingTour,
  canRunProductOnboardingTour,
  completeProductOnboardingTourStep,
  createProductOnboardingTourState,
  getCurrentProductOnboardingTourStep,
  readProductOnboardingTourState,
  writeProductOnboardingTourState,
  type ProductOnboardingTourRunState,
  type ProductOnboardingTourState,
  type ProductOnboardingTourStep,
} from "../lib/product-onboarding-tour";

/** Home's entrance runs to about 450 ms; the tour starts once it has settled. */
const HOME_SETTLE_MS = 800;

export interface ProductOnboardingTourInputs extends Omit<
  ProductOnboardingTourRunState,
  "tourStatus"
> {
  userId: string | null | undefined;
  /** Home shows FlowHome: no chat thread open and no folder selected. */
  homeIdle: boolean;
  /** A dialog is up (paywall, shortcuts); the app tour waits behind it. */
  paused: boolean;
}

export interface ProductOnboardingTour {
  runAppTour: boolean;
  /** The app tour was started again from the account menu. */
  isReplay: boolean;
  /** Changes on every replay, so the tour starts over from its first stop. */
  appTourKey: number;
  runFirstAsk: boolean;
  /** "What's new" waits until the first-run tour is over. */
  featureIntrosEnabled: boolean;
  finishAppTour: () => void;
  completeFirstAsk: () => void;
  dismissFirstAsk: () => void;
  /** Starts the first-run tour for someone who just finished setup. */
  activate: (userId: string) => void;
  /** Shows the app tour again without touching the first-run state. */
  replay: () => void;
}

interface LoadedTour {
  userId: string | null;
  state: ProductOnboardingTourState | null;
}

/** Dev runs only: VITE_COLLABUTE_FIRST_RUN_TOUR=1 starts the first-run tour over on every launch. */
const RESTART_ON_LAUNCH =
  import.meta.env.DEV && import.meta.env.VITE_COLLABUTE_FIRST_RUN_TOUR === "1";

function loadTour(userId: string | null): LoadedTour {
  if (userId && RESTART_ON_LAUNCH) {
    const state = createProductOnboardingTourState();
    writeProductOnboardingTourState(localStorage, userId, state);
    return { userId, state };
  }
  return {
    userId,
    state: userId ? readProductOnboardingTourState(localStorage, userId) : null,
  };
}

/** The first-run tour on Home: the app tour, then the first-ask card. */
export function useProductOnboardingTour({
  userId: inputUserId,
  homeIdle,
  paused,
  ...runState
}: ProductOnboardingTourInputs): ProductOnboardingTour {
  const userId = inputUserId ?? null;
  const [tour, setTour] = useState(() => loadTour(userId));
  const [replaying, setReplaying] = useState(false);
  const [appTourKey, setAppTourKey] = useState(0);
  const [settled, setSettled] = useState(false);
  const tourRef = useRef(tour);

  if (tour.userId !== userId) {
    const next = loadTour(userId);
    tourRef.current = next;
    setTour(next);
    setReplaying(false);
  }

  const saveTour = useCallback((next: LoadedTour) => {
    tourRef.current = next;
    setTour(next);
  }, []);

  const completeStep = useCallback(
    (step: ProductOnboardingTourStep) => {
      const current = tourRef.current;
      if (!current.userId || current.state?.status !== "active") return;

      const next = completeProductOnboardingTourStep(current.state, step);
      if (next === current.state) return;

      writeProductOnboardingTourState(localStorage, current.userId, next);
      saveTour({ ...current, state: next });
      trackEvent(ONBOARDING_EVENTS.COMPLETED_STEP, {
        flowId: PRODUCT_ONBOARDING_TOUR_ID,
        stepId: step,
        completedSteps: next.completedSteps,
      });
      if (next.status === "done") {
        trackEvent(ONBOARDING_EVENTS.COMPLETED_FLOW, {
          flowId: PRODUCT_ONBOARDING_TOUR_ID,
          completedSteps: next.completedSteps,
        });
      }
    },
    [saveTour]
  );

  const finishAppTour = useCallback(() => {
    setReplaying(false);
    completeStep("app_tour");
  }, [completeStep]);

  const completeFirstAsk = useCallback(() => {
    completeStep("first_ask");
  }, [completeStep]);

  const dismissFirstAsk = useCallback(() => {
    const current = tourRef.current;
    if (!current.userId || !current.state) return;

    const next: ProductOnboardingTourState = {
      ...current.state,
      status: "done",
      completedAt: current.state.completedAt ?? Date.now(),
    };
    writeProductOnboardingTourState(localStorage, current.userId, next);
    saveTour({ ...current, state: next });
  }, [saveTour]);

  const activate = useCallback(
    (id: string) => {
      const next = activateProductOnboardingTour(localStorage, id);
      if (next.status !== "active") return;

      markIntrosSeen(
        localStorage,
        id,
        FEATURE_INTROS.map((intro) => intro.id)
      );
      saveTour({ userId: id, state: next });
    },
    [saveTour]
  );

  const replay = useCallback(() => {
    setReplaying(true);
    setAppTourKey((key) => key + 1);
  }, []);

  const currentStep = getCurrentProductOnboardingTourStep(tour.state);
  const ready = canRunProductOnboardingTour({
    ...runState,
    tourStatus: replaying ? "active" : tour.state?.status,
  });
  const homeReady = ready && homeIdle;

  useEffect(() => {
    if (!homeReady) {
      setSettled(false);
      return;
    }
    const timer = window.setTimeout(() => setSettled(true), HOME_SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [homeReady]);

  return {
    runAppTour:
      homeReady &&
      settled &&
      !paused &&
      (replaying || currentStep === "app_tour"),
    isReplay: replaying,
    appTourKey,
    runFirstAsk: ready && !replaying && currentStep === "first_ask",
    featureIntrosEnabled: !replaying && tour.state?.status !== "active",
    finishAppTour,
    completeFirstAsk,
    dismissFirstAsk,
    activate,
    replay,
  };
}
