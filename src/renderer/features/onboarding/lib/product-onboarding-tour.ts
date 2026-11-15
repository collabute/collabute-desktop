/** After setup, Home shows a short tour, then asks for one spoken request. */
export const PRODUCT_ONBOARDING_TOUR_ID = "first-run-tour-v2";

/** In the order Home shows them. */
export const PRODUCT_ONBOARDING_TOUR_STEPS = ["app_tour", "first_ask"] as const;

export type ProductOnboardingTourStep =
  (typeof PRODUCT_ONBOARDING_TOUR_STEPS)[number];

export interface ProductOnboardingTourState {
  status: "active" | "done";
  completedSteps: ProductOnboardingTourStep[];
  startedAt: number;
  completedAt?: number;
}

export interface ProductOnboardingTourStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface ProductOnboardingTourRunState {
  isAuthenticated: boolean;
  isLoading: boolean;
  needsOnboarding: boolean;
  needsPersonalOnboarding: boolean;
  needsPermissions: boolean;
  isConnected: boolean;
  tourStatus: ProductOnboardingTourState["status"] | null | undefined;
  activeView: string;
}

export function canRunProductOnboardingTour(
  state: ProductOnboardingTourRunState
): boolean {
  return (
    state.isAuthenticated &&
    !state.isLoading &&
    !state.needsOnboarding &&
    !state.needsPersonalOnboarding &&
    !state.needsPermissions &&
    state.isConnected &&
    state.tourStatus === "active" &&
    state.activeView === "home"
  );
}

/** The first step still to do, or null once the tour is done. */
export function getCurrentProductOnboardingTourStep(
  state: ProductOnboardingTourState | null | undefined
): ProductOnboardingTourStep | null {
  if (state?.status !== "active") return null;
  return (
    PRODUCT_ONBOARDING_TOUR_STEPS.find(
      (step) => !state.completedSteps.includes(step)
    ) ?? null
  );
}

export function getProductOnboardingTourStorageKey(userId: string): string {
  return `collabute:product-onboarding-tour:${PRODUCT_ONBOARDING_TOUR_ID}:${userId}`;
}

export function createProductOnboardingTourState(
  now = Date.now()
): ProductOnboardingTourState {
  return {
    status: "active",
    completedSteps: [],
    startedAt: now,
  };
}

export function readProductOnboardingTourState(
  storage: ProductOnboardingTourStorage,
  userId: string
): ProductOnboardingTourState | null {
  const raw = storage.getItem(getProductOnboardingTourStorageKey(userId));
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as Partial<ProductOnboardingTourState>;
    const completedSteps = Array.isArray(parsed.completedSteps)
      ? parsed.completedSteps.filter(isProductOnboardingTourStep)
      : [];

    if (parsed.status !== "active" && parsed.status !== "done") {
      return null;
    }

    return {
      status: parsed.status,
      completedSteps,
      startedAt:
        typeof parsed.startedAt === "number" ? parsed.startedAt : Date.now(),
      completedAt:
        typeof parsed.completedAt === "number" ? parsed.completedAt : undefined,
    };
  } catch {
    return null;
  }
}

export function writeProductOnboardingTourState(
  storage: ProductOnboardingTourStorage,
  userId: string,
  state: ProductOnboardingTourState
): void {
  storage.setItem(
    getProductOnboardingTourStorageKey(userId),
    JSON.stringify(state)
  );
}

export function activateProductOnboardingTour(
  storage: ProductOnboardingTourStorage,
  userId: string,
  now = Date.now()
): ProductOnboardingTourState {
  const current = readProductOnboardingTourState(storage, userId);
  if (current?.status === "done") return current;

  const next = current ?? createProductOnboardingTourState(now);
  writeProductOnboardingTourState(storage, userId, next);
  return next;
}

export function completeProductOnboardingTourStep(
  state: ProductOnboardingTourState,
  step: ProductOnboardingTourStep,
  now = Date.now()
): ProductOnboardingTourState {
  if (state.status === "done" || state.completedSteps.includes(step)) {
    return state;
  }

  const completedSteps = [...state.completedSteps, step];
  const isDone = PRODUCT_ONBOARDING_TOUR_STEPS.every((requiredStep) =>
    completedSteps.includes(requiredStep)
  );

  return {
    ...state,
    status: isDone ? "done" : "active",
    completedSteps,
    completedAt: isDone ? now : state.completedAt,
  };
}

function isProductOnboardingTourStep(
  value: unknown
): value is ProductOnboardingTourStep {
  return (
    typeof value === "string" &&
    PRODUCT_ONBOARDING_TOUR_STEPS.includes(value as ProductOnboardingTourStep)
  );
}
