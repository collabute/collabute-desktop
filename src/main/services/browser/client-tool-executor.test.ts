import { describe, expect, it } from "bun:test";
import type { BrowserState, ClientToolCall, FillReviewRequest } from "../../../shared/types/browser";
import type { AgentPage, DescribedElement, PressLimits } from "./agent-page";
import type { BrowserService } from "./browser-service";
import { ClientToolExecutor } from "./client-tool-executor";
import { ClientToolError } from "./errors";

const URL_ = "https://apply.example.com/form";

const field = (ref: string, overrides: Partial<DescribedElement> = {}): DescribedElement => ({
  ref,
  kind: "input",
  tag: "input",
  inputType: "text",
  labels: { labelFor: `Label ${ref}` },
  value: "",
  visible: true,
  readOnly: false,
  ...overrides,
});

function setup(
  elements: DescribedElement[],
  options: {
    allowed?: boolean;
    describeAfterReview?: (ref: string) => DescribedElement | null;
    // Runs inside page.click, before the guard sees the element.
    beforeClick?: () => void;
    // Runs in page.check/chooseRadio before the write (may throw, as the page does).
    beforePress?: (ref: string, pressBy: number | undefined) => void | Promise<void>;
    // Runs in page.fill before its limits are checked and the text is typed.
    beforeType?: (ref: string) => void;
  } = {}
) {
  const writes: { ref: string; value: string }[] = [];
  const clicks: string[] = [];
  // The pressBy each page press was given, by ref.
  const pressBys: [string, number | undefined][] = [];
  const reviews: FillReviewRequest[] = [];
  const marked: string[][] = [];
  const approved: string[] = [];
  const ended: string[] = [];
  let reviewed = false;
  const byRef = new Map(elements.map((e) => [e.ref, e]));
  let onReview: (r: FillReviewRequest) => void = () => undefined;
  let probe = { url: URL_, hasVisiblePasswordField: true, pageText: "Sign in", visibleFieldCount: 2 };
  let pageChanged: () => void = () => undefined;
  let currentUrl = URL_;
  const agentStates: BrowserState["agent"][] = [];
  const userSteps: [string, boolean][] = [];

  const page = {
    url: () => currentUrl,
    title: () => "Form",
    describe: async (refs: string[]) =>
      refs.map((r) =>
        reviewed && options.describeAfterReview ? options.describeAfterReview(r) : (byRef.get(r) ?? null)
      ),
    click: async (ref: string, guard?: (el: DescribedElement) => void, limits?: PressLimits) => {
      const el = byRef.get(ref);
      options.beforeClick?.();
      if (guard && el) guard(el);
      // As the page does: checked right before the press.
      limits?.canPress?.();
      clicks.push(ref);
      pressBys.push([ref, limits?.pressBy]);
    },
    fill: async (ref: string, value: string, limits?: PressLimits) => {
      options.beforeType?.(ref);
      // As the page does: checked right before typing.
      limits?.canPress?.();
      writes.push({ ref, value });
      return value;
    },
    select: async (ref: string, value: string) => {
      writes.push({ ref, value });
      return value;
    },
    check: async (ref: string, checked: boolean, limits?: PressLimits) => {
      pressBys.push([ref, limits?.pressBy]);
      await options.beforePress?.(ref, limits?.pressBy);
      limits?.canPress?.();
      writes.push({ ref, value: String(checked) });
      return String(checked);
    },
    chooseRadio: async (ref: string, value: string, limits?: PressLimits) => {
      pressBys.push([ref, limits?.pressBy]);
      await options.beforePress?.(ref, limits?.pressBy);
      limits?.canPress?.();
      writes.push({ ref, value });
      return value;
    },
    markFilled: async (refs: string[]) => {
      marked.push(refs);
    },
    signInProbe: async () => probe,
    snapshot: async () => ({ url: currentUrl, title: "Form", elements: [...byRef.values()], unreadableFrames: [], omittedLinks: 0 }),
    trackActivity: async () => undefined,
    // The page is already quiet: a click settles at once.
    quietFor: async () => 10_000,
  } as unknown as AgentPage;

  const state: BrowserState = {
    tabs: [{ tabId: "t1", url: URL_, title: "Form", loading: false, canGoBack: false, canGoForward: false }],
    activeTabId: "t1",
    agent: { active: false, tabId: null, action: null },
  };

  const service = {
    hasWindow: () => true,
    getState: () => state,
    ensureVisible: async () => true,
    getTab: () => ({ id: "t1" }),
    activateTab: () => undefined,
    lastUserInputAt: () => 0,
    isLoading: () => false,
    getAgentPage: () => page,
    setAgentState: (agent: BrowserState["agent"]) => agentStates.push(agent),
    setUserStep: (tabId: string, active: boolean) => userSteps.push([tabId, active]),
    focusTab: () => undefined,
    watchPageChanges: (_id: string, cb: () => void) => {
      pageChanged = cb;
      return () => {
        pageChanged = () => undefined;
      };
    },
    markAgentDriving: () => undefined,
    waitForSettle: async () => undefined,
    isTabLoading: () => false,
    isWriteAllowed: () => options.allowed ?? false,
    approveOrigin: (_c: string, origin: string) => approved.push(origin),
    sendFillReview: (r: FillReviewRequest) => {
      reviews.push(r);
      queueMicrotask(() => {
        reviewed = true;
        onReview(r);
      });
      return true;
    },
    sendFillReviewEnded: (id: string) => ended.push(id),
    takeBlockedAgentNavigation: () => null,
    createTab: () => "t1",
  } as unknown as BrowserService;

  const executor = new ClientToolExecutor(service, () => true);
  return {
    executor,
    writes,
    clicks,
    pressBys,
    marked,
    reviews,
    approved,
    ended,
    agentStates,
    userSteps,
    setProbe: (next: typeof probe) => {
      probe = next;
    },
    changePage: () => pageChanged(),
    goTo: (url: string) => {
      currentUrl = url;
      pageChanged();
    },
    respondWith: (fn: (r: FillReviewRequest) => void) => {
      onReview = fn;
    },
  };
}

const call = (name: ClientToolCall["name"], args: Record<string, unknown>, timeoutMs = 30_000): ClientToolCall => ({
  callId: `c-${Math.random()}`,
  toolCallId: "tc",
  name,
  arguments: args,
  timeoutMs,
});

describe("ClientToolExecutor policy", () => {
  it("refuses submit-like clicks", async () => {
    const { executor, clicks } = setup([field("e9", { kind: "button", tag: "button", labels: { text: "Submit" }, buttonType: "submit" })], { allowed: true });
    const result = await executor.execute(call("browserClick", { ref: "e9" }), { conversationId: "c1" });
    expect(result).toMatchObject({ ok: false, error: { code: "SUBMIT_REQUIRES_USER" } });
    expect(clicks).toEqual([]);
  });

  it("hands Gmail's Schedule send to the user with its reason code", async () => {
    const { executor, clicks } = setup(
      [
        field("e412", {
          kind: "button",
          tag: "div",
          labels: { ariaLabel: "Weitere Sendeoptionen" },
          gmailSend: true,
          gmailSchedule: true,
        }),
      ],
      { allowed: true }
    );
    const result = await executor.execute(call("browserClick", { ref: "e412" }), { conversationId: "c1" });
    expect(result).toMatchObject({ ok: false, error: { code: "SUBMIT_REQUIRES_USER" } });
    expect(!result.ok && result.error.message).toContain("(reason: schedule-send)");
    expect(clicks).toEqual([]);
  });

  it("hands an unknown button in a Gmail compose to the user, whatever its label", async () => {
    const { executor, clicks } = setup(
      [field("e41", { kind: "button", tag: "div", labels: { text: "Senden", ariaLabel: "Senden" }, gmailUnknownControl: true })],
      { allowed: true }
    );
    const result = await executor.execute(call("browserClick", { ref: "e41" }), { conversationId: "c1" });
    expect(result).toMatchObject({ ok: false, error: { code: "SUBMIT_REQUIRES_USER" } });
    expect(!result.ok && result.error.message).toContain("(reason: gmail-unknown-control)");
    expect(!result.ok && result.error.message).toContain("doesn't recognize");
    expect(clicks).toEqual([]);
  });

  it("hands an unknown link, checkbox or radio in a Gmail compose to the user, like a button", async () => {
    const { executor, clicks } = setup(
      [
        // A link the page flags is handed off even when it would navigate
        // (links skip the site approval otherwise).
        field("e70", { kind: "link", tag: "a", labels: { text: "Senden" }, href: "#send", gmailUnknownControl: true }),
        field("e74", { kind: "link", tag: "a", labels: { text: "Senden" }, href: "https://apply.example.com/send", gmailUnknownControl: true }),
        field("e71", { kind: "checkbox", tag: "div", checked: false, labels: { text: "Senden" }, gmailUnknownControl: true }),
        field("e72", { kind: "radio", tag: "input", inputType: "radio", labels: { ariaLabel: "Wann" }, gmailUnknownControl: true }),
      ],
      { allowed: true }
    );
    for (const ref of ["e70", "e74", "e71", "e72"]) {
      const result = await executor.execute(call("browserClick", { ref }), { conversationId: "c1" });
      expect(result).toMatchObject({ ok: false, error: { code: "SUBMIT_REQUIRES_USER" } });
      expect(!result.ok && result.error.message, ref).toContain("(reason: gmail-unknown-control)");
    }
    expect(clicks).toEqual([]);
  });

  it("hands a Gmail dialog's button to the user as gmail-dialog, with its own message", async () => {
    const { executor, clicks } = setup(
      [field("e84", { kind: "button", tag: "button", labels: { text: "OK" }, gmailSend: true, gmailDialog: true })],
      { allowed: true }
    );
    const result = await executor.execute(call("browserClick", { ref: "e84" }), { conversationId: "c1" });
    expect(result).toMatchObject({ ok: false, error: { code: "SUBMIT_REQUIRES_USER" } });
    const message = !result.ok ? result.error.message : "";
    expect(message).toContain("(reason: gmail-dialog)");
    expect(message).toContain("dialog");
    expect(message).not.toContain("Schedule send (reason");
    expect(clicks).toEqual([]);
  });

  it("gives the page the last moment it may press, before the call's deadline", async () => {
    const { executor, clicks, pressBys } = setup(
      [field("e8", { kind: "button", tag: "button", labels: { text: "Next" }, buttonType: "button" })],
      { allowed: true }
    );
    const started = Date.now();
    const result = await executor.execute(call("browserClick", { ref: "e8" }), { conversationId: "c1" });
    expect(result.ok).toBe(true);
    expect(clicks).toEqual(["e8"]);
    const [[ref, pressBy]] = pressBys;
    expect(ref).toBe("e8");
    expect(typeof pressBy).toBe("number");
    expect(pressBy as number).toBeGreaterThan(started);
    expect(pressBy as number).toBeLessThan(started + 30_000);
  });

  it("refuses Gmail's Send whatever its label, so it is never pressed without the user", async () => {
    const { executor, clicks } = setup(
      [field("e41", { kind: "button", tag: "div", labels: { ariaLabel: "Senden" }, gmailSend: true })],
      { allowed: true }
    );
    const result = await executor.execute(call("browserClick", { ref: "e41" }), { conversationId: "c1" });
    expect(result).toMatchObject({ ok: false, error: { code: "SUBMIT_REQUIRES_USER" } });
    expect(clicks).toEqual([]);
  });

  it("presses nothing once the call is out of time", async () => {
    const realNow = Date.now;
    const { executor, clicks } = setup(
      [field("e8", { kind: "button", tag: "button", labels: { text: "Next" }, buttonType: "button" })],
      {
        allowed: true,
        // The page took the whole budget to answer: the deadline has passed.
        beforeClick: () => {
          Date.now = () => realNow() + 60_000;
        },
      }
    );
    try {
      const result = await executor.execute(call("browserClick", { ref: "e8" }), { conversationId: "c1" });
      expect(result).toMatchObject({ ok: false, error: { code: "TIMEOUT" } });
    } finally {
      Date.now = realNow;
    }
    expect(clicks).toEqual([]);
  });

  it("presses nothing once the call was stopped", async () => {
    let stop: () => void = () => undefined;
    const { executor, clicks } = setup(
      [field("e8", { kind: "button", tag: "button", labels: { text: "Next" }, buttonType: "button" })],
      { allowed: true, beforeClick: () => stop() }
    );
    stop = () => executor.stopAgent();
    const result = await executor.execute(call("browserClick", { ref: "e8" }), { conversationId: "c1" });
    expect(result).toMatchObject({ ok: false, error: { code: "STOPPED_BY_USER" } });
    expect(clicks).toEqual([]);
  });

  it("refuses button clicks on origins the user hasn't opened or approved, but allows links", async () => {
    const { executor, clicks } = setup([
      field("e8", { kind: "button", tag: "button", labels: { text: "Next" }, buttonType: "button" }),
      field("e11", { kind: "link", tag: "a", labels: { text: "Docs" }, href: "https://apply.example.com/docs" }),
    ]);
    const button = await executor.execute(call("browserClick", { ref: "e8" }), { conversationId: "c1" });
    expect(button).toMatchObject({ ok: false, error: { code: "ORIGIN_NOT_ALLOWED" } });
    const link = await executor.execute(call("browserClick", { ref: "e11" }), { conversationId: "c1" });
    expect(link.ok).toBe(true);
    expect(clicks).toEqual(["e11"]);
  });

  it("returns the page with a click, without waiting out a navigation that never comes", async () => {
    const { executor, clicks } = setup(
      [
        field("e8", { kind: "button", tag: "button", labels: { text: "Open chat" }, buttonType: "button" }),
        field("e9", { kind: "editable", tag: "div", labels: { ariaLabel: "Message" } }),
      ],
      { allowed: true }
    );
    const started = Date.now();
    const result = await executor.execute(call("browserClick", { ref: "e8" }), { conversationId: "c1" });
    expect(Date.now() - started).toBeLessThan(800);
    expect(clicks).toEqual(["e8"]);
    expect(result).toMatchObject({ ok: true, result: { navigated: false, elementCount: 2 } });
    expect(String((result as { result: { snapshot: string } }).result.snapshot)).toContain("Message");
  });

  it("reviews before filling, refuses sensitive fields, and reports edits", async () => {
    const env = setup([
      field("e1"),
      field("e2", { kind: "textarea", tag: "textarea" }),
      field("e3", { inputType: "password", labels: { labelFor: "Password" } }),
      field("e4"),
    ]);
    env.respondWith((r) =>
      env.executor.respondFillReview({
        reviewId: r.reviewId,
        decision: "approve",
        fields: [
          { ref: "e1", value: "Acme", action: "fill" },
          { ref: "e2", value: "We build rockets.", action: "fill" },
          { ref: "e4", value: "", action: "ask" },
        ],
      })
    );
    const result = await env.executor.execute(
      call("browserFill", {
        fields: [
          { ref: "e1", value: "Acme", source: "company brain" },
          { ref: "e2", value: "We make rockets." },
          { ref: "e3", value: "secret" },
          { ref: "e4", value: "42" },
          { ref: "e99", value: "x" },
        ],
      }, 600_000),
      { conversationId: "c1" }
    );
    expect(env.reviews).toHaveLength(1);
    expect(env.reviews[0].fields.map((f) => f.ref)).toEqual(["e1", "e2", "e4"]);
    expect(env.reviews[0].fields[0].source).toBe("company brain");
    expect(env.writes).toEqual([
      { ref: "e1", value: "Acme" },
      { ref: "e2", value: "We build rockets." },
    ]);
    expect(env.approved).toEqual(["https://apply.example.com"]);
    expect(result.ok).toBe(true);
    const fill = (result as { result: Record<string, unknown[]> }).result;
    expect(fill.status).toBe("filled");
    expect(fill.edited).toEqual([{ ref: "e2", label: "Label e2", proposed: "We make rockets.", final: "We build rockets." }]);
    expect(fill.askUser).toEqual([{ ref: "e4", label: "Label e4" }]);
    expect((fill.refused as { ref: string }[]).map((r) => r.ref).sort()).toEqual(["e3", "e99"]);
  });

  it("writes nothing when the review is declined", async () => {
    const env = setup([field("e1")]);
    env.respondWith((r) => env.executor.respondFillReview({ reviewId: r.reviewId, decision: "decline", fields: [] }));
    const result = await env.executor.execute(call("browserFill", { fields: [{ ref: "e1", value: "x" }] }, 600_000), { conversationId: "c1" });
    expect(result).toMatchObject({ ok: true, result: { status: "declined" } });
    expect(env.writes).toEqual([]);
    expect(env.approved).toEqual([]);
  });

  it("fails in-flight calls with STOPPED_BY_USER on stop", async () => {
    const env = setup([field("e1")]);
    const pending = env.executor.execute(call("browserFill", { fields: [{ ref: "e1", value: "x" }] }, 600_000), { conversationId: "c1" });
    await new Promise((r) => setTimeout(r, 10));
    env.executor.stopAgent();
    expect(await pending).toMatchObject({ ok: false, error: { code: "STOPPED_BY_USER" } });
    expect(env.writes).toEqual([]);
  });

  it("stops when the chat request is aborted", async () => {
    const env = setup([field("e1")]);
    const controller = new AbortController();
    const pending = env.executor.execute(call("browserFill", { fields: [{ ref: "e1", value: "x" }] }, 600_000), {
      conversationId: "c1",
      signal: controller.signal,
    });
    await new Promise((r) => setTimeout(r, 10));
    controller.abort();
    expect(await pending).toMatchObject({ ok: false, error: { code: "STOPPED_BY_USER" } });
  });

  it("refuses a field that changed between review and typing", async () => {
    const env = setup([field("e1")], {
      describeAfterReview: (ref) => field(ref, { kind: "button", tag: "button", labels: { text: "Submit" } }),
    });
    env.respondWith((r) =>
      env.executor.respondFillReview({ reviewId: r.reviewId, decision: "approve", fields: [{ ref: "e1", value: "x", action: "fill" }] })
    );
    const result = await env.executor.execute(call("browserFill", { fields: [{ ref: "e1", value: "x" }] }, 600_000), { conversationId: "c1" });
    expect(env.writes).toEqual([]);
    expect((result as { result: { refused: { reason: string }[] } }).result.refused[0].reason).toMatch(/changed since review|Not a fillable/);
  });

  it("re-labelled fields are refused even when the kind matches", async () => {
    const env = setup([field("e1", { labels: { labelFor: "Company name" } })], {
      describeAfterReview: (ref) => field(ref, { labels: { labelFor: "Bank routing details" } }),
    });
    env.respondWith((r) =>
      env.executor.respondFillReview({ reviewId: r.reviewId, decision: "approve", fields: [{ ref: "e1", value: "Acme", action: "fill" }] })
    );
    const result = await env.executor.execute(call("browserFill", { fields: [{ ref: "e1", value: "Acme" }] }, 600_000), { conversationId: "c1" });
    expect(env.writes).toEqual([]);
    expect((result as { result: { refused: { reason: string }[] } }).result.refused[0].reason).toMatch(/Sensitive|changed since review/);
  });

  it("does not mark normalized checkbox answers as edited, and clears the review", async () => {
    const env = setup([field("e7", { kind: "checkbox", checked: false, labels: { labelWrap: "I agree" } })]);
    env.respondWith((r) =>
      env.executor.respondFillReview({ reviewId: r.reviewId, decision: "approve", fields: [{ ref: "e7", value: "true", action: "fill" }] })
    );
    const result = await env.executor.execute(call("browserFill", { fields: [{ ref: "e7", value: "yes" }] }, 600_000), { conversationId: "c1" });
    const fill = (result as { result: { edited: unknown[]; filled: unknown[] } }).result;
    expect(fill.filled).toHaveLength(1);
    expect(fill.edited).toEqual([]);
    expect(env.ended).toEqual([env.reviews[0].reviewId]);
  });

  it("runs the Gmail guard on radio and checkbox fills before the review", async () => {
    const box = (ref: string, extra: Partial<DescribedElement>) =>
      field(ref, { kind: "checkbox", tag: "div", checked: false, labels: { text: "Don't ask again" }, ...extra });
    const env = setup([
      box("e86", { gmailSend: true, gmailDialog: true }),
      field("e87", { kind: "radio", tag: "div", labels: { ariaLabel: "When" }, options: ["Tomorrow morning"], gmailSend: true, gmailSchedule: true }),
      box("e88", { gmailSend: true }),
      box("e89", {}),
      // A compose's checkbox or radio the page doesn't know (renamed hooks).
      box("e71", { gmailUnknownControl: true }),
      field("e72", { kind: "radio", tag: "div", labels: { ariaLabel: "Wann" }, options: ["Jetzt"], gmailUnknownControl: true }),
    ]);
    env.respondWith((r) =>
      env.executor.respondFillReview({
        reviewId: r.reviewId,
        decision: "approve",
        fields: r.fields.map((f) => ({ ref: f.ref, value: f.proposed, action: "fill" as const })),
      })
    );
    const result = await env.executor.execute(
      call("browserFill", {
        fields: [
          { ref: "e86", value: "true" },
          { ref: "e87", value: "Tomorrow morning" },
          { ref: "e88", value: "true" },
          { ref: "e89", value: "true" },
          { ref: "e71", value: "true" },
          { ref: "e72", value: "Jetzt" },
        ],
      }, 600_000),
      { conversationId: "c1" }
    );
    const fill = (result as { result: { refused: { ref: string; reason: string }[] } }).result;
    const reasons = new Map(fill.refused.map((r) => [r.ref, r.reason]));
    expect(reasons.get("e86")).toContain("(reason: gmail-dialog)");
    expect(reasons.get("e87")).toContain("(reason: schedule-send)");
    expect(reasons.get("e88")).toMatch(/send or submit/);
    expect(reasons.get("e71")).toContain("(reason: gmail-unknown-control)");
    expect(reasons.get("e72")).toContain("(reason: gmail-unknown-control)");
    // Only the ordinary checkbox is reviewed and clicked, with the deadline.
    expect(env.reviews[0].fields.map((f) => f.ref)).toEqual(["e89"]);
    expect(env.writes).toEqual([{ ref: "e89", value: "true" }]);
    expect(env.pressBys).toHaveLength(1);
    expect(typeof env.pressBys[0][1]).toBe("number");
  });

  it("re-runs the Gmail guard on a checkbox that became a dialog's after the review", async () => {
    const plain = field("e86", { kind: "checkbox", tag: "div", checked: false, labels: { text: "Don't ask again" } });
    const env = setup([plain], {
      describeAfterReview: (ref) => ({ ...plain, ref, gmailSend: true, gmailDialog: true }),
    });
    env.respondWith((r) =>
      env.executor.respondFillReview({ reviewId: r.reviewId, decision: "approve", fields: [{ ref: "e86", value: "true", action: "fill" }] })
    );
    const result = await env.executor.execute(call("browserFill", { fields: [{ ref: "e86", value: "true" }] }, 600_000), { conversationId: "c1" });
    expect(env.writes).toEqual([]);
    expect((result as { result: { refused: { reason: string }[] } }).result.refused[0].reason).toContain("(reason: gmail-dialog)");
  });

  it("keeps a fill's partial result when a click runs out of time, pressing nothing more", async () => {
    const box = (ref: string) => field(ref, { kind: "checkbox", tag: "input", inputType: "checkbox", checked: false, labels: { labelWrap: `Box ${ref}` } });
    const env = setup([field("e0"), box("e1"), box("e2")], {
      beforePress: () => {
        throw new ClientToolError("TIMEOUT", "Out of time before the click; nothing was pressed.");
      },
    });
    env.respondWith((r) =>
      env.executor.respondFillReview({
        reviewId: r.reviewId,
        decision: "approve",
        fields: r.fields.map((f) => ({ ref: f.ref, value: f.ref === "e0" ? "Acme" : "true", action: "fill" as const })),
      })
    );
    const result = await env.executor.execute(
      call("browserFill", { fields: [{ ref: "e0", value: "Acme" }, { ref: "e1", value: "true" }, { ref: "e2", value: "true" }] }, 600_000),
      { conversationId: "c1" }
    );
    expect(result.ok).toBe(true);
    const fill = (result as { result: { filled: { ref: string }[]; refused: { ref: string; reason: string }[] } }).result;
    // The text field written before the timeout is still reported and outlined.
    expect(fill.filled.map((f) => f.ref)).toEqual(["e0"]);
    expect(env.marked).toEqual([["e0"]]);
    // The checkbox that ran out of time and the one after it are refused, out of time.
    expect(fill.refused.map((r) => r.ref)).toEqual(["e1", "e2"]);
    for (const r of fill.refused) expect(r.reason).toMatch(/out of time/i);
    // Nothing more was pressed after the timeout.
    expect(env.writes).toEqual([{ ref: "e0", value: "Acme" }]);
    expect(env.pressBys.map(([ref]) => ref)).toEqual(["e1"]);
  });

  it("keeps a text-only fill's partial result once the deadline passes", async () => {
    const realNow = Date.now;
    const env = setup([field("e0"), field("e1"), field("e2")], {
      beforeType: (ref) => {
        // The deadline passes once the first field is typed.
        if (ref === "e1") Date.now = () => realNow() + 3_600_000;
      },
    });
    env.respondWith((r) =>
      env.executor.respondFillReview({
        reviewId: r.reviewId,
        decision: "approve",
        fields: r.fields.map((f) => ({ ref: f.ref, value: f.proposed, action: "fill" as const })),
      })
    );
    let result;
    try {
      result = await env.executor.execute(
        call("browserFill", { fields: [{ ref: "e0", value: "A" }, { ref: "e1", value: "B" }, { ref: "e2", value: "C" }] }, 600_000),
        { conversationId: "c1" }
      );
    } finally {
      Date.now = realNow;
    }
    expect(result.ok).toBe(true);
    const fill = (result as { result: { filled: { ref: string }[]; refused: { ref: string; reason: string }[] } }).result;
    expect(fill.filled.map((f) => f.ref)).toEqual(["e0"]);
    expect(env.marked).toEqual([["e0"]]);
    expect(fill.refused.map((r) => r.ref)).toEqual(["e1", "e2"]);
    for (const r of fill.refused) expect(r.reason).toMatch(/out of time.*not filled/i);
    expect(env.writes).toEqual([{ ref: "e0", value: "A" }]);
  });

  it("types nothing when Stop lands while a text field is being focused", async () => {
    let stop: () => void = () => undefined;
    const env = setup([field("e0")], { beforeType: () => stop() });
    stop = () => env.executor.stopAgent();
    env.respondWith((r) =>
      env.executor.respondFillReview({ reviewId: r.reviewId, decision: "approve", fields: [{ ref: "e0", value: "A", action: "fill" }] })
    );
    const result = await env.executor.execute(call("browserFill", { fields: [{ ref: "e0", value: "A" }] }, 600_000), { conversationId: "c1" });
    expect(result).toMatchObject({ ok: false, error: { code: "STOPPED_BY_USER" } });
    expect(env.writes).toEqual([]);
  });

  it("says a checkbox may have changed when its retry runs out of time after the click", async () => {
    const box = field("e1", { kind: "checkbox", tag: "input", inputType: "checkbox", checked: false, labels: { labelWrap: "Box" } });
    const env = setup([box], {
      beforePress: () => {
        throw new ClientToolError("TIMEOUT", "Out of time after its click; the field may have changed.", true);
      },
    });
    env.respondWith((r) =>
      env.executor.respondFillReview({ reviewId: r.reviewId, decision: "approve", fields: [{ ref: "e1", value: "true", action: "fill" }] })
    );
    const result = await env.executor.execute(call("browserFill", { fields: [{ ref: "e1", value: "true" }] }, 600_000), { conversationId: "c1" });
    const fill = (result as { result: { filled: unknown[]; refused: { ref: string; reason: string }[] } }).result;
    expect(fill.filled).toEqual([]);
    expect(fill.refused).toHaveLength(1);
    expect(fill.refused[0].reason).toMatch(/may not have been filled/);
    expect(fill.refused[0].reason).toMatch(/new snapshot/);
    expect(fill.refused[0].reason).not.toMatch(/; not filled/);
  });

  it("presses nothing when Stop lands while a checkbox click is under way", async () => {
    const box = field("e1", { kind: "checkbox", tag: "input", inputType: "checkbox", checked: false, labels: { labelWrap: "Box" } });
    let stop: () => void = () => undefined;
    const env = setup([box], { beforePress: () => stop() });
    stop = () => env.executor.stopAgent();
    env.respondWith((r) =>
      env.executor.respondFillReview({ reviewId: r.reviewId, decision: "approve", fields: [{ ref: "e1", value: "true", action: "fill" }] })
    );
    const result = await env.executor.execute(call("browserFill", { fields: [{ ref: "e1", value: "true" }] }, 600_000), { conversationId: "c1" });
    expect(result).toMatchObject({ ok: false, error: { code: "STOPPED_BY_USER" } });
    expect(env.writes).toEqual([]);
  });

  it("presses nothing when the user takes over while a radio click is under way", async () => {
    const radio = field("e1", { kind: "radio", tag: "input", inputType: "radio", labels: { labelWrap: "Size" }, options: ["S", "M"] });
    let takeOver: () => void = () => undefined;
    let pressed: Promise<unknown> = Promise.resolve();
    const env = setup([radio], {
      beforePress: () => {
        takeOver();
        // The page call keeps going after the call already answered.
        pressed = new Promise((r) => setTimeout(r, 5));
        return pressed as Promise<void>;
      },
    });
    takeOver = () => env.executor.takeOver("t1");
    env.respondWith((r) =>
      env.executor.respondFillReview({ reviewId: r.reviewId, decision: "approve", fields: [{ ref: "e1", value: "M", action: "fill" }] })
    );
    const result = await env.executor.execute(call("browserFill", { fields: [{ ref: "e1", value: "M" }] }, 600_000), { conversationId: "c1" });
    expect(result).toMatchObject({ ok: false, error: { code: "USER_TOOK_OVER" } });
    await pressed;
    await new Promise((r) => setTimeout(r, 5));
    expect(env.writes).toEqual([]);
  });

  it("keeps the agent off local and private networks", async () => {
    const env = setup([
      field("e11", { kind: "link", tag: "a", labels: { text: "Admin" }, href: "http://192.168.1.1/admin" }),
    ]);
    for (const url of ["http://localhost:3000", "http://10.0.0.5", "printer.local"]) {
      expect(await env.executor.execute(call("browserOpen", { url }, 45_000), { conversationId: "c1" })).toMatchObject({
        ok: false,
        error: { code: "NAVIGATION_FAILED" },
      });
    }
    expect(await env.executor.execute(call("browserClick", { ref: "e11" }), { conversationId: "c1" })).toMatchObject({
      ok: false,
      error: { code: "NAVIGATION_FAILED" },
    });
    expect(env.clicks).toEqual([]);
  });

  it("returns BROWSER_DISABLED when the preference is off", async () => {
    const env = setup([]);
    const disabled = new ClientToolExecutor(
      { hasWindow: () => true } as unknown as BrowserService,
      () => false
    );
    expect(await disabled.execute(call("browserListTabs", {}), { conversationId: "c1" })).toMatchObject({
      ok: false,
      error: { code: "BROWSER_DISABLED" },
    });
    expect(env.writes).toEqual([]);
  });
});

describe("browserWaitForUser", () => {
  const wait = (reason: string, timeoutMs = 540_000) =>
    call("browserWaitForUser", { reason, message: `  Sign in to Y Combinator to continue ${"x".repeat(300)}` }, timeoutMs);

  it("waits until the user presses I'm done, then approves the site", async () => {
    const env = setup([]);
    const pending = env.executor.execute(wait("captcha"), { conversationId: "c1" });
    await new Promise((r) => setTimeout(r, 10));
    const waiting = env.agentStates.find((a) => a.waitingForUser);
    expect(waiting).toMatchObject({ active: true, action: "Waiting for you", waitingForUser: { reason: "captcha" } });
    expect(waiting?.waitingForUser?.message.length).toBeLessThanOrEqual(160);
    expect(waiting?.waitingForUser?.message.startsWith("Sign in")).toBe(true);
    env.executor.finishUserStep();
    expect(await pending).toMatchObject({ ok: true, result: { status: "done", tabId: "t1", url: URL_ } });
    expect(env.approved).toEqual(["https://apply.example.com"]);
    expect(env.userSteps).toEqual([["t1", true], ["t1", false]]);
    expect(env.agentStates.at(-1)?.waitingForUser ?? null).toBeNull();
  });

  it("finishes a sign-in automatically once the page is no longer a sign-in page", async () => {
    const env = setup([]);
    const pending = env.executor.execute(wait("sign_in"), { conversationId: "c1" });
    await new Promise((r) => setTimeout(r, 10));
    env.changePage(); // still on the sign-in page
    await new Promise((r) => setTimeout(r, 1_600));
    env.setProbe({ url: URL_, hasVisiblePasswordField: false, pageText: "Your application", visibleFieldCount: 9 });
    env.changePage();
    expect(await pending).toMatchObject({ ok: true, result: { status: "done" } });
  });

  it("answers cancelled on Stop and timeout when time runs out, not errors", async () => {
    const env = setup([]);
    const pending = env.executor.execute(wait("other"), { conversationId: "c1" });
    await new Promise((r) => setTimeout(r, 10));
    env.executor.stopAgent();
    expect(await pending).toMatchObject({ ok: true, result: { status: "cancelled" } });
    expect(await env.executor.execute(wait("other", 3_000), { conversationId: "c1" })).toMatchObject({
      ok: true,
      result: { status: "timeout" },
    });
    expect(env.approved).toEqual([]);
    env.executor.finishUserStep(); // no-op with nothing waiting
  });
});

describe("Take over", () => {
  const wait = (timeoutMs = 540_000) =>
    call("browserWaitForUser", { reason: "other", message: "Your turn" }, timeoutMs);

  it("pauses the run: calls fail with USER_TOOK_OVER until the wait call picks the user up", async () => {
    const env = setup([field("e1")]);
    const fill = env.executor.execute(call("browserFill", { fields: [{ ref: "e1", value: "Acme" }] }, 600_000), {
      conversationId: "c1",
    });
    await new Promise((r) => setTimeout(r, 10));
    env.executor.takeOver("t1");
    expect(await fill).toMatchObject({ ok: false, error: { code: "USER_TOOK_OVER" } });
    expect(env.writes).toEqual([]);
    // The pane keeps saying the user is in control, not "idle".
    expect(env.agentStates.at(-1)).toMatchObject({ active: true, waitingForUser: { takenOver: true } });

    const snapshot = await env.executor.execute(call("browserSnapshot", {}), { conversationId: "c1" });
    expect(snapshot).toMatchObject({ ok: false, error: { code: "USER_TOOK_OVER" } });

    const pending = env.executor.execute(wait(), { conversationId: "c1" });
    await new Promise((r) => setTimeout(r, 10));
    expect(env.agentStates.at(-1)).toMatchObject({ waitingForUser: { takenOver: true, autoResume: true } });
    env.executor.finishUserStep(); // Hand back
    expect(await pending).toMatchObject({ ok: true, result: { status: "done", tabId: "t1" } });
    expect(env.agentStates.at(-1)?.active).toBe(false);
  });

  it("answers the wait at once when the user handed back before it arrived", async () => {
    const env = setup([field("e1")]);
    const fill = env.executor.execute(call("browserFill", { fields: [{ ref: "e1", value: "Acme" }] }, 600_000), {
      conversationId: "c1",
    });
    await new Promise((r) => setTimeout(r, 10));
    env.executor.takeOver("t1");
    await fill;
    env.executor.finishUserStep();
    expect(await env.executor.execute(wait(), { conversationId: "c1" })).toMatchObject({
      ok: true,
      result: { status: "done" },
    });
    // Back to normal: calls run again.
    const snapshot = await env.executor.execute(call("browserListTabs", {}), { conversationId: "c1" });
    expect(snapshot.ok).toBe(true);
  });

  it("continues on its own once the user is on another page and leaves it alone", async () => {
    const env = setup([field("e1")]);
    const fill = env.executor.execute(call("browserFill", { fields: [{ ref: "e1", value: "Acme" }] }, 600_000), {
      conversationId: "c1",
    });
    await new Promise((r) => setTimeout(r, 10));
    env.executor.takeOver("t1");
    await fill;
    // The user clicks Next before the model's wait call arrives.
    env.goTo("https://apply.example.com/form/step-2");
    const pending = env.executor.execute(wait(), { conversationId: "c1" });
    await new Promise((r) => setTimeout(r, 400));
    expect(env.agentStates.at(-1)?.waitingForUser?.resumeAt).toBeGreaterThan(Date.now());
    expect(await pending).toMatchObject({ ok: true, result: { status: "done", url: "https://apply.example.com/form/step-2" } });
  }, 8_000);

  it("Stop during a takeover refuses the run's later calls", async () => {
    const env = setup([field("e1")]);
    const stream = new AbortController();
    const fill = env.executor.execute(call("browserFill", { fields: [{ ref: "e1", value: "Acme" }] }, 600_000), {
      conversationId: "c1",
      signal: stream.signal,
    });
    await new Promise((r) => setTimeout(r, 10));
    env.executor.takeOver("t1");
    await fill;
    env.executor.stopAgent();
    expect(await env.executor.execute(wait(), { conversationId: "c1", signal: stream.signal })).toMatchObject({
      ok: false,
      error: { code: "STOPPED_BY_USER" },
    });
    expect(env.agentStates.at(-1)).toEqual({ active: false, tabId: null, action: null });
  });

  it("ends the takeover when the chat stream ends", async () => {
    const env = setup([field("e1")]);
    const stream = new AbortController();
    const fill = env.executor.execute(call("browserFill", { fields: [{ ref: "e1", value: "Acme" }] }, 600_000), {
      conversationId: "c1",
      signal: stream.signal,
    });
    await new Promise((r) => setTimeout(r, 10));
    env.executor.takeOver("t1");
    await fill;
    stream.abort();
    expect(env.agentStates.at(-1)).toEqual({ active: false, tabId: null, action: null });
    const snapshot = await env.executor.execute(call("browserListTabs", {}), { conversationId: "c1" });
    expect(snapshot.ok).toBe(true);
  });
});

describe("browserWaitForUser on a page change", () => {
  it("continues after a countdown once the user moved to another page", async () => {
    const env = setup([]);
    const pending = env.executor.execute(call("browserWaitForUser", { reason: "verification", message: "Enter the code" }, 540_000), {
      conversationId: "c1",
    });
    await new Promise((r) => setTimeout(r, 10));
    env.goTo("https://apply.example.com/form#section-2"); // an anchor isn't a new page
    await new Promise((r) => setTimeout(r, 400));
    expect(env.agentStates.at(-1)?.waitingForUser?.resumeAt ?? null).toBeNull();
    env.goTo("https://apply.example.com/dashboard");
    expect(await pending).toMatchObject({ ok: true, result: { status: "done" } });
    expect(env.approved).toEqual(["https://apply.example.com"]);
  }, 8_000);

  it("Keep control turns the automatic continue off", async () => {
    const env = setup([]);
    const pending = env.executor.execute(call("browserWaitForUser", { reason: "other", message: "Your turn" }, 540_000), {
      conversationId: "c1",
    });
    await new Promise((r) => setTimeout(r, 10));
    env.executor.keepControl();
    env.goTo("https://apply.example.com/next");
    await new Promise((r) => setTimeout(r, 600));
    const last = env.agentStates.at(-1)?.waitingForUser;
    expect(last).toMatchObject({ autoResume: false });
    expect(last?.resumeAt ?? null).toBeNull();
    env.executor.finishUserStep();
    expect(await pending).toMatchObject({ ok: true, result: { status: "done" } });
  });
});
