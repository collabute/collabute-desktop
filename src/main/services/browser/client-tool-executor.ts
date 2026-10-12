import { randomUUID } from "node:crypto";
import type {
  BrowserFillResult,
  BrowserWaitForUserResult,
  UserStepReason,
  BrowserToolName,
  ClientToolCall,
  ClientToolResult,
  FillReviewField,
  FillReviewRequest,
  FillReviewResponse,
} from "../../../shared/types/browser";
import type { AgentPage, DescribedElement } from "./agent-page";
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
const TIMEOUT_SAFETY_MS = 2_000;
const DEFAULT_TIMEOUT_MS = 60_000;
const DEFAULT_READ_CHARS = 20_000;
// After the page settles, wait this long before checking a sign-in is done.
const SIGN_IN_SETTLE_MS = 1_500;
const USER_STEP_MESSAGE_MAX = 160;
const USER_STEP_REASONS: readonly UserStepReason[] = ["sign_in", "captcha", "verification", "other"];


interface Inflight {
  controller: AbortController;
  conversationId: string;
}

interface PendingReview {
  request: FillReviewRequest;
  resolve: (response: FillReviewResponse | null) => void;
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

  constructor(
    private readonly service: BrowserService,
    private readonly isEnabled: () => boolean
  ) {}

  async execute(call: ClientToolCall, ctx: ExecuteContext): Promise<ClientToolResult> {
    if (!this.isEnabled() || !this.service.hasWindow()) {
      return fail(call.callId, new ClientToolError("BROWSER_DISABLED", "The Collabute browser is turned off on this device."));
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
    this.inflight.set(call.callId, { controller, conversationId: ctx.conversationId });
    this.running += 1;

    // A user step resolves itself on stop/timeout ("cancelled"/"timeout"),
    // so it isn't raced against the abort signal like other calls.
    const waitsForUser = call.name === "browserWaitForUser";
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
      if (this.running === 0) {
        this.service.setAgentState({ active: false, tabId: null, action: null });
      }
    }
  }

  /** Stop / Take over: fails every in-flight call and cancels pending reviews. */
  stopAgent(): void {
    for (const { controller } of this.inflight.values()) {
      controller.abort(new ClientToolError("STOPPED_BY_USER", "Stopped by the user."));
    }
    for (const review of this.reviews.values()) review.resolve(null);
    this.reviews.clear();
  }

  /** The user says they finished the step the agent is waiting on. No-op if none. */
  finishUserStep(): void {
    for (const finish of [...this.userSteps]) finish();
  }

  /** Reviews still waiting for the user (the pane may mount after they were sent). */
  getPendingReviews(): FillReviewRequest[] {
    return [...this.reviews.values()].map((review) => review.request);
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
        const raw = await page.snapshot();
        const formatted = formatSnapshot(raw);
        return {
          tabId: id,
          url: raw.url,
          title: raw.title,
          snapshot: formatted.text,
          elementCount: formatted.elementCount,
          truncated: formatted.truncated,
          signInRequired: await signInRequired(page),
        };
      }
      case "browserRead": {
        const { id, page } = this.resolveTab(args, "Reading the page");
        const maxChars = typeof args.maxChars === "number" && args.maxChars > 0 ? args.maxChars : DEFAULT_READ_CHARS;
        const { markdown, truncated } = await page.readText(maxChars);
        return { tabId: id, url: page.url(), title: page.title(), markdown, truncated };
      }
      case "browserClick":
        return this.click(args, conversationId, deadline);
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
    return { tabId, url: page.url(), title: page.title(), signInRequired: await signInRequired(page) };
  }

  // ── waiting on the user ────────────────────────────────────────────────

  /**
   * Hands the tab to the user for a step only they can do (sign in, captcha,
   * a verification code) and waits. Ends when they press "I'm done", when a
   * sign-in page is left behind, on Stop / stream end ("cancelled"), or on
   * timeout. The site they end up on is approved for this conversation.
   */
  private async waitForUser(
    args: Record<string, unknown>,
    conversationId: string,
    signal: AbortSignal,
    deadline: number
  ): Promise<BrowserWaitForUserResult> {
    const reason = USER_STEP_REASONS.find((r) => r === args.reason) ?? "other";
    const message = (stringArg(args, "message") ?? "Finish this step on the page, then press I'm done.")
      .replace(/\s+/g, " ")
      .slice(0, USER_STEP_MESSAGE_MAX);
    const { id, page } = this.resolveTab(args, "Waiting for you");
    this.service.setUserStep(id, true);
    this.service.setAgentState({ active: true, tabId: id, action: "Waiting for you", waitingForUser: { reason, message } });
    this.service.focusTab(id);

    let status: BrowserWaitForUserResult["status"];
    try {
      status = await new Promise<BrowserWaitForUserResult["status"]>((resolve) => {
        let settled = false;
        let settleTimer: ReturnType<typeof setTimeout> | null = null;
        const finish = (next: BrowserWaitForUserResult["status"]) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (settleTimer) clearTimeout(settleTimer);
          signal.removeEventListener("abort", onAbort);
          this.userSteps.delete(done);
          unwatch();
          resolve(next);
        };
        const done = () => finish("done");
        const onAbort = () => finish("cancelled");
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
        this.userSteps.add(done);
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

  private async click(args: Record<string, unknown>, conversationId: string, deadline: number) {
    const ref = stringArg(args, "ref");
    if (!ref) throw new ClientToolError("REF_NOT_FOUND", "browserClick needs a ref.");
    const { id, page } = this.resolveTab(args, "Clicking");
    const before = page.url();
    let label = ref;
    // Policy runs on the element as described by the same page evaluation
    // that returns the click point.
    const guard = (element: DescribedElement) => {
      if (!element.visible) {
        throw new ClientToolError("REF_NOT_FOUND", `Element ${ref} is not on the page. Take a new snapshot.`);
      }
      const analyzed = analyzeElement(element);
      label = analyzed.label || ref;
      if (analyzed.submitLike) {
        throw new ClientToolError(
          "SUBMIT_REQUIRES_USER",
          `"${label}" submits or commits something. Ask the user to click it.`
        );
      }
      const isLink = element.kind === "link" && isNavigationHref(element.href, before);
      if (isLink && element.href) assertPublicUrl(new URL(element.href, before).toString(), before);
      if (!isLink && !this.service.isWriteAllowed(conversationId, originOf(before))) {
        throw new ClientToolError(
          "ORIGIN_NOT_ALLOWED",
          `The agent can only press buttons on sites the user opened or approved. Fill a field here first (the review approves the site) or ask the user to click "${label}".`
        );
      }
      this.service.setAgentState({ active: true, tabId: id, action: `Clicking "${label.slice(0, 40)}"` });
    };
    this.service.takeBlockedAgentNavigation(id);
    this.service.markAgentDriving(id, 30_000);
    try {
      await page.click(ref, guard);
      await this.service.waitForSettle(id, 1_500, Math.max(0, Math.min(15_000, deadline - Date.now() - 1_000)));
    } finally {
      this.service.markAgentDriving(id, 2_000);
    }
    this.throwIfBlockedNavigation(id);
    return { tabId: id, url: page.url(), title: page.title(), navigated: page.url() !== before };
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
      const refusal = refusalFor(element);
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
    for (let i = 0; i < toFill.length; i += 1) {
      throwIfAborted(signal);
      const { field, value } = toFill[i];
      const refusal = refusalFor(current[i]) ?? changedSinceReview(current[i], field);
      if (refusal) {
        result.refused.push({ ref: field.ref, label: field.label, reason: refusal });
        continue;
      }
      try {
        const final = await this.writeField(page, current[i] as DescribedElement, value);
        result.filled.push({ ref: field.ref, label: field.label, value: final });
        if (!sameAnswer(field, value, field.proposed)) {
          result.edited.push({ ref: field.ref, label: field.label, proposed: field.proposed, final: value });
        }
        written.push(field.ref);
      } catch (error) {
        if (signal.aborted) throw signal.reason;
        const message = error instanceof Error ? error.message : String(error);
        result.refused.push({ ref: field.ref, label: field.label, reason: `Could not fill: ${message}` });
      }
    }
    await page.markFilled(written).catch(() => undefined);
    // Point the agent at the way forward on multi-page forms.
    try {
      const next = findForwardPagingButton((await page.snapshot()).elements);
      if (next) result.nextButton = next;
    } catch {
      // A hint only; the fill already happened.
    }
    return result;
  }

  private async writeField(page: AgentPage, element: DescribedElement, value: string): Promise<string> {
    switch (element.kind) {
      case "select":
        return page.select(element.ref, value);
      case "radio":
        return page.chooseRadio(element.ref, value);
      case "checkbox": {
        const checked = parseCheckboxValue(value);
        if (checked === null) throw new Error(`expected "true" or "false", got "${value}"`);
        return page.check(element.ref, checked);
      }
      default:
        return page.fill(element.ref, value);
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
