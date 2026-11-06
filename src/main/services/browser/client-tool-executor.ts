import { randomUUID } from "node:crypto";
import type {
  BrowserFillResult,
  BrowserWaitForUserResult,
  UserStepReason,
  UserStepState,
  BrowserToolName,
  ClientToolCall,
  ClientToolResult,
  FillReviewField,
  FillReviewRequest,
  FillReviewResponse,
} from "../../../shared/types/browser";
import type { AgentPage, DescribedElement, PressLimits } from "./agent-page";
import type { BrowserService } from "./browser-service";
import { ClientToolError, toClientToolError } from "./errors";
import { isPrivateNetworkUrl, normalizeAddress, originOf } from "./navigation-policy";
import { parseCheckboxValue } from "../../../shared/lib/checkbox-value";
import { analyzeElement, fillKind, findForwardPagingButton, formatSnapshot, isFillable } from "./snapshot";
import { looksLikeSignIn } from "./sign-in";

export interface ExecuteContext {
  conversationId: string;
  // Aborted when the chat request is cancelled.
  signal?: AbortSignal;
}

const REVEAL_WAIT_MS = 3_000;
/** After a click that doesn't navigate: see settleAfterClick. */
const SETTLE_POLL_MS = 80;
const SETTLE_MIN_MS = 120;
const SETTLE_QUIET_MS = 300;
const SETTLE_MAX_MS = 2_000;
const TIMEOUT_SAFETY_MS = 2_000;
/** No press starts this close to the deadline: a press after a TIMEOUT reply would be one nobody saw. */
const PRESS_MARGIN_MS = 500;
const DEFAULT_TIMEOUT_MS = 60_000;
/** The last moment a press may start; the page checks it again right before a DOM click. */
const pressBy = (deadline: number) => deadline - PRESS_MARGIN_MS;
const OUT_OF_TIME = "Out of time before the click; nothing was pressed.";

/**
 * What the page checks right before every press: nothing is pressed once the
 * call was stopped or taken over (its signal) or is out of time, even by a
 * click already under way when that happened.
 */
function pressLimits(signal: AbortSignal, deadline: number): Required<PressLimits> {
  const by = pressBy(deadline);
  return {
    pressBy: by,
    canPress: () => {
      throwIfAborted(signal);
      if (Date.now() >= by) throw new ClientToolError("TIMEOUT", OUT_OF_TIME);
    },
  };
}

/**
 * Why a Gmail control is the user's whatever they approved: Schedule send, a
 * button in a dialog opened while composing, or a compose button the page
 * doesn't know (a renamed Send, in any language). Same codes as Flow in Chrome.
 */
type GmailHandOff = "schedule-send" | "gmail-dialog" | "gmail-unknown-control";

const HAND_OFF_WHAT: Record<GmailHandOff, string> = {
  "schedule-send": "Flow never presses Gmail's Schedule send",
  "gmail-dialog":
    "Flow doesn't press buttons in a Gmail dialog opened while an email is being written (such as \"Send without a subject?\", Schedule send's times or Insert link): one of them could send it",
  "gmail-unknown-control":
    "Flow doesn't press a button in a Gmail compose that it doesn't recognize: it could be Send under another name or in another language",
};

function gmailHandOff(element: DescribedElement): GmailHandOff | null {
  if (element.gmailSchedule === true) return "schedule-send";
  if (element.gmailDialog === true) return "gmail-dialog";
  if (element.gmailUnknownControl === true) return "gmail-unknown-control";
  return null;
}

/** SUBMIT_REQUIRES_USER with the reason code in the message. */
function userPresses(reason: GmailHandOff): ClientToolError {
  return new ClientToolError(
    "SUBMIT_REQUIRES_USER",
    `${HAND_OFF_WHAT[reason]} (reason: ${reason}). Ask the user to press it themselves in Gmail; browserWaitForUser shows them the tab.`
  );
}
const DEFAULT_READ_CHARS = 20_000;
// After the page settles, wait this long before checking a sign-in is done.
const SIGN_IN_SETTLE_MS = 1_500;
const USER_STEP_MESSAGE_MAX = 160;
const USER_STEP_REASONS: readonly UserStepReason[] = ["sign_in", "captcha", "verification", "other"];
// After Take over, how long the model gets to call browserWaitForUser before
// the run counts as over (an older server, or the model ended its turn).
const TAKEOVER_PICKUP_MS = 60_000;
const TAKEOVER_MESSAGE = "You're in control.";
// Once the user is on another page: how long they must leave it alone, then
// how long the countdown runs before the agent continues.
const RESUME_IDLE_MS = 1_500;
const RESUME_COUNTDOWN_MS = 3_000;
const RESUME_POLL_MS = 250;

interface Inflight {
  controller: AbortController;
  conversationId: string;
  waitsForUser: boolean;
  // The chat stream's signal: aborted when the stream ends.
  streamSignal?: AbortSignal;
}

// The user pressed Take over; waiting for the model's browserWaitForUser.
interface Takeover {
  tabId: string;
  // The page when they took over. Leaving it counts as moving on.
  startUrl: string;
  handedBack: boolean;
  autoResume: boolean;
  streamSignal?: AbortSignal;
  release: () => void;
}

interface PendingReview {
  request: FillReviewRequest;
  resolve: (response: FillReviewResponse | null) => void;
}

/** The page's elements as browserSnapshot reports them. */
async function pageSnapshot(page: AgentPage) {
  const raw = await page.snapshot();
  const formatted = formatSnapshot(raw);
  return {
    url: raw.url,
    title: raw.title,
    snapshot: formatted.text,
    elementCount: formatted.elementCount,
    truncated: formatted.truncated,
  };
}

const stringArg = (args: Record<string, unknown>, key: string): string | undefined => {
  const value = args[key];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
};

/**
 * Runs the server's browser tool calls against the built-in browser.
 * Policy lives here, not in the prompt: sensitive fields, submit-like clicks,
 * and writes on origins the user hasn't opened or approved are refused in code.
 */
export class ClientToolExecutor {
  private readonly inflight = new Map<string, Inflight>();
  private readonly reviews = new Map<string, PendingReview>();
  private running = 0;
  // Finishers for browserWaitForUser calls waiting on the user.
  private readonly userSteps = new Set<() => void>();
  // Turn off the automatic continue for those calls (Keep control).
  private readonly keepControls = new Set<() => void>();
  private takeover: Takeover | null = null;
  // Chat streams the user stopped: their later calls are refused.
  private readonly stoppedStreams = new WeakSet<AbortSignal>();

  constructor(
    private readonly service: BrowserService,
    private readonly isEnabled: () => boolean
  ) {}

  async execute(call: ClientToolCall, ctx: ExecuteContext): Promise<ClientToolResult> {
    if (!this.isEnabled() || !this.service.hasWindow()) {
      return fail(call.callId, new ClientToolError("BROWSER_DISABLED", "The Collabute browser is turned off on this device."));
    }
    if (ctx.signal && this.stoppedStreams.has(ctx.signal)) {
      return fail(call.callId, new ClientToolError("STOPPED_BY_USER", "Stopped by the user."));
    }
    // While the user has the tab, only browserWaitForUser (which waits for
    // them) runs. Once they've handed back, the run just carries on.
    if (this.takeover && call.name !== "browserWaitForUser" && call.name !== "browserListTabs") {
      if (!this.takeover.handedBack) {
        return fail(
          call.callId,
          new ClientToolError(
            "USER_TOOK_OVER",
            "The user took over the tab. Call browserWaitForUser; it returns when they hand it back or move to another page."
          )
        );
      }
      this.endTakeover();
    }

    const controller = new AbortController();
    const stopFromChat = () =>
      controller.abort(new ClientToolError("STOPPED_BY_USER", "The chat was stopped."));
    if (ctx.signal?.aborted) stopFromChat();
    ctx.signal?.addEventListener("abort", stopFromChat, { once: true });

    const budget = Math.max(1_000, (call.timeoutMs || DEFAULT_TIMEOUT_MS) - TIMEOUT_SAFETY_MS);
    const deadline = Date.now() + budget;
    const timer = setTimeout(
      () => controller.abort(new ClientToolError("TIMEOUT", `${call.name} took longer than ${Math.round(budget / 1000)}s.`)),
      budget
    );
    // A user step resolves itself on stop/timeout ("cancelled"/"timeout"),
    // so it isn't raced against the abort signal like other calls.
    const waitsForUser = call.name === "browserWaitForUser";
    this.inflight.set(call.callId, {
      controller,
      conversationId: ctx.conversationId,
      waitsForUser,
      streamSignal: ctx.signal,
    });
    this.running += 1;

    try {
      const work = this.run(call, ctx.conversationId, controller.signal, deadline);
      const result = waitsForUser ? await work : await abortable(work, controller.signal);
      return { callId: call.callId, ok: true, result };
    } catch (error) {
      const reason = toClientToolError(controller.signal.aborted ? controller.signal.reason : error);
      if (waitsForUser && (reason.code === "STOPPED_BY_USER" || reason.code === "TIMEOUT")) {
        return { callId: call.callId, ok: true, result: this.userStepResult(call, reason.code === "TIMEOUT" ? "timeout" : "cancelled") };
      }
      return fail(call.callId, reason);
    } finally {
      clearTimeout(timer);
      ctx.signal?.removeEventListener("abort", stopFromChat);
      this.inflight.delete(call.callId);
      this.running -= 1;
      // During a takeover the pane keeps saying the user is in control.
      if (this.running === 0 && !this.takeover) {
        this.service.setAgentState({ active: false, tabId: null, action: null });
      }
    }
  }

  /** Stop: fails every in-flight call and cancels pending reviews. */
  stopAgent(): void {
    // A stopped run may still send calls (e.g. the wait after Take over).
    if (this.takeover?.streamSignal) this.stoppedStreams.add(this.takeover.streamSignal);
    this.endTakeover();
    for (const { controller, streamSignal } of this.inflight.values()) {
      if (streamSignal) this.stoppedStreams.add(streamSignal);
      controller.abort(new ClientToolError("STOPPED_BY_USER", "Stopped by the user."));
    }
    this.cancelReviews();
  }

  /**
   * Take over pauses the agent instead of ending its run. In-flight calls fail
   * with USER_TOOK_OVER, the model calls browserWaitForUser, and that call
   * returns when the user hands back or moves to another page.
   */
  takeOver(tabId?: string): void {
    const state = this.service.getState();
    const tab = this.service.getTab(tabId ?? state.agent.tabId ?? state.activeTabId);
    if (!tab) return;
    const running = [...this.inflight.values()].filter((entry) => !entry.waitsForUser);
    if (running.length && !this.takeover) {
      const streamSignal = running.find((entry) => entry.streamSignal)?.streamSignal;
      const onStreamEnd = () => this.endTakeover();
      const pickup = setTimeout(onStreamEnd, TAKEOVER_PICKUP_MS);
      streamSignal?.addEventListener("abort", onStreamEnd, { once: true });
      // Set before aborting so the failing calls don't reset the pane.
      this.takeover = {
        tabId: tab.id,
        startUrl: this.service.getAgentPage(tab.id)?.url() ?? "",
        handedBack: false,
        autoResume: true,
        streamSignal,
        release: () => {
          clearTimeout(pickup);
          streamSignal?.removeEventListener("abort", onStreamEnd);
        },
      };
      this.service.setUserStep(tab.id, true);
      this.publishTakeover();
      for (const { controller } of running) {
        controller.abort(new ClientToolError("USER_TOOK_OVER", "The user took over the tab."));
      }
      this.cancelReviews();
    }
    this.service.activateTab(tab.id);
    this.service.focusTab(tab.id);
  }

  /**
   * The user finished the step the agent is waiting on, or hands the tab back
   * after Take over. No-op if neither.
   */
  finishUserStep(): void {
    const takeover = this.takeover;
    if (takeover && !takeover.handedBack) {
      takeover.handedBack = true;
      this.service.setAgentState({ active: true, tabId: takeover.tabId, action: "Picking up", waitingForUser: null });
    }
    for (const finish of [...this.userSteps]) finish();
  }

  /** Keep control: don't continue on a page change; only Hand back / I'm done does. */
  keepControl(): void {
    if (this.takeover && !this.takeover.handedBack) {
      this.takeover.autoResume = false;
      this.publishTakeover();
    }
    for (const keep of [...this.keepControls]) keep();
  }

  /** Reviews still waiting for the user (the pane may mount after they were sent). */
  getPendingReviews(): FillReviewRequest[] {
    return [...this.reviews.values()].map((review) => review.request);
  }

  private cancelReviews(): void {
    for (const review of this.reviews.values()) review.resolve(null);
    this.reviews.clear();
  }

  private publishTakeover(): void {
    const takeover = this.takeover;
    if (!takeover) return;
    this.service.setAgentState({
      active: true,
      tabId: takeover.tabId,
      action: null,
      waitingForUser: { reason: "other", message: TAKEOVER_MESSAGE, takenOver: true, autoResume: takeover.autoResume },
    });
  }

  /** Hands a takeover to the browserWaitForUser call that waits for it. */
  private adoptTakeover(): Takeover | null {
    const takeover = this.takeover;
    if (!takeover) return null;
    this.takeover = null;
    takeover.release();
    return takeover;
  }

  /** A takeover nobody will pick up (Stop, stream end, no wait call): the tab is the user's. */
  private endTakeover(): void {
    const takeover = this.adoptTakeover();
    if (!takeover) return;
    this.service.setUserStep(takeover.tabId, false);
    if (this.running === 0) this.service.setAgentState({ active: false, tabId: null, action: null });
  }

  respondFillReview(response: FillReviewResponse): void {
    const pending = this.reviews.get(response?.reviewId);
    if (!pending) return;
    this.reviews.delete(response.reviewId);
    pending.resolve(response);
  }

  // ── dispatch ───────────────────────────────────────────────────────────

  private async run(
    call: ClientToolCall,
    conversationId: string,
    signal: AbortSignal,
    deadline: number
  ): Promise<unknown> {
    const args = (call.arguments ?? {}) as Record<string, unknown>;
    const name: BrowserToolName = call.name;

    if (name === "browserListTabs") {
      const state = this.service.getState();
      return {
        tabs: state.tabs.map((tab) => ({
          tabId: tab.tabId,
          url: tab.url,
          title: tab.title,
          active: tab.tabId === state.activeTabId,
        })),
      };
    }

    // The user should see what the agent is doing.
    await this.service.ensureVisible(REVEAL_WAIT_MS);
    throwIfAborted(signal);

    switch (name) {
      case "browserOpen":
        return this.open(args, deadline);
      case "browserWaitForUser":
        return this.waitForUser(args, conversationId, signal, deadline);
      case "browserSnapshot": {
        const { id, page } = this.resolveTab(args, "Reading the page");
        return { tabId: id, ...(await pageSnapshot(page)), signInRequired: await signInRequired(page) };
      }
      case "browserRead": {
        const { id, page } = this.resolveTab(args, "Reading the page");
        const maxChars = typeof args.maxChars === "number" && args.maxChars > 0 ? args.maxChars : DEFAULT_READ_CHARS;
        const { markdown, truncated } = await page.readText(maxChars);
        return { tabId: id, url: page.url(), title: page.title(), markdown, truncated };
      }
      case "browserClick":
        return this.click(args, conversationId, signal, deadline);
      case "browserScroll": {
        const direction = args.direction === "up" ? "up" : "down";
        const { id, page } = this.resolveTab(args, direction === "up" ? "Scrolling up" : "Scrolling down");
        const pages = typeof args.pages === "number" && args.pages > 0 ? args.pages : 1;
        const outcome = await page.scroll(direction, pages);
        return { tabId: id, ...outcome };
      }
      case "browserWaitFor": {
        const text = stringArg(args, "text");
        if (!text) throw new ClientToolError("INTERNAL", "browserWaitFor needs text.");
        const { id, page } = this.resolveTab(args, `Waiting for "${text.slice(0, 40)}"`);
        const requested = typeof args.timeoutMs === "number" && args.timeoutMs > 0 ? args.timeoutMs : 10_000;
        const wait = Math.max(0, Math.min(requested, deadline - Date.now() - 500));
        const found = await page.waitForText(text, wait, signal);
        return { tabId: id, found };
      }
      case "browserFill":
        return this.fill(args, conversationId, signal, deadline);
      default:
        throw new ClientToolError("INTERNAL", `Unknown browser tool: ${String(name)}`);
    }
  }

  private resolveTab(args: Record<string, unknown>, action: string): { id: string; page: AgentPage } {
    const requested = stringArg(args, "tabId");
    const tab = this.service.getTab(requested ?? null);
    if (!tab) {
      throw new ClientToolError("NO_TAB", requested ? `No tab with id ${requested}.` : "No browser tab is open.");
    }
    if (this.service.getState().activeTabId !== tab.id) this.service.activateTab(tab.id);
    const page = this.service.getAgentPage(tab.id);
    if (!page) throw new ClientToolError("NO_TAB", "The tab was closed.");
    this.service.setAgentState({ active: true, tabId: tab.id, action });
    return { id: tab.id, page };
  }

  private async open(args: Record<string, unknown>, deadline: number) {
    const input = stringArg(args, "url");
    const url = input ? normalizeAddress(input) : null;
    if (!url || url === "about:blank") {
      throw new ClientToolError("NAVIGATION_FAILED", "browserOpen needs an http(s) URL.");
    }
    assertPublicUrl(url);
    const current = this.service.getTab(null);
    const tabId =
      args.newTab === true || !current
        ? this.service.createTab(undefined, { activate: true })
        : current.id;
    const page = this.service.getAgentPage(tabId);
    if (!page) throw new ClientToolError("NO_TAB", "Could not open a tab.");
    let host = url;
    try {
      host = new URL(url).hostname;
    } catch {
      /* keep url */
    }
    this.service.setAgentState({ active: true, tabId, action: `Opening ${host}` });
    this.service.takeBlockedAgentNavigation(tabId);
    this.service.markAgentDriving(tabId, deadline - Date.now() + 2_000);
    try {
      await page.navigate(url, deadline - Date.now() - 1_000);
    } finally {
      // Keep a short tail for late client-side redirects.
      this.service.markAgentDriving(tabId, 2_000);
    }
    this.throwIfBlockedNavigation(tabId);
    // The page comes with the result, so the agent needn't ask for it next.
    const signIn = await signInRequired(page);
    const snapshot = signIn ? null : await pageSnapshot(page).catch(() => null);
    return { tabId, url: page.url(), title: page.title(), signInRequired: signIn, ...(snapshot ?? {}) };
  }

  // ── waiting on the user ────────────────────────────────────────────────

  /**
   * Hands the tab to the user for a step only they can do (sign in, captcha,
   * a verification code), or waits for them after Take over. Ends when they
   * press "I'm done" / "Hand back", when they move to another page and leave
   * it alone for a moment (a sign-in: once it's left behind), on Stop /
   * stream end ("cancelled"), or on timeout. The site they end up on is
   * approved for this conversation.
   */
  private async waitForUser(
    args: Record<string, unknown>,
    conversationId: string,
    signal: AbortSignal,
    deadline: number
  ): Promise<BrowserWaitForUserResult> {
    const takeover = this.adoptTakeover();
    const reason = takeover ? "other" : (USER_STEP_REASONS.find((r) => r === args.reason) ?? "other");
    const message = takeover
      ? TAKEOVER_MESSAGE
      : (stringArg(args, "message") ?? "Finish this step on the page, then press I'm done.")
          .replace(/\s+/g, " ")
          .slice(0, USER_STEP_MESSAGE_MAX);
    // Stay on the tab the user took over unless the model names one.
    const { id, page } = this.resolveTab(
      takeover && !stringArg(args, "tabId") ? { ...args, tabId: takeover.tabId } : args,
      "Waiting for you"
    );
    // Moving on from the page they were handed (or took over) continues the run.
    const startKey = stepKey(takeover?.startUrl || page.url());
    let autoResume = takeover?.autoResume ?? true;
    let resumeAt: number | null = null;
    const publish = () => {
      const waitingForUser: UserStepState = { reason, message, takenOver: Boolean(takeover), resumeAt, autoResume };
      this.service.setAgentState({ active: true, tabId: id, action: "Waiting for you", waitingForUser });
    };
    this.service.setUserStep(id, true);
    publish();
    // After Take over the user already has the page; don't move their focus.
    if (!takeover) this.service.focusTab(id);

    let status: BrowserWaitForUserResult["status"];
    try {
      status = takeover?.handedBack
        ? "done"
        : await new Promise<BrowserWaitForUserResult["status"]>((resolve) => {
            let settled = false;
            let settleTimer: ReturnType<typeof setTimeout> | null = null;
            const finish = (next: BrowserWaitForUserResult["status"]) => {
              if (settled) return;
              settled = true;
              clearTimeout(timer);
              if (settleTimer) clearTimeout(settleTimer);
              if (poll) clearInterval(poll);
              signal.removeEventListener("abort", onAbort);
              this.userSteps.delete(done);
              this.keepControls.delete(keepControl);
              unwatch();
              resolve(next);
            };
            const done = () => finish("done");
            const onAbort = () => finish("cancelled");
            const keepControl = () => {
              autoResume = false;
              resumeAt = null;
              publish();
            };
            // Answer "timeout" a moment before the call's own deadline.
            const timer = setTimeout(() => finish("timeout"), Math.max(0, deadline - Date.now() - 1_000));
            const unwatch =
              reason === "sign_in"
                ? this.service.watchPageChanges(id, () => {
                    if (settleTimer) clearTimeout(settleTimer);
                    settleTimer = setTimeout(() => {
                      void page
                        .signInProbe()
                        .then((probe) => {
                          if (!looksLikeSignIn(probe)) done();
                        })
                        .catch(() => undefined);
                    }, SIGN_IN_SETTLE_MS);
                  })
                : () => undefined;
            // On another page and left alone: count down, then continue. Any
            // click or keypress restarts the wait. A sign-in can span several
            // pages, so it uses the probe above instead.
            const poll =
              reason === "sign_in"
                ? null
                : setInterval(() => {
                    if (!autoResume) return;
                    const moved = !this.service.isLoading(id) && stepKey(page.url()) !== startKey;
                    const idle = Date.now() - this.service.lastUserInputAt(id) >= RESUME_IDLE_MS;
                    if (!moved || !idle) {
                      if (resumeAt !== null) {
                        resumeAt = null;
                        publish();
                      }
                    } else if (resumeAt === null) {
                      resumeAt = Date.now() + RESUME_COUNTDOWN_MS;
                      publish();
                    } else if (Date.now() >= resumeAt) {
                      done();
                    }
                  }, RESUME_POLL_MS);
            this.userSteps.add(done);
            this.keepControls.add(keepControl);
            signal.addEventListener("abort", onAbort, { once: true });
            if (signal.aborted) onAbort();
          });
    } finally {
      this.service.setUserStep(id, false);
      this.service.setAgentState({ active: true, tabId: id, action: null, waitingForUser: null });
    }
    if (status === "done") this.service.approveOrigin(conversationId, originOf(page.url()));
    return { tabId: id, status, url: page.url(), title: page.title() };
  }

  private userStepResult(call: ClientToolCall, status: BrowserWaitForUserResult["status"]): BrowserWaitForUserResult {
    const requested = stringArg((call.arguments ?? {}) as Record<string, unknown>, "tabId");
    const tab = this.service.getTab(requested ?? null);
    const url = tab && !tab.webContents.isDestroyed() ? tab.webContents.getURL() : "";
    const title = tab && !tab.webContents.isDestroyed() ? tab.webContents.getTitle() : "";
    return { tabId: tab?.id ?? requested ?? "", status, url, title };
  }

  private async click(
    args: Record<string, unknown>,
    conversationId: string,
    signal: AbortSignal,
    deadline: number
  ) {
    const ref = stringArg(args, "ref");
    if (!ref) throw new ClientToolError("REF_NOT_FOUND", "browserClick needs a ref.");
    const { id, page } = this.resolveTab(args, "Clicking");
    const before = page.url();
    let label = ref;
    let navigates = false;
    const limits = pressLimits(signal, deadline);
    // Policy runs on the element as described by the same page evaluation
    // that returns the click point.
    const guard = (element: DescribedElement) => {
      if (!element.visible) {
        throw new ClientToolError("REF_NOT_FOUND", `Element ${ref} is not on the page. Take a new snapshot.`);
      }
      const analyzed = analyzeElement(element);
      label = analyzed.label || ref;
      // Gmail's Schedule send (the arrow beside Send, its menu item), a
      // dialog opened while composing, and compose buttons that are neither
      // a known send nor a known safe control, found by Gmail's hooks in any
      // language. Same hand-off as Flow in Chrome, reason code in the message.
      const handOff = gmailHandOff(element);
      if (handOff) throw userPresses(handOff);
      // Every other submit-like control, Gmail's Send and Send & Archive
      // included, is the user's: the built-in browser has no confirmed press.
      if (analyzed.submitLike) {
        throw new ClientToolError(
          "SUBMIT_REQUIRES_USER",
          `"${label}" submits or commits something. Ask the user to click it.`
        );
      }
      const isLink = element.kind === "link" && isNavigationHref(element.href, before);
      navigates = isLink;
      if (isLink && element.href) assertPublicUrl(new URL(element.href, before).toString(), before);
      if (!isLink && !this.service.isWriteAllowed(conversationId, originOf(before))) {
        throw new ClientToolError(
          "ORIGIN_NOT_ALLOWED",
          `The agent can only press buttons on sites the user opened or approved. Fill a field here first (the review approves the site) or ask the user to click "${label}".`
        );
      }
      // The guard runs right before the press: a call that already timed out
      // or was stopped (its reply may be sent) presses nothing.
      limits.canPress();
      this.service.setAgentState({ active: true, tabId: id, action: `Clicking "${label.slice(0, 40)}"` });
    };
    this.service.takeBlockedAgentNavigation(id);
    this.service.markAgentDriving(id, 30_000);
    try {
      await page.trackActivity();
      // The limits are checked again right before every press (a Stop or
      // takeover reaches a click under way), and the page checks the deadline
      // before a DOM click: a busy page may run it after this call answered.
      await page.click(ref, guard, limits);
      const loadMs = Math.max(0, Math.min(15_000, deadline - Date.now() - 1_000));
      // A link to another page waits for it to start loading; anything else
      // (a chat opening in an app) only until the page stops changing.
      if (navigates) await this.service.waitForSettle(id, 1_500, loadMs);
      else await this.settleAfterClick(id, page, loadMs);
    } finally {
      this.service.markAgentDriving(id, 2_000);
    }
    this.throwIfBlockedNavigation(id);
    // The page as it is now comes with the result.
    const snapshot = await pageSnapshot(page).catch(() => null);
    return { tabId: id, url: page.url(), title: page.title(), navigated: page.url() !== before, ...(snapshot ?? {}) };
  }

  /** After a click in an app: done once the page hasn't changed for 300ms (2s at most). */
  private async settleAfterClick(id: string, page: AgentPage, loadMs: number): Promise<void> {
    const started = Date.now();
    for (;;) {
      await new Promise((resolve) => setTimeout(resolve, SETTLE_POLL_MS));
      const elapsed = Date.now() - started;
      if (this.service.isTabLoading(id)) {
        await this.service.waitForSettle(id, 0, Math.max(0, loadMs - elapsed));
        return;
      }
      if (elapsed >= SETTLE_MAX_MS) return;
      if (elapsed >= SETTLE_MIN_MS && (await page.quietFor()) >= SETTLE_QUIET_MS) return;
    }
  }

  private throwIfBlockedNavigation(tabId: string): void {
    const blocked = this.service.takeBlockedAgentNavigation(tabId);
    if (blocked) {
      throw new ClientToolError(
        "NAVIGATION_FAILED",
        `The page tried to send the agent to a local or private network address (${blocked}). The agent can't open those; the user can open it from the address bar.`
      );
    }
  }

  // ── fill with review ───────────────────────────────────────────────────

  private async fill(
    args: Record<string, unknown>,
    conversationId: string,
    signal: AbortSignal,
    deadline: number
  ): Promise<BrowserFillResult> {
    const requested = parseFillFields(args.fields);
    const { id, page } = this.resolveTab(args, `Preparing ${requested.length} fields`);
    const result: BrowserFillResult = {
      tabId: id,
      status: "filled",
      filled: [],
      edited: [],
      skipped: [],
      askUser: [],
      refused: [],
    };
    if (!requested.length) return result;

    const described = await page.describe(requested.map((f) => f.ref));
    const reviewFields: FillReviewField[] = [];
    requested.forEach((field, index) => {
      const element = described[index];
      const refusal = refusalFor(element) ?? fillClickRefusal(element as DescribedElement);
      const label = element ? analyzeElement(element).label || field.ref : field.ref;
      if (refusal) {
        result.refused.push({ ref: field.ref, label, reason: refusal });
        return;
      }
      const analyzed = analyzeElement(element as DescribedElement);
      const raw = analyzed.raw;
      reviewFields.push({
        ref: field.ref,
        label: analyzed.label || field.ref,
        kind: fillKind(raw),
        proposed: field.value,
        current: raw.kind === "checkbox" ? (raw.checked ? "true" : "false") : (raw.value ?? ""),
        ...(analyzed.maxLength ? { maxLength: analyzed.maxLength } : {}),
        ...(analyzed.wordLimit ? { wordLimit: analyzed.wordLimit } : {}),
        ...(raw.required ? { required: true } : {}),
        ...(raw.options?.length ? { options: raw.options } : {}),
        ...(field.source ? { source: field.source } : {}),
      });
    });
    if (!reviewFields.length) return result;

    const reviewOrigin = originOf(page.url());
    const request: FillReviewRequest = {
      reviewId: randomUUID(),
      tabId: id,
      url: page.url(),
      fields: reviewFields,
      refused: result.refused,
    };
    this.service.setAgentState({ active: true, tabId: id, action: "Waiting for your review" });
    const response = await this.awaitReview(request, signal, deadline);
    throwIfAborted(signal);
    if (!response || response.decision !== "approve") {
      return { ...result, status: "declined" };
    }

    // The review is the approval for writing on this site.
    this.service.approveOrigin(conversationId, reviewOrigin);

    const decisions = new Map(
      (Array.isArray(response.fields) ? response.fields : []).map((f) => [f.ref, f])
    );
    const toFill: { field: FillReviewField; value: string }[] = [];
    for (const field of reviewFields) {
      const decision = decisions.get(field.ref);
      if (!decision || decision.action === "skip") result.skipped.push({ ref: field.ref, label: field.label });
      else if (decision.action === "ask") result.askUser.push({ ref: field.ref, label: field.label });
      else toFill.push({ field, value: typeof decision.value === "string" ? decision.value : field.proposed });
    }
    if (!toFill.length) return result;

    if (originOf(page.url()) !== reviewOrigin) {
      for (const { field } of toFill) {
        result.refused.push({ ref: field.ref, label: field.label, reason: "The page changed before filling." });
      }
      return result;
    }

    this.service.setAgentState({ active: true, tabId: id, action: `Filling ${toFill.length} field${toFill.length === 1 ? "" : "s"}` });
    // Re-check right before typing: the page may have changed since the review.
    const current = await page.describe(toFill.map((f) => f.field.ref));
    const written: string[] = [];
    const limits = pressLimits(signal, deadline);
    let outOfTime = false;
    for (let i = 0; i < toFill.length; i += 1) {
      throwIfAborted(signal);
      // Past the press deadline every kind of field stops here, text included:
      // what was written is reported, the rest is refused.
      if (Date.now() >= limits.pressBy) outOfTime = true;
      if (outOfTime) {
        result.refused.push({ ref: toFill[i].field.ref, label: toFill[i].field.label, reason: "Out of time; not filled." });
        continue;
      }
      const { field, value } = toFill[i];
      const refusal =
        refusalFor(current[i]) ??
        fillClickRefusal(current[i] as DescribedElement) ??
        changedSinceReview(current[i], field);
      if (refusal) {
        result.refused.push({ ref: field.ref, label: field.label, reason: refusal });
        continue;
      }
      try {
        const final = await this.writeField(page, current[i] as DescribedElement, value, limits);
        result.filled.push({ ref: field.ref, label: field.label, value: final });
        if (!sameAnswer(field, value, field.proposed)) {
          result.edited.push({ ref: field.ref, label: field.label, proposed: field.proposed, final: value });
        }
        written.push(field.ref);
      } catch (error) {
        if (signal.aborted) throw signal.reason;
        // Out of time before a click or typing: nothing more is pressed in
        // this call, but what was already written is still reported.
        if (error instanceof ClientToolError && error.code === "TIMEOUT") {
          outOfTime = true;
          // A check/radio retry refused after its first press: that press may
          // have landed, so the agent has to look again.
          const reason = error.afterPress
            ? "Out of time after its click; it may not have been filled. Take a new snapshot."
            : "Out of time before writing it; not filled.";
          result.refused.push({ ref: field.ref, label: field.label, reason });
          continue;
        }
        const message = error instanceof Error ? error.message : String(error);
        result.refused.push({ ref: field.ref, label: field.label, reason: `Could not fill: ${message}` });
      }
    }
    await page.markFilled(written).catch(() => undefined);
    // Out of time: no snapshot for the hint, answer with what was written.
    if (outOfTime) return result;
    // Point the agent at the way forward on multi-page forms.
    try {
      const next = findForwardPagingButton((await page.snapshot()).elements);
      if (next) result.nextButton = next;
    } catch {
      // A hint only; the fill already happened.
    }
    return result;
  }

  private async writeField(
    page: AgentPage,
    element: DescribedElement,
    value: string,
    limits: PressLimits
  ): Promise<string> {
    switch (element.kind) {
      case "select":
        return page.select(element.ref, value);
      case "radio":
        return page.chooseRadio(element.ref, value, limits);
      case "checkbox": {
        const checked = parseCheckboxValue(value);
        if (checked === null) throw new Error(`expected "true" or "false", got "${value}"`);
        return page.check(element.ref, checked, limits);
      }
      default:
        return page.fill(element.ref, value, limits);
    }
  }

  private awaitReview(
    request: FillReviewRequest,
    signal: AbortSignal,
    deadline: number
  ): Promise<FillReviewResponse | null> {
    if (!this.service.sendFillReview(request)) {
      throw new ClientToolError("BROWSER_DISABLED", "The Collabute window is not available for review.");
    }
    return new Promise((resolve) => {
      // Run out of time as "declined" rather than an error, a moment before
      // the call's own timeout.
      const timer = setTimeout(() => finish(null), Math.max(0, deadline - Date.now() - 1_000));
      const onAbort = () => finish(null);
      const finish = (response: FillReviewResponse | null) => {
        clearTimeout(timer);
        signal.removeEventListener("abort", onAbort);
        this.reviews.delete(request.reviewId);
        // Clears the review card however it ended (answer, stop, timeout, stream end).
        this.service.sendFillReviewEnded(request.reviewId);
        resolve(response);
      };
      signal.addEventListener("abort", onAbort, { once: true });
      this.reviews.set(request.reviewId, { request, resolve: finish });
    });
  }
}

// The page can re-point a ref between review and typing; only write into the
// field the user actually reviewed.
function changedSinceReview(element: DescribedElement | null | undefined, field: FillReviewField): string | null {
  if (!element) return null;
  const analyzed = analyzeElement(element);
  if (fillKind(element) !== field.kind || (analyzed.label || element.ref) !== field.label) {
    return "Field changed since review.";
  }
  return null;
}

function sameAnswer(field: FillReviewField, a: string, b: string): boolean {
  if (field.kind === "checkbox") return parseCheckboxValue(a) === parseCheckboxValue(b);
  return a === b;
}

/**
 * The agent may not reach into local or private networks. Staying on the
 * private site the user already opened in this tab is fine.
 */
function assertPublicUrl(url: string, currentUrl?: string): void {
  if (isPrivateNetworkUrl(url) && !(currentUrl && sameOrigin(url, currentUrl))) {
    throw new ClientToolError(
      "NAVIGATION_FAILED",
      `The agent can't open local or private network addresses (${url}). The user can open it from the address bar.`
    );
  }
}

function sameOrigin(a: string, b: string): boolean {
  const origin = originOf(a);
  return origin !== null && origin === originOf(b);
}

async function signInRequired(page: AgentPage): Promise<boolean> {
  try {
    return looksLikeSignIn(await page.signInProbe());
  } catch {
    return false;
  }
}

function refusalFor(element: DescribedElement | null | undefined): string | null {
  if (!element) return "Field not found on the page.";
  const analyzed = analyzeElement(element);
  if (analyzed.sensitive) return "Sensitive field: the user types this.";
  if (element.kind === "file") return "File uploads are done by the user.";
  if (!isFillable(element)) return "Not a fillable field.";
  if (!element.visible) return "Field is hidden or disabled.";
  if (element.readOnly) return "Field is read-only.";
  return null;
}

/**
 * browserFill clicks radios and checkboxes: the same Gmail hand-off as
 * browserClick first, and nothing submit-like, which only the user presses.
 * Null when the click may go ahead.
 */
function fillClickRefusal(element: DescribedElement | null | undefined): string | null {
  if (!element || (element.kind !== "radio" && element.kind !== "checkbox")) return null;
  const handOff = gmailHandOff(element);
  if (handOff) return userPresses(handOff).message;
  if (element.gmailSend === true || analyzeElement(element).submitLike) {
    return "This option could send or submit something: ask the user to choose it.";
  }
  return null;
}

// Real links navigate (reading); "#" and javascript: links act as buttons (writes).
function isNavigationHref(href: string | undefined, pageUrl: string): boolean {
  if (!href) return false;
  try {
    const target = new URL(href, pageUrl);
    if (target.protocol !== "http:" && target.protocol !== "https:") return false;
    return !target.href.endsWith("#");
  } catch {
    return false;
  }
}

function parseFillFields(value: unknown): { ref: string; value: string; source?: string }[] {
  if (!Array.isArray(value)) return [];
  const byRef = new Map<string, { ref: string; value: string; source?: string }>();
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const entry = item as Record<string, unknown>;
    if (typeof entry.ref !== "string" || !entry.ref.trim()) continue;
    const ref = entry.ref.trim();
    byRef.set(ref, {
      ref,
      value: entry.value === undefined || entry.value === null ? "" : String(entry.value),
      ...(typeof entry.source === "string" && entry.source.trim() ? { source: entry.source.trim() } : {}),
    });
  }
  return [...byRef.values()];
}

/**
 * A page's identity for "the user moved on": origin, path and query, plus
 * hash routes (#/step-2) but not in-page anchors (#section).
 */
function stepKey(url: string): string {
  try {
    const parsed = new URL(url);
    const hashRoute = /^#[!/]/.test(parsed.hash) ? parsed.hash : "";
    return `${parsed.origin}${parsed.pathname}${parsed.search}${hashRoute}`;
  } catch {
    return url;
  }
}

function fail(callId: string, error: ClientToolError): ClientToolResult {
  return { callId, ok: false, error: { code: error.code, message: error.message } };
}

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) throw signal.reason ?? new ClientToolError("STOPPED_BY_USER", "Stopped.");
}

function abortable<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      }
    );
  });
}
