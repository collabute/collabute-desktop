import {
  canRunProductOnboardingTour,
  activateProductOnboardingTour,
  completeProductOnboardingTourStep,
  getProductOnboardingTourStorageKey,
  readProductOnboardingTourState,
  writeProductOnboardingTourState,
} from "./product-onboarding-tour";

describe("product onboarding tour routing", () => {
  const readyState = {
    isAuthenticated: true,
    isLoading: false,
    needsOnboarding: false,
    needsPersonalOnboarding: false,
    needsPermissions: false,
    isConnected: true,
    tourStatus: "active" as const,
  };

  it("runs on Home when the account is ready", () => {
    expect(
      canRunProductOnboardingTour({
        ...readyState,
        activeView: "home",
      })
    ).toBe(true);
  });

  it("pauses instead of redirecting users away from meeting details", () => {
    expect(
      canRunProductOnboardingTour({
        ...readyState,
        activeView: "meetings",
      })
    ).toBe(false);
  });
});

class MemoryStorage {
  private values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

describe("product onboarding tour state", () => {
  it("activates a user-scoped tour once", () => {
    const storage = new MemoryStorage();
    const first = activateProductOnboardingTour(storage, "user-1", 100);
    const second = activateProductOnboardingTour(storage, "user-1", 200);

    expect(first).toEqual({
      status: "active",
      completedSteps: [],
      startedAt: 100,
    });
    expect(second.startedAt).toBe(100);
    expect(
      storage.getItem(getProductOnboardingTourStorageKey("user-1"))
    ).toBeTruthy();
  });

  it("marks the tour done after the first ask and ignores repeats", () => {
    let state = activateProductOnboardingTour(
      new MemoryStorage(),
      "user-1",
      100
    );

    state = completeProductOnboardingTourStep(state, "first_ask", 110);
    state = completeProductOnboardingTourStep(state, "first_ask", 120);

    expect(state).toEqual({
      status: "done",
      completedSteps: ["first_ask"],
      startedAt: 100,
      completedAt: 110,
    });
  });

  it("ignores malformed persisted state", () => {
    const storage = new MemoryStorage();
    storage.setItem(getProductOnboardingTourStorageKey("user-1"), "{bad-json");

    expect(readProductOnboardingTourState(storage, "user-1")).toBeNull();
  });

  it("filters unknown persisted steps", () => {
    const storage = new MemoryStorage();
    writeProductOnboardingTourState(storage, "user-1", {
      status: "active",
      completedSteps: ["first_ask"],
      startedAt: 100,
    });

    const raw = JSON.parse(
      storage.getItem(getProductOnboardingTourStorageKey("user-1")) ?? "{}"
    );
    raw.completedSteps.push("unknown_step", "connect_integration");
    storage.setItem(
      getProductOnboardingTourStorageKey("user-1"),
      JSON.stringify(raw)
    );

    expect(readProductOnboardingTourState(storage, "user-1")).toEqual({
      status: "active",
      completedSteps: ["first_ask"],
      startedAt: 100,
      completedAt: undefined,
    });
  });
});
