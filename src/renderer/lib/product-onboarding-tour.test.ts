import {
  activateProductOnboardingTour,
  completeProductOnboardingTourStep,
  getProductOnboardingTourStorageKey,
  readProductOnboardingTourState,
  writeProductOnboardingTourState,
} from "./product-onboarding-tour";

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

  it("dedupes steps and marks the tour done after all required steps complete", () => {
    let state = activateProductOnboardingTour(
      new MemoryStorage(),
      "user-1",
      100
    );

    state = completeProductOnboardingTourStep(
      state,
      "connect_integration",
      110
    );
    state = completeProductOnboardingTourStep(
      state,
      "connect_integration",
      120
    );
    state = completeProductOnboardingTourStep(state, "capture_meeting", 130);
    state = completeProductOnboardingTourStep(state, "ask_chat", 140);

    expect(state).toEqual({
      status: "done",
      completedSteps: ["connect_integration", "capture_meeting", "ask_chat"],
      startedAt: 100,
      completedAt: 140,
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
      completedSteps: ["connect_integration"],
      startedAt: 100,
    });

    const raw = JSON.parse(
      storage.getItem(getProductOnboardingTourStorageKey("user-1")) ?? "{}"
    );
    raw.completedSteps.push("unknown_step");
    storage.setItem(
      getProductOnboardingTourStorageKey("user-1"),
      JSON.stringify(raw)
    );

    expect(readProductOnboardingTourState(storage, "user-1")).toEqual({
      status: "active",
      completedSteps: ["connect_integration"],
      startedAt: 100,
      completedAt: undefined,
    });
  });
});
