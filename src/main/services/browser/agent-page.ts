import type { WebContents } from "electron";
import { ClientToolError } from "./errors";
import {
  FILLED_OUTLINE_CSS,
  pageScriptExpression,
  type PageOp,
} from "./snapshot-script";
import type { RawElement, RawSnapshot } from "./snapshot";
import type { SignInSignals } from "./sign-in";

export interface DescribedElement extends RawElement {
  visible: boolean;
  readOnly: boolean;
}

/**
 * When a press may start. Checked main-side right before every press (between
 * the pointer move and the button press, and before every DOM click), so a
 * Stop, a takeover or a timeout reaches a click already under way.
 */
export interface PressLimits {
  /** Epoch ms: no press starts after it; the page checks it again right before a DOM click (TIMEOUT). */
  pressBy?: number;
  /** Throws (STOPPED_BY_USER / USER_TOOK_OVER / TIMEOUT) when no press may start now. */
  canPress?: () => void;
}

export interface ScrollOutcome {
  atTop: boolean;
  atBottom: boolean;
}

/**
 * What the agent can do to a page. Backend-agnostic: the built-in browser
 * implements it over CDP; a "use my Chrome" bridge can implement it later.
 * All write methods return the field's value as read back from the page.
 */
export interface AgentPage {
  url(): string;
  title(): string;
  snapshot(): Promise<RawSnapshot>;
  readText(maxChars: number): Promise<{ markdown: string; truncated: boolean }>;
  describe(refs: string[]): Promise<(DescribedElement | null)[]>;
  /**
   * Clicks a ref. `guard` sees the element as described in the same page
   * evaluation that produced the click point and may throw to refuse.
   * `limits` are checked right before every press; when they say no, nothing
   * is pressed and their error is thrown.
   */
  click(ref: string, guard?: (element: DescribedElement) => void, limits?: PressLimits): Promise<void>;
  /** `limits` are checked before the focus click and right before typing. */
  fill(ref: string, value: string, limits?: PressLimits): Promise<string>;
  select(ref: string, optionLabel: string): Promise<string>;
  check(ref: string, checked: boolean, limits?: PressLimits): Promise<string>;
  chooseRadio(ref: string, optionLabel: string, limits?: PressLimits): Promise<string>;
  scroll(direction: "up" | "down", pages: number): Promise<ScrollOutcome>;
  waitForText(text: string, timeoutMs: number, signal?: AbortSignal): Promise<boolean>;
  navigate(url: string, timeoutMs: number): Promise<void>;
  markFilled(refs: string[]): Promise<void>;
  signInProbe(): Promise<SignInSignals>;
  /** Starts noting when the page last changed; call before an action. */
  trackActivity(): Promise<void>;
  /** Ms since the page last changed (0 when unknown, e.g. after a navigation). */
  quietFor(): Promise<number>;
  dispose(): void;
}

const WORLD_NAME = "collabute-agent";
const DATE_LIKE = new Set(["date", "datetime-local", "time", "month", "week"]);
// Cmd on macOS, Ctrl elsewhere (CDP modifier bits: Ctrl=2, Meta=4).

const isContextError = (error: unknown): boolean =>
  /context|Execution context was destroyed|Cannot find|target navigated|No frame/i.test(
    error instanceof Error ? error.message : String(error)
  );

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const outOfTime = () => new ClientToolError("TIMEOUT", "Out of time before the click; nothing was pressed.");

/** Throws instead of pressing when `limits` say no press may start now. */
function beforePress(limits: PressLimits | undefined): void {
  limits?.canPress?.();
  if (limits?.pressBy !== undefined && Date.now() >= limits.pressBy) throw outOfTime();
}

interface TargetResult {
  found: boolean;
  optionFound?: boolean;
  options?: string[];
  option?: string;
  checked?: boolean;
  x?: number;
  y?: number;
  obscured?: boolean;
  element?: DescribedElement;
}

/**
 * AgentPage over `webContents.debugger` (CDP 1.3). Attached lazily on first
 * use; no remote-debugging port is opened. Page scripts run in an isolated
 * world so the page can't observe or tamper with them.
 */
export class CdpAgentPage implements AgentPage {
  private contextId: number | null = null;
  private cssKey: string | null = null;
  private listening = false;
  /** Presses sent so far (pointer presses and DOM clicks that ran). */
  private presses = 0;

  constructor(private readonly wc: WebContents) {}

  url(): string {
    return this.wc.isDestroyed() ? "" : this.wc.getURL();
  }

  title(): string {
    return this.wc.isDestroyed() ? "" : this.wc.getTitle();
  }

  private resetDocumentState = () => {
    this.contextId = null;
    this.cssKey = null;
  };

  private onDetach = () => {
    this.contextId = null;
  };

  private ensureAttached(): void {
    if (this.wc.isDestroyed()) {
      throw new ClientToolError("NO_TAB", "The tab was closed.");
    }
    if (!this.listening) {
      this.listening = true;
      this.wc.debugger.on("detach", this.onDetach);
      this.wc.on("did-navigate", this.resetDocumentState);
    }
    if (!this.wc.debugger.isAttached()) {
      try {
        this.wc.debugger.attach("1.3");
      } catch (error) {
        throw new ClientToolError(
          "INTERNAL",
          `Could not control this tab: ${error instanceof Error ? error.message : String(error)}`
        );
      }
      this.contextId = null;
    }
  }

  private async send<T = unknown>(method: string, params?: object): Promise<T> {
    this.ensureAttached();
    return (await this.wc.debugger.sendCommand(method, params)) as T;
  }

  private async isolatedContext(): Promise<number> {
    if (this.contextId !== null) return this.contextId;
    const tree = await this.send<{ frameTree: { frame: { id: string } } }>(
      "Page.getFrameTree"
    );
    const world = await this.send<{ executionContextId: number }>(
      "Page.createIsolatedWorld",
      { frameId: tree.frameTree.frame.id, worldName: WORLD_NAME, grantUniveralAccess: false }
    );
    this.contextId = world.executionContextId;
    return this.contextId;
  }

  private async run<T>(op: PageOp, arg?: unknown): Promise<T> {
    return this.evaluate<T>(pageScriptExpression(op, arg));
  }

  async trackActivity(): Promise<void> {
    await this.evaluate(
      `(() => { const s = globalThis.__flowActivity; if (s) { s.last = Date.now(); return; } const state = { last: Date.now() }; new MutationObserver(() => { state.last = Date.now(); }).observe(document.documentElement, { childList: true, subtree: true, characterData: true }); globalThis.__flowActivity = state; })()`
    ).catch(() => undefined);
  }

  async quietFor(): Promise<number> {
    const value = await this.evaluate<number>(
      `(() => { const s = globalThis.__flowActivity; return s ? Date.now() - s.last : 0; })()`
    ).catch(() => 0);
    return typeof value === "number" ? value : 0;
  }

  private async evaluate<T>(expression: string): Promise<T> {
    for (let attempt = 0; ; attempt += 1) {
      try {
        const contextId = await this.isolatedContext();
        const response = await this.send<{
          result?: { value?: unknown };
          exceptionDetails?: { text?: string; exception?: { description?: string } };
        }>("Runtime.evaluate", {
          expression,
          contextId,
          returnByValue: true,
          awaitPromise: false,
          silent: true,
        });
        if (response.exceptionDetails) {
          const detail =
            response.exceptionDetails.exception?.description ??
            response.exceptionDetails.text ??
            "Page script failed";
          throw new Error(detail.split("\n")[0]);
        }
        return response.result?.value as T;
      } catch (error) {
        if (error instanceof ClientToolError) throw error;
        // The document changed under us; build a fresh world once and retry.
        if (attempt < 2 && isContextError(error)) {
          this.contextId = null;
          await sleep(150);
          continue;
        }
        throw error;
      }
    }
  }

  async snapshot(): Promise<RawSnapshot> {
    const result = await this.run<RawSnapshot | null>("snapshot");
    if (!result) throw new Error("Snapshot returned nothing.");
    return result;
  }

  async readText(maxChars: number): Promise<{ markdown: string; truncated: boolean }> {
    return this.run("read", { maxChars });
  }

  async describe(refs: string[]): Promise<(DescribedElement | null)[]> {
    return this.run("describe", { refs });
  }

  private async mouseClick(x: number, y: number, limits: PressLimits | undefined): Promise<void> {
    const base = { x, y, button: "left" as const, pointerType: "mouse" as const };
    beforePress(limits);
    await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    // The move can take a while on a busy page: check right before the press.
    beforePress(limits);
    this.presses += 1;
    await this.send("Input.dispatchMouseEvent", { ...base, type: "mousePressed", buttons: 1, clickCount: 1 });
    await this.send("Input.dispatchMouseEvent", { ...base, type: "mouseReleased", buttons: 0, clickCount: 1 });
    await sleep(60);
  }

  /**
   * A click through the DOM, only if `limits` allow a press now. With
   * `pressBy`, the page also refuses it once that time has passed (a busy
   * page may run it after the call answered TIMEOUT).
   */
  private async domClick(ref: string, option: string | undefined, limits: PressLimits | undefined): Promise<boolean> {
    beforePress(limits);
    const pressBy = limits?.pressBy;
    const done = await this.run<{ ok: boolean; timedOut?: boolean } | null>("domClick", {
      ref,
      ...(option === undefined ? {} : { option }),
      ...(pressBy === undefined ? {} : { deadline: pressBy }),
    });
    if (done?.timedOut) throw outOfTime();
    if (done?.ok) this.presses += 1;
    return Boolean(done?.ok);
  }

  private async clickTarget(ref: string, target: TargetResult, option?: string, limits?: PressLimits): Promise<void> {
    if (target.obscured || target.x === undefined || target.y === undefined) {
      // Something covers the element (sticky header, cookie banner): a real
      // click would hit the cover, so click through the DOM instead. If the
      // element is gone, don't press at the old point: something else is there.
      if (await this.domClick(ref, option, limits)) return;
      throw new ClientToolError("REF_NOT_FOUND", `Element ${ref} is no longer on the page.`);
    }
    // Chromium drops pointer input to a document that hasn't painted yet (e.g.
    // a view that was never visible), so confirm the click arrived and fall
    // back to a DOM click if it didn't.
    await this.run("armClick");
    await this.mouseClick(target.x ?? 0, target.y ?? 0, limits);
    const seen = await this.run<{ seen: boolean }>("clickSeen").catch(() => ({ seen: true }));
    if (seen && !seen.seen) await this.domClick(ref, option, limits);
  }

  private async target(ref: string, option?: string): Promise<TargetResult> {
    const target = await this.run<TargetResult>("target", { ref, option });
    if (!target?.found) {
      throw new ClientToolError("REF_NOT_FOUND", `Element ${ref} is no longer on the page.`);
    }
    return target;
  }

  async click(ref: string, guard?: (element: DescribedElement) => void, limits?: PressLimits): Promise<void> {
    const target = await this.run<TargetResult>("target", { ref, describe: Boolean(guard) });
    if (!target?.found) {
      throw new ClientToolError("REF_NOT_FOUND", `Element ${ref} is no longer on the page.`);
    }
    if (guard) {
      if (!target.element) {
        throw new ClientToolError("REF_NOT_FOUND", `Element ${ref} is no longer on the page.`);
      }
      guard(target.element);
    }
    await this.clickTarget(ref, target, undefined, limits);
  }

  private async key(
    key: string,
    code: string,
    keyCode: number,
    extra: { modifiers?: number; commands?: string[] } = {}
  ): Promise<void> {
    await this.send("Input.dispatchKeyEvent", {
      type: "rawKeyDown",
      key,
      code,
      windowsVirtualKeyCode: keyCode,
      nativeVirtualKeyCode: keyCode,
      ...extra,
    });
    await this.send("Input.dispatchKeyEvent", {
      type: "keyUp",
      key,
      code,
      windowsVirtualKeyCode: keyCode,
      nativeVirtualKeyCode: keyCode,
      modifiers: extra.modifiers,
    });
  }

  async fill(ref: string, value: string, limits?: PressLimits): Promise<string> {
    const [element] = await this.describe([ref]);
    if (!element) {
      throw new ClientToolError("REF_NOT_FOUND", `Element ${ref} is no longer on the page.`);
    }
    if (element.inputType && DATE_LIKE.has(element.inputType)) {
      beforePress(limits);
      const set = await this.run<{ found: boolean; value?: string }>("setValue", { ref, value });
      return set.value ?? value;
    }

    // Focus, select everything, then type through Input.insertText so
    // React/Vue-controlled inputs see real beforeinput/input events.
    let focus = await this.run<{ found: boolean; focused?: boolean }>("focus", { ref, selectAll: true });
    if (!focus.found) {
      throw new ClientToolError("REF_NOT_FOUND", `Element ${ref} is no longer on the page.`);
    }
    if (!focus.focused) {
      await this.click(ref, undefined, limits);
      focus = await this.run("focus", { ref, selectAll: true });
      if (!focus.focused) throw new Error("Could not focus the field.");
    }
    // Stop, a takeover or the deadline may have come while focusing.
    beforePress(limits);
    if (value === "") {
      await this.key("Backspace", "Backspace", 8, { commands: ["deleteBackward"] });
    } else {
      await this.send("Input.insertText", { text: value });
    }
    await this.run("blur", { ref });
    const read = await this.run<{ found: boolean; value?: string }>("readValue", { ref });
    return read.value ?? value;
  }

  async select(ref: string, optionLabel: string): Promise<string> {
    const result = await this.run<{
      found: boolean;
      optionFound?: boolean;
      value?: string;
      options?: string[];
    }>("setSelect", { ref, label: optionLabel });
    if (!result.found) {
      throw new ClientToolError("REF_NOT_FOUND", `Element ${ref} is no longer on the page.`);
    }
    if (!result.optionFound) {
      throw new Error(`No option matches "${optionLabel}".`);
    }
    return result.value ?? optionLabel;
  }

  async check(ref: string, checked: boolean, limits?: PressLimits): Promise<string> {
    const target = await this.target(ref);
    if (target.checked !== checked) {
      const pressesBefore = this.presses;
      try {
        await this.clickTarget(ref, target, undefined, limits);
        // Custom widgets sometimes swallow the pointer click; try a DOM click once.
        if ((await this.target(ref)).checked !== checked) {
          await this.domClick(ref, undefined, limits);
        }
      } catch (error) {
        throw this.timeoutAfterPress(error, pressesBefore);
      }
    }
    const read = await this.run<{ value?: string }>("readValue", { ref });
    if (read.value !== String(checked)) throw new Error("The checkbox did not change.");
    return read.value;
  }

  async chooseRadio(ref: string, optionLabel: string, limits?: PressLimits): Promise<string> {
    const target = await this.target(ref, optionLabel);
    if (!target.optionFound) {
      throw new Error(`No option matches "${optionLabel}".`);
    }
    if (!target.checked) {
      const pressesBefore = this.presses;
      try {
        await this.clickTarget(ref, target, optionLabel, limits);
        if (!(await this.target(ref, optionLabel)).checked) {
          await this.domClick(ref, optionLabel, limits);
        }
      } catch (error) {
        throw this.timeoutAfterPress(error, pressesBefore);
      }
    }
    const after = await this.target(ref, optionLabel);
    if (!after.checked) throw new Error(`Could not select "${optionLabel}".`);
    return after.option ?? optionLabel;
  }

  /**
   * A TIMEOUT that refused a retry after an earlier press of the same action
   * was sent: that press may have changed the field, so say so.
   */
  private timeoutAfterPress(error: unknown, pressesBefore: number): unknown {
    if (!(error instanceof ClientToolError) || error.code !== "TIMEOUT" || this.presses === pressesBefore) {
      return error;
    }
    return new ClientToolError("TIMEOUT", "Out of time after its click; the field may have changed.", true);
  }

  async scroll(direction: "up" | "down", pages: number): Promise<ScrollOutcome> {
    return this.run("scroll", { direction, pages });
  }

  async waitForText(text: string, timeoutMs: number, signal?: AbortSignal): Promise<boolean> {
    const deadline = Date.now() + Math.max(0, timeoutMs);
    for (;;) {
      if (signal?.aborted) return false;
      try {
        const result = await this.run<{ found: boolean }>("findText", { text });
        if (result?.found) return true;
      } catch (error) {
        if (!isContextError(error)) throw error;
      }
      if (Date.now() >= deadline) return false;
      await sleep(Math.min(400, Math.max(50, deadline - Date.now())));
    }
  }

  async navigate(url: string, timeoutMs: number): Promise<void> {
    if (this.wc.isDestroyed()) throw new ClientToolError("NO_TAB", "The tab was closed.");
    let timer: ReturnType<typeof setTimeout> | null = null;
    const load = this.wc.loadURL(url).catch((error: unknown) => {
      // ERR_ABORTED (-3) means a redirect or a newer navigation replaced this one.
      const message = error instanceof Error ? error.message : String(error);
      if (/ERR_ABORTED|\(-3\)/.test(message)) return;
      throw new ClientToolError("NAVIGATION_FAILED", `Could not open ${url}: ${message}`);
    });
    // Slow pages: return once the budget is spent with whatever has loaded.
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, Math.max(1000, timeoutMs));
    });
    try {
      await Promise.race([load, timeout]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async signInProbe(): Promise<SignInSignals> {
    return this.run("signInProbe");
  }

  async markFilled(refs: string[]): Promise<void> {
    if (!refs.length) return;
    await this.run("markFilled", { refs });
    if (this.cssKey) return;
    this.cssKey = await this.wc.insertCSS(FILLED_OUTLINE_CSS);
  }

  dispose(): void {
    if (!this.listening) return;
    this.listening = false;
    if (this.wc.isDestroyed()) return;
    this.wc.debugger.removeListener("detach", this.onDetach);
    this.wc.removeListener("did-navigate", this.resetDocumentState);
    try {
      if (this.wc.debugger.isAttached()) this.wc.debugger.detach();
    } catch {
      /* already detached */
    }
  }
}
