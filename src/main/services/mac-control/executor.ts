import { createHash, randomUUID } from "node:crypto";
import {
  isMacToolName,
  parseMacArgs,
  parseMacControlCall,
  type MacControlCapability,
  type MacToolArgs,
  type MacToolName,
} from "./catalogue";
import { ESCAPE_KEY, parseKeySequence, planStrokes } from "./keys";
import {
  BUTTON_ROLES,
  commitLabel,
  dragHold,
  FINDER_BUNDLE,
  isAiApp,
  isEditable,
  isFreeApp,
  isGuardedDialog,
  isPasswordManager,
  isLauncher,
  isShortAnswer,
  keyContext,
  longUrlTail,
  menuHold,
  opensExternalApp,
  opensRunnable,
  passwordExtension,
  permissionLabel,
  YES_BUTTON_ROLES,
  PREVIEW_MAX,
  runLabel,
  runnableName,
  screenPoint,
  textSize,
  trashLabel,
  visibleText,
  type FocusedElement,
  type FrontWindow,
  type ScreenshotFrame,
} from "./rails";

export type MacErrorCode =
  | "NO_PERMISSION"
  | "APP_NOT_FOUND"
  | "ELEMENT_NOT_FOUND"
  | "SECURE_FIELD"
  | "SECURE_INPUT"
  | "SCREEN_LOCKED"
  | "INVALID_ARGS"
  | "TIMEOUT"
  | "FAILED"
  | "NEEDS_APPROVAL"
  /** `approved` for a call that isn't held (unknown, expired, used, or other arguments). */
  | "NOT_HELD"
  /** `approved`, but what the call acts on isn't what the user said yes to. */
  | "TARGET_CHANGED";

/**
 * What to ask the user. `preview` is what would be typed, pasted or run:
 * typed and pasted text up to 300 characters plus "(+N more characters)";
 * a script, a shortcut's input or a link in full (at most 4000).
 */
export type MacApproval = { title: string; preview?: string };

/** The acknowledgement for one `mac-control:call`, and what agents' mac tools get. */
export type MacControlResponse =
  | { ok: true; result: Record<string, unknown> }
  | {
      ok: false;
      error: { code: MacErrorCode; message: string };
      /** Only with NEEDS_APPROVAL. */
      approval?: MacApproval;
    };

export type MacCallOptions = {
  /** The user said yes to this call, held under `callId`. */
  approved?: boolean;
  /** Ties an approved call to the one that was held. */
  callId?: string;
  /** Whose element numbers and screenshot: "flow" for Flow's calls, a run id for an agent. */
  session?: string;
};

/** A command's outcome; stdout is the AppleScript result or the shortcut's output. */
export type ExecResult = {
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
};

export type MacControlDeps = {
  /** One notch helper op (Accessibility.swift, MacControl.swift). */
  helper(
    op: string,
    args: Record<string, unknown>,
    timeoutMs: number
  ): Promise<Record<string, unknown>>;
  appleScript(script: string, timeoutMs: number): Promise<ExecResult>;
  /** Runs a shortcut, or lists them when `name` is "". */
  shortcut(
    name: string,
    input: string | undefined,
    timeoutMs: number
  ): Promise<ExecResult>;
  /** One line per call: tool, app, ok or the error code. Never text or clipboard contents. */
  log(line: string): void;
  sleep?(ms: number): Promise<void>;
  now?(): number;
  /** Tests only: shorter call limits. */
  timeouts?: { call: number; slow: number };
};

/** Each call gets this long; AppleScript and Shortcuts get longer. */
export const CALL_TIMEOUT_MS = 25_000;
export const SLOW_CALL_TIMEOUT_MS = 60_000;
/** A call waiting on the user's yes is kept this long. */
export const HOLD_MS = 5 * 60_000;
const MAX_HELD = 100;
const MAX_SESSIONS = 20;
/** Typed or pasted text shown in an approval. */
const TEXT_PREVIEW = 300;
/** Scripts and shortcut input are shown whole, so they can't be longer. */
export const SCRIPT_CAP = 4_000;
/** Spoken app names, read from a list at most this old. */
const APP_NAMES_MS = 10_000;
const HELPER_TIMEOUT_MS = 20_000;
const OUTPUT_CAP = 20_000;
/** After an action, a moment for the app to react before reading what's in front. */
const SETTLE_MS = 250;
/** Control characters mac_type refuses: everything but \t and \n. */
// eslint-disable-next-line no-control-regex -- matching control characters is the point
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B-\u001F\u007F]/;
const LINE_BREAK_OR_TAB = /[\n\r\t]/;

/** Helper ops that change something; they never run for an approved call whose check wasn't reached. */
const ACTING_OPS = new Set([
  "open",
  "click",
  "press",
  "set_value",
  "type",
  "key",
  "paste",
  "scroll",
  "drag",
  "menu",
  "clipboard",
]);

/**
 * Typed or pasted text for an approval, as `visibleText` shows it: line
 * breaks marked ↵ (Return), control characters escaped. Whole where the
 * text goes into a terminal; elsewhere the first 300 characters and how
 * many more there are.
 */
export function textPreview(text: string, whole = false): string {
  return visibleText(text, {
    returns: true,
    ...(whole ? {} : { cap: TEXT_PREVIEW }),
  });
}

/** The "… (+N more characters)" a capped preview ends with. */
const CAPPED_TAIL = /… \(\+\d+ more characters\)$/;

/**
 * What one approval shows for all of a call's reasons: each distinct
 * preview once, a capped one dropped when a whole one carries the same
 * text. Never cut: too long to show whole is refused.
 */
export function approvalPreview(
  holds: ReadonlyArray<{ preview?: string }>
): string | undefined {
  const previews = [
    ...new Set(holds.flatMap((hold) => (hold.preview ? [hold.preview] : []))),
  ];
  const kept = previews.filter((preview) => {
    const body = preview.replace(CAPPED_TAIL, "");
    return !previews.some(
      (other) =>
        other !== preview &&
        other.length > body.length &&
        other.startsWith(body)
    );
  });
  if (kept.length === 0) return undefined;
  const joined = kept.join("\n\n");
  if (joined.length > PREVIEW_MAX) {
    refuse(
      "INVALID_ARGS",
      `That's too long to show for approval (${joined.length} characters as shown, at most ${PREVIEW_MAX}). Split it.`
    );
  }
  return joined;
}

/** Tools that don't need Accessibility (screenshots need Screen Recording instead). */
const WITHOUT_ACCESSIBILITY = new Set<MacToolName>([
  "mac_apps",
  "mac_screenshot",
  "mac_applescript",
  "mac_shortcut",
  "mac_clipboard",
]);

const failure = (code: MacErrorCode, message: string): MacControlResponse => ({
  ok: false,
  error: { code, message },
});

const needsApproval = (
  title: string,
  preview?: string
): MacControlResponse => ({
  ok: false,
  error: {
    code: "NEEDS_APPROVAL",
    message: `This needs the user's OK first: ${title}. Ask them, and only if they say yes send the same call again (same callId and arguments) with approved: true.`,
  },
  approval: { title, ...(preview ? { preview } : {}) },
});

/** An early end to a call, carried up to the queue. */
class Refusal extends Error {
  constructor(readonly response: MacControlResponse) {
    super(
      response.ok
        ? "refused"
        : `${response.error.code}: ${response.error.message}`
    );
  }
}

const refuse = (code: MacErrorCode, message: string): never => {
  throw new Refusal(failure(code, message));
};

const str = (value: unknown): string =>
  typeof value === "string" ? value : "";
const num = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const clip = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;
const strings = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter(
        (item): item is string => typeof item === "string" && item.trim() !== ""
      )
    : [];
/** A prompt's yes buttons as the same set each time: normalized, unique, sorted. */
const promptLabels = (value: unknown): string[] =>
  [
    ...new Set(
      strings(value).map((label) =>
        label.replace(/\s+/g, " ").trim().toLowerCase()
      )
    ),
  ].sort();
const sha256 = (text: string) =>
  createHash("sha256").update(text).digest("hex");
/**
 * A prompt's words, all of them, as the same hash each time they read the
 * same: lowercased, spaces collapsed. Digits stay, so "chmod 644" and
 * "chmod 777" differ (and a ticking timer asks again).
 */
const promptText = (value: unknown): string =>
  sha256(str(value).replace(/\s+/g, " ").trim().toLowerCase());

/** JSON with sorted keys, so the same arguments always compare equal. */
export function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stableJson(item)}`).join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

const HELPER_CODES: Record<string, MacErrorCode> = {
  ACCESSIBILITY_DENIED: "NO_PERMISSION",
  SCREEN_RECORDING_DENIED: "NO_PERMISSION",
  APP_NOT_RUNNING: "APP_NOT_FOUND",
  NO_APP: "APP_NOT_FOUND",
  APP_NOT_FOUND: "APP_NOT_FOUND",
  UNKNOWN_REF: "ELEMENT_NOT_FOUND",
  NO_WINDOW: "ELEMENT_NOT_FOUND",
  WINDOW_NOT_FOUND: "ELEMENT_NOT_FOUND",
  ELEMENT_NOT_FOUND: "ELEMENT_NOT_FOUND",
  SECURE_FIELD: "SECURE_FIELD",
  SECURE_INPUT: "SECURE_INPUT",
  SCREEN_LOCKED: "SCREEN_LOCKED",
  NOT_EDITABLE: "FAILED",
  TIMEOUT: "TIMEOUT",
  CANCELLED: "TIMEOUT",
  BAD_URL: "INVALID_ARGS",
  INVALID_ARGS: "INVALID_ARGS",
};

/** The helper's own error, in the protocol's codes (FOCUS_CHANGED, CONCEALED: FAILED). */
export function helperFailure(
  body: Record<string, unknown>
): MacControlResponse {
  const code = HELPER_CODES[str(body.code)] ?? "FAILED";
  return failure(code, str(body.error) || "That didn't work.");
}

/** A call held for the user's yes. */
type Held = {
  tool: MacToolName;
  argsKey: string;
  session: string;
  /** Why it was held, as shown to the user (one key per reason). */
  reasons: string[];
  /** What each reason acts on: app, window, element (by role, labels, place). */
  targets: string[];
  expires: number;
};

/** One call as it runs. */
type Call = {
  tool: string;
  session: string;
  callId?: string;
  /** The held call this approved one matched, until its gate checks the target. */
  held: Held | null;
  /** Why this call needs the user's OK, gathered until it first acts: one ask covers them all. */
  holds: Array<{
    title: string;
    /**
     * A stable key for the reason. The rails' reasons follow from the
     * arguments and target alone, so they share one key ("rail"); reasons
     * that vary with timing (an AI app's prompt scan) have their own.
     */
    reason: string;
    target: unknown;
    preview?: string;
  }>;
  argsKey: string;
  /** Lets the helper stop typing when the call times out. */
  token: string;
  cancelled: boolean;
};

type Front = FrontWindow & { pid: number | null; collabuteInFront: boolean };
type Hit = {
  found: boolean;
  app: string;
  bundleId: string;
  role: string;
  labels: string[];
  /** A pressable element with no label of its own is under the point. */
  unlabelledPress: boolean;
  /** The file under the point, in Finder. */
  url: string;
  /** A menu item's path, from its menu bar title (or context menu) down. */
  menuPath: string[];
  /** The text selected in it (what a drag from it carries). */
  selectedText: string;
  /**
   * The words of what a click presses (the nearest pressable element at or
   * above it, and its static texts), never a text field's or document's
   * contents.
   */
  pressLabels: string[];
  /** The press walk reached a button-role element: its words are a button's. */
  pressButton: boolean;
  /** It's in a dialog or sheet. */
  pressInDialog: boolean;
  /** The app process the element belongs to. */
  pid: number | null;
};
type Focus = FocusedElement & {
  role: string;
  label: string;
  editable: boolean;
};

/** Where an approval was asked: the front app and window. */
const place = (front: FrontWindow) => ({
  app: front.bundleId || front.app,
  windowTitle: front.windowTitle ?? "",
});

/**
 * Runs Flow's Mac tools: checks arguments, applies the rails (approval,
 * password fields, Collabute's own windows, a locked screen), drives the
 * notch helper, and says what's in front afterwards. One call at a time.
 *
 * A call that needs the user's OK is held under its callId for five
 * minutes with what it acts on. The same call with `approved` runs once,
 * and only if that target is still the same.
 */
export class MacControl {
  private chain: Promise<unknown> = Promise.resolve();
  /** Each caller's last screenshot, to map its pixels to screen points. */
  private readonly shots = new Map<string, ScreenshotFrame>();
  private readonly held = new Map<string, Held>();
  private lastCapability: MacControlCapability | null = null;
  private appNames: { names: string[]; at: number } | null = null;
  private appNamesLoading: Promise<void> | null = null;

  constructor(private readonly deps: MacControlDeps) {}

  private sleep(ms: number): Promise<void> {
    return this.deps.sleep
      ? this.deps.sleep(ms)
      : new Promise((resolve) => setTimeout(resolve, ms));
  }

  private now(): number {
    return this.deps.now ? this.deps.now() : Date.now();
  }

  /**
   * What presence says about this Mac; null when the helper never answered.
   * A busy or slow helper gets the last answer, so presence doesn't drop it.
   */
  async capability(): Promise<MacControlCapability | null> {
    try {
      const body = await this.deps.helper("trusted", {}, 5_000);
      if (body.ok === true) {
        this.lastCapability = {
          version: 1,
          accessibility: body.trusted === true,
          screenRecording: body.screenRecording === true,
        };
      }
    } catch {
      // The last known state stands.
    }
    if (this.lastCapability) this.refreshAppNames();
    return this.lastCapability;
  }

  /**
   * Names of the apps open now, for reading spoken app names. Answers at
   * once from a list at most 10 s old (refreshed in the background), so it
   * never waits behind a call on the helper.
   */
  runningAppNames(): Promise<string[]> {
    this.refreshAppNames();
    return Promise.resolve(this.appNames?.names ?? []);
  }

  private refreshAppNames(): void {
    if (this.appNamesLoading) return;
    if (this.appNames && this.now() - this.appNames.at < APP_NAMES_MS) return;
    this.appNamesLoading = this.deps
      .helper("apps", { noWindows: true }, 1_500)
      .then((body) => {
        if (!Array.isArray(body.apps)) return;
        this.appNames = {
          names: body.apps
            .map((entry) => str((entry as Record<string, unknown>)?.name))
            .filter(Boolean),
          at: this.now(),
        };
      })
      .catch(() => undefined)
      .finally(() => {
        this.appNamesLoading = null;
      });
  }

  /** Runs one tool call after the ones before it. Never throws. */
  call(
    tool: string,
    args: unknown,
    options: MacCallOptions = {}
  ): Promise<MacControlResponse> {
    const run = () => this.timed(tool, args, options);
    const result = this.chain.then(run, run);
    this.chain = result.catch(() => undefined);
    return result;
  }

  private async timed(
    tool: string,
    args: unknown,
    options: MacCallOptions
  ): Promise<MacControlResponse> {
    const call: Call = {
      tool,
      session: options.session || "flow",
      callId: options.callId,
      held: null,
      holds: [],
      argsKey: "",
      token: randomUUID(),
      cancelled: false,
    };
    const timeouts = this.deps.timeouts ?? {
      call: CALL_TIMEOUT_MS,
      slow: SLOW_CALL_TIMEOUT_MS,
    };
    const limit =
      tool === "mac_applescript" || tool === "mac_shortcut"
        ? timeouts.slow
        : timeouts.call;
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<MacControlResponse>((resolve) => {
      timer = setTimeout(() => {
        // Whatever is still running stops: typing at its next chunk, the rest at its next step.
        call.cancelled = true;
        void this.deps
          .helper("cancel", { token: call.token }, 2_000)
          .catch(() => undefined);
        resolve(
          failure("TIMEOUT", `${tool} didn't finish in ${limit / 1000}s.`)
        );
      }, limit);
      timer.unref?.();
    });
    let response: MacControlResponse;
    try {
      response = await Promise.race([
        this.execute(call, args, options.approved === true).catch(
          (error: unknown) =>
            error instanceof Refusal
              ? error.response
              : failure("FAILED", `${tool} failed: ${(error as Error).message}`)
        ),
        timeout,
      ]);
    } finally {
      clearTimeout(timer);
    }
    const input = (args && typeof args === "object" ? args : {}) as Record<
      string,
      unknown
    >;
    const app = str(input.app) || (response.ok ? str(response.result.app) : "");
    this.deps.log(
      `${tool}${app ? ` app=${JSON.stringify(app.slice(0, 60))}` : ""} ${response.ok ? "ok" : response.error.code}`
    );
    return response;
  }

  /**
   * One helper op for this call's session, with its token so the helper
   * drops it once the call timed out. Nothing more once it has; and nothing
   * that acts for an approved call whose target check wasn't reached.
   */
  private async raw(
    call: Call,
    op: string,
    args: Record<string, unknown> = {},
    timeoutMs = HELPER_TIMEOUT_MS
  ): Promise<Record<string, unknown>> {
    if (call.cancelled)
      refuse("TIMEOUT", `${call.tool} ran out of time and stopped.`);
    const acts =
      ACTING_OPS.has(op) &&
      !(op === "menu" && args.dryRun === true) &&
      !(op === "clipboard" && args.action === "get");
    if (acts) this.settle(call);
    return this.deps.helper(
      op,
      { ...args, session: call.session, token: call.token },
      timeoutMs
    );
  }

  /**
   * Right before a call first acts: every reason it needs the user's OK,
   * asked as one. The first time it's held and asked; approved, it goes on
   * only if the same reasons hold for the same targets (else
   * TARGET_CHANGED), so one yes always runs it.
   */
  private settle(call: Call): void {
    const holds = call.holds;
    call.holds = [];
    const held = call.held;
    call.held = null;
    if (holds.length === 0) {
      if (held) {
        refuse(
          "TARGET_CHANGED",
          "What this acts on changed since the user said yes, so it wouldn't be held the same way now, and nothing was done. Look again, and ask again if it's still wanted."
        );
      }
      return;
    }
    const reasons = [...new Set(holds.map((hold) => hold.reason))];
    const targets = [
      ...new Set(
        holds.map((hold) =>
          stableJson({ reason: hold.reason, target: hold.target })
        )
      ),
    ];
    if (held) {
      // Bound to what it acts on: for a reason the user was shown, another
      // window, field or item never runs.
      const moved = holds.some(
        (hold) =>
          held.reasons.includes(hold.reason) &&
          !held.targets.includes(
            stableJson({ reason: hold.reason, target: hold.target })
          )
      );
      if (moved) {
        refuse(
          "TARGET_CHANGED",
          "What this acts on changed since the user said yes (another window, field or item), so nothing was done. Look again, and ask again if it's still wanted."
        );
      }
      // Every reason now was shown to the user: their yes covers it.
      if (reasons.every((reason) => held.reasons.includes(reason))) return;
      // A reason they weren't shown: ask again, below.
    }
    const preview = approvalPreview(holds);
    if (call.callId && isMacToolName(call.tool)) {
      const now = this.now();
      for (const [id, entry] of this.held) {
        if (entry.expires <= now) this.held.delete(id);
      }
      while (this.held.size >= MAX_HELD) {
        const oldest = this.held.keys().next().value;
        if (oldest === undefined) break;
        this.held.delete(oldest);
      }
      this.held.set(call.callId, {
        tool: call.tool,
        argsKey: call.argsKey,
        session: call.session,
        reasons,
        targets,
        expires: now + HOLD_MS,
      });
    }
    const titles = [...new Set(holds.map((hold) => hold.title))];
    throw new Refusal(needsApproval(clip(titles.join("; "), 300), preview));
  }

  /** One helper op; its error ends the call. */
  private async op(
    call: Call,
    op: string,
    args: Record<string, unknown> = {},
    timeoutMs = HELPER_TIMEOUT_MS
  ): Promise<Record<string, unknown>> {
    const body = await this.raw(call, op, args, timeoutMs);
    if (body.ok !== true) throw new Refusal(helperFailure(body));
    return body;
  }

  /**
   * The approval rail: notes why this call needs the user's OK, with what
   * it acts on. All of a call's reasons are asked as one, right before it
   * first acts (`settle`).
   */
  private gate(
    call: Call,
    title: string,
    target: unknown,
    preview?: string,
    reason = "rail"
  ): void {
    call.holds.push({
      title,
      reason,
      target,
      ...(preview ? { preview } : {}),
    });
  }

  /** The held call an approved one answers; used up either way. */
  private takeHeld(call: Call, tool: MacToolName): Held | null {
    if (!call.callId) return null;
    const held = this.held.get(call.callId);
    this.held.delete(call.callId);
    if (
      !held ||
      held.expires <= this.now() ||
      held.tool !== tool ||
      held.argsKey !== call.argsKey ||
      held.session !== call.session
    )
      return null;
    return held;
  }

  /** The Mac is unlocked and Collabute has the permission the tool needs. */
  private async checkReady(call: Call, tool: MacToolName): Promise<void> {
    const state = await this.raw(call, "trusted", {}, 5_000);
    if (state.ok !== true) {
      refuse(
        "FAILED",
        str(state.error) || "Mac control isn't available on this Mac."
      );
    }
    if (state.locked === true) {
      refuse(
        "SCREEN_LOCKED",
        "The Mac is locked, so Flow can't use it until the user unlocks it."
      );
    }
    if (tool === "mac_screenshot" && state.screenRecording !== true) {
      refuse(
        "NO_PERMISSION",
        "Screen Recording permission is off for Collabute (or macOS is older than 14), so Flow can't take screenshots. The user can turn it on in System Settings → Privacy & Security → Screen & System Audio Recording."
      );
    }
    if (!WITHOUT_ACCESSIBILITY.has(tool) && state.trusted !== true) {
      refuse(
        "NO_PERMISSION",
        "Accessibility permission is off for Collabute, so Flow can't read or use apps. The user can turn it on in System Settings → Privacy & Security → Accessibility."
      );
    }
  }

  private async front(call: Call): Promise<Front> {
    const body = await this.op(call, "frontmost", {}, 5_000);
    return {
      app: str(body.app),
      bundleId: str(body.bundleId),
      windowTitle: str(body.windowTitle),
      pid: num(body.pid),
      collabuteInFront: body.collabuteInFront === true,
    };
  }

  /** The result of an action, with the window in front after it. */
  private async done(
    call: Call,
    result: Record<string, unknown> = {}
  ): Promise<MacControlResponse> {
    await this.sleep(SETTLE_MS);
    const front = await this.raw(call, "frontmost", {}, 3_000);
    return {
      ok: true,
      result: {
        ...result,
        app: str(front.app),
        windowTitle: str(front.windowTitle),
      },
    };
  }

  /**
   * Where keys will go: `app` brought forward, else the app in front. Never
   * Collabute's own window: then the app the user was in comes back first.
   * Compared by process, so it's the app that was really activated.
   */
  private async keyboardTarget(call: Call, app?: string): Promise<Front> {
    let wantedPid: number | null = null;
    let wantedName = "";
    if (app) {
      const body = await this.op(call, "activate", { app });
      wantedPid = num(body.pid);
      wantedName = str(body.app) || app;
      await this.sleep(150);
    }
    let front = await this.front(call);
    if (front.collabuteInFront && front.app && wantedPid === null) {
      const body = await this.op(call, "activate", {
        app: front.bundleId || front.app,
      });
      wantedPid = num(body.pid) ?? front.pid;
      wantedName = front.app;
      await this.sleep(150);
      front = await this.front(call);
    }
    // Keys only go out once the app they're for really has the keyboard.
    const away = () =>
      front.collabuteInFront || (wantedPid !== null && front.pid !== wantedPid);
    for (let tries = 0; away() && tries < 3; tries += 1) {
      await this.sleep(200);
      front = await this.front(call);
    }
    if (front.collabuteInFront) {
      refuse(
        "FAILED",
        "Collabute's own window is in front, and Flow doesn't type into it. Say which app."
      );
    }
    if (wantedPid !== null && front.pid !== wantedPid) {
      refuse(
        "FAILED",
        `Couldn't bring ${wantedName} to the front (${front.app || "nothing"} is), so nothing was typed.`
      );
    }
    if (!front.app || front.pid === null)
      refuse("APP_NOT_FOUND", "No app is in front. Say which app.");
    return front;
  }

  /** The focused element, refusing password fields and secure keyboard entry. */
  private async focus(call: Call): Promise<Focus> {
    const focus = await this.op(call, "focus_info", {}, 5_000);
    if (focus.secureInput === true) {
      refuse(
        "SECURE_INPUT",
        "Secure keyboard entry is on (a password prompt or Secure Keyboard Entry), so Flow can't type right now."
      );
    }
    if (focus.focusedSecure === true) {
      refuse(
        "SECURE_FIELD",
        "The focused field is a password field. Ask the user to fill it."
      );
    }
    const element: FocusedElement = {
      role: str(focus.focusedRole),
      subrole: str(focus.focusedSubrole),
      label: str(focus.focusedLabel),
      description: str(focus.focusedDescription),
      editableAncestor: focus.focusedEditableAncestor === true,
    };
    return {
      ...element,
      role: element.role ?? "",
      label: element.label ?? "",
      editable: isEditable(element),
    };
  }

  /** A point in this caller's last screenshot's pixels, on the screen. */
  private toScreen(call: Call, x: number, y: number): { x: number; y: number } {
    const shot = this.shots.get(call.session);
    if (!shot) {
      return refuse(
        "INVALID_ARGS",
        "Take a mac_screenshot first: x and y are pixels in it."
      );
    }
    const point = screenPoint(shot, x, y);
    if (!point) {
      return refuse(
        "INVALID_ARGS",
        `${x},${y} is outside the last screenshot (${shot.width}×${shot.height}).`
      );
    }
    return point;
  }

  /** What's at a screen point; never one of Collabute's windows. */
  private async hit(call: Call, point: { x: number; y: number }): Promise<Hit> {
    const hit = await this.op(call, "hit", point, 5_000);
    if (hit.collabute === true) {
      refuse(
        "FAILED",
        "That's on Collabute's own window, and Flow doesn't act on it."
      );
    }
    return {
      found: hit.found === true,
      app: str(hit.app),
      bundleId: str(hit.bundleId),
      role: str(hit.role),
      labels: strings(hit.labels),
      unlabelledPress: hit.unlabelledPress === true,
      url: str(hit.url),
      menuPath: strings(hit.menuPath),
      selectedText: str(hit.selectedText),
      pressLabels: strings(hit.pressLabels),
      pressButton: hit.pressButton === true,
      pressInDialog: hit.pressInDialog === true,
      pid: num(hit.pid),
    };
  }

  /**
   * In an AI app only sending a prompt is free: typed or pasted text into
   * its composer. A short answer ("y", "2") or anything while its agent is
   * asking permission (a dialog or sheet, or a yes button in its window)
   * is the user's to give, so it's held.
   */
  private async aiAppAnswer(
    call: Call,
    front: Front,
    focus: Focus,
    text: string
  ): Promise<void> {
    if (!isAiApp(front)) return;
    const target = { place: place(front), target: { kind: "focus", ...focus } };
    const prompt = await this.op(call, "prompt_visible", { pid: front.pid });
    if (prompt.prompt === true) {
      // Bound to the prompt the user saw: its yes buttons and words, so a
      // yes to one prompt never answers another in the same window.
      const label = str(prompt.label);
      this.gate(
        call,
        `Type into ${front.app} while it asks permission${label ? ` ("${clip(label, 40)}")` : ""} ${textSize(text)}`,
        {
          ...target,
          prompt: {
            labels: promptLabels(prompt.labels),
            text: promptText(prompt.text),
          },
        },
        textPreview(text),
        "ai-app:permission-prompt"
      );
      return;
    }
    // A scan that ran out of time or elements may have missed a prompt. A
    // yes to that never covers a prompt found later: a reason of its own.
    if (prompt.complete === false) {
      this.gate(
        call,
        `Type into ${front.app}, which may be asking permission (its window is too large to check) ${textSize(text)}`,
        { ...target, prompt: { complete: false } },
        textPreview(text),
        "ai-app:maybe-prompt"
      );
      return;
    }
    if (!focus.editable) {
      this.gate(
        call,
        `Put text into ${front.app} outside its message box ${textSize(text)}`,
        target,
        textPreview(text),
        "ai-app:outside-composer"
      );
      return;
    }
    if (isShortAnswer(text)) {
      this.gate(
        call,
        `Answer "${clip(visibleText(text.trim()), 20)}" in ${front.app}`,
        target,
        textPreview(text)
      );
    }
  }

  /**
   * What goes into a terminal, or runs, is shown whole to the user, so it
   * can't be longer than that: at most SCRIPT_CAP characters, and at most
   * PREVIEW_MAX once escaped and marked (so no preview is ever cut).
   */
  private wholeOrRefuse(
    text: string,
    preview: string = textPreview(text, true)
  ): void {
    if (text.length > SCRIPT_CAP || preview.length > PREVIEW_MAX) {
      refuse(
        "INVALID_ARGS",
        `That's ${text.length} characters (${preview.length} as shown, with line breaks and hidden characters marked); what runs is shown whole to the user first, so at most ${SCRIPT_CAP} (${PREVIEW_MAX} shown). Split it.`
      );
    }
  }

  /** A preview that must show whole: refused if it couldn't. */
  private shownWhole(preview: string): string {
    if (preview.length > PREVIEW_MAX) {
      refuse(
        "INVALID_ARGS",
        `That's ${preview.length} characters as shown to the user, at most ${PREVIEW_MAX}. Shorten it.`
      );
    }
    return preview;
  }

  /** A password manager's browser extension: Flow doesn't click, press keys or choose menus in it. */
  private noPasswordExtension(
    owner: { app: string; bundleId?: string },
    labels: readonly unknown[]
  ): void {
    const name = passwordExtension(owner, labels);
    if (name) {
      refuse(
        "SECURE_FIELD",
        `That's ${name}'s extension, a password manager, and Flow doesn't use it. Ask the user to do it.`
      );
    }
  }

  /** Flow never reads, types into or clicks in a password manager. */
  private noPasswordManager(owner: { app: string; bundleId?: string }): void {
    if (isPasswordManager(owner)) {
      refuse(
        "SECURE_FIELD",
        `${owner.app || "That"} is a password manager, and Flow doesn't read, type or click in it. Ask the user to do it.`
      );
    }
  }

  private async execute(
    call: Call,
    raw: unknown,
    approved: boolean
  ): Promise<MacControlResponse> {
    const { tool } = call;
    if (!isMacToolName(tool))
      return failure("INVALID_ARGS", `Unknown tool ${tool.slice(0, 60)}.`);
    const parsed = parseMacArgs(tool, raw);
    if (!parsed.ok) return failure("INVALID_ARGS", parsed.message);
    call.argsKey = stableJson(parsed.args);
    if (approved) {
      call.held = this.takeHeld(call, tool);
      if (!call.held) {
        return failure(
          "NOT_HELD",
          "There's no held call with this callId and these arguments (it was never asked, already used, or older than 5 minutes). Send it again without approved."
        );
      }
    }
    await this.checkReady(call, tool);
    const args = parsed.args as never;
    switch (tool) {
      case "mac_apps":
        return this.apps(call);
      case "mac_read":
        return this.read(call, args);
      case "mac_screenshot":
        return this.screenshot(call, args);
      case "mac_open":
        return this.open(call, args);
      case "mac_focus":
        return this.focusApp(call, args);
      case "mac_click":
        return this.click(call, args);
      case "mac_fill":
        return this.fill(call, args);
      case "mac_type":
        return this.type(call, args);
      case "mac_paste":
        return this.paste(call, args);
      case "mac_key":
        return this.key(call, args);
      case "mac_scroll":
        return this.scroll(call, args);
      case "mac_drag":
        return this.drag(call, args);
      case "mac_menu":
        return this.menu(call, args);
      case "mac_clipboard":
        return this.clipboard(call, args);
      case "mac_applescript":
        return this.appleScript(call, args);
      case "mac_shortcut":
        return this.shortcut(call, args);
    }
  }

  private async apps(call: Call): Promise<MacControlResponse> {
    const body = await this.op(call, "apps");
    return {
      ok: true,
      result: { frontmost: str(body.frontmostApp), apps: body.apps ?? [] },
    };
  }

  private async read(
    call: Call,
    args: MacToolArgs<"mac_read">
  ): Promise<MacControlResponse> {
    this.noPasswordManager(
      args.app ? { app: args.app, bundleId: args.app } : await this.front(call)
    );
    const body = await this.op(
      call,
      "read",
      {
        ...(args.app ? { app: args.app } : {}),
        ...(args.query ? { query: args.query } : {}),
        ...(args.maxElements ? { maxNodes: args.maxElements } : {}),
      },
      22_000
    );
    return {
      ok: true,
      result: {
        app: str(body.app),
        windowTitle: str(body.windowTitle),
        elements: str(body.elements),
        truncated: body.truncated === true,
      },
    };
  }

  private async screenshot(
    call: Call,
    args: MacToolArgs<"mac_screenshot">
  ): Promise<MacControlResponse> {
    if (!args.display) {
      this.noPasswordManager(
        args.app
          ? { app: args.app, bundleId: args.app }
          : await this.front(call)
      );
    }
    const body = await this.op(
      call,
      "screenshot",
      {
        ...(args.app ? { app: args.app } : {}),
        ...(args.display ? { display: args.display } : {}),
      },
      HELPER_TIMEOUT_MS
    );
    const frame = {
      originX: num(body.originX),
      originY: num(body.originY),
      scale: num(body.scale),
      width: num(body.width),
      height: num(body.height),
    };
    const image = str(body.image);
    if (
      !image ||
      Object.values(frame).some((value) => value === null) ||
      (frame.scale ?? 0) <= 0
    ) {
      return failure("FAILED", "The screenshot came back incomplete.");
    }
    this.shots.delete(call.session);
    this.shots.set(call.session, frame as ScreenshotFrame);
    while (this.shots.size > MAX_SESSIONS) {
      const oldest = this.shots.keys().next().value;
      if (oldest === undefined) break;
      this.shots.delete(oldest);
    }
    return {
      ok: true,
      result: {
        image,
        mimeType: "image/jpeg",
        width: frame.width,
        height: frame.height,
        scale: frame.scale,
        ...(str(body.app) ? { app: str(body.app) } : {}),
        ...(str(body.windowTitle)
          ? { windowTitle: str(body.windowTitle) }
          : {}),
      },
    };
  }

  /** A link whose query and fragment are long could carry data out: it waits for the user's OK. */
  private async open(
    call: Call,
    args: MacToolArgs<"mac_open">
  ): Promise<MacControlResponse> {
    if (args.url && longUrlTail(args.url)) {
      this.gate(
        call,
        `Open a long link in ${args.app}`,
        { target: { kind: "open", app: args.app, url: args.url } },
        args.url
      );
    }
    await this.op(call, "open", {
      app: args.app,
      ...(args.url ? { url: args.url } : {}),
      activate: true,
    });
    return this.done(call, { opened: args.app });
  }

  private async focusApp(
    call: Call,
    args: MacToolArgs<"mac_focus">
  ): Promise<MacControlResponse> {
    const body = await this.raw(
      call,
      "activate",
      { app: args.app, ...(args.window ? { window: args.window } : {}) },
      HELPER_TIMEOUT_MS
    );
    if (body.ok !== true) {
      // Not open yet: open it, which brings it forward too.
      if (
        str(body.code) === "APP_NOT_FOUND" &&
        !args.window &&
        !/say which/i.test(str(body.error))
      ) {
        await this.op(call, "open", { app: args.app, activate: true });
      } else {
        return helperFailure(body);
      }
    }
    return this.done(call, { focused: args.app });
  }

  /**
   * Every click hit-tests the point it lands on first: never Collabute's
   * window; a label that sends, pays or deletes needs the user's OK; and so
   * does a spot with no label at all, unless it's in a free app.
   */
  private async click(
    call: Call,
    args: MacToolArgs<"mac_click">
  ): Promise<MacControlResponse> {
    const button = args.button ?? "left";
    const count = args.count ?? 1;
    let element: Record<string, unknown> | null = null;
    let point: { x: number; y: number } | null = null;
    if (args.ref) {
      element = await this.op(call, "describe", { ref: args.ref });
      if (element.collabute === true) {
        refuse(
          "FAILED",
          "That's on Collabute's own window, and Flow doesn't act on it."
        );
      }
      const frame = element.frame as Record<string, unknown> | undefined;
      const [x, y, width, height] = ["x", "y", "width", "height"].map((key) =>
        num(frame?.[key])
      );
      if (x !== null && y !== null && width && height) {
        point = {
          x: Math.round((x + width / 2) * 100) / 100,
          y: Math.round((y + height / 2) * 100) / 100,
        };
      }
    } else {
      point = this.toScreen(call, args.x ?? 0, args.y ?? 0);
    }
    const target: Hit = point
      ? await this.hit(call, point)
      : {
          found: false,
          app: "",
          bundleId: "",
          role: "",
          labels: [],
          unlabelledPress: false,
          url: "",
          menuPath: [],
          selectedText: "",
          pressLabels: [],
          pressButton: false,
          pressInDialog: false,
          pid: null,
        };
    const labels = [
      ...strings(element ? [element.label, element.value] : []),
      ...target.labels,
    ];
    const front = await this.front(call);
    const owner = target.app
      ? { app: target.app, bundleId: target.bundleId }
      : element && str(element.app)
        ? { app: str(element.app), bundleId: str(element.bundleId) }
        : front;
    this.noPasswordManager(owner);
    this.noPasswordExtension(owner, labels);
    const context = keyContext(owner);
    const runs =
      context === "runsCode" || context === "codeEditor"
        ? runLabel(labels)
        : null;
    // A menu item (by click, press or right-click menu) is held as mac_menu
    // would hold it.
    const role = str(element?.role) || target.role;
    const path = element ? strings(element.menuPath) : target.menuPath;
    const menuItem =
      path.length > 0 || role === "AXMenuItem" || role === "AXMenuBarItem"
        ? menuHold(owner, path.length > 0 ? path : labels.slice(0, 1))
        : null;
    // A yes to an agent's permission prompt is the user's: in AI apps,
    // editors (the Claude Code panel in VS Code) and terminals.
    const pressLabels = [
      ...(element && BUTTON_ROLES.has(str(element.role))
        ? strings([element.label])
        : []),
      ...strings(element?.pressLabels),
      ...target.pressLabels,
    ];
    // A button's words (its label, or a click that reached one) are read
    // under the button rule; a clickable group's or link's under the strict one.
    const dialog = element?.pressInDialog === true || target.pressInDialog;
    const buttonWords = [
      ...(element && YES_BUTTON_ROLES.has(str(element.role))
        ? strings([element.label])
        : []),
      ...(element?.pressButton === true ? strings(element.pressLabels) : []),
      ...(target.pressButton || YES_BUTTON_ROLES.has(target.role)
        ? target.pressLabels
        : []),
    ];
    const permission =
      isAiApp(owner) || context === "runsCode" || context === "codeEditor"
        ? (permissionLabel(buttonWords, { button: true, dialog }) ??
          permissionLabel(pressLabels, { dialog }))
        : null;
    // A yes is bound to the prompt it answers: a replacement prompt under
    // the same button is another click.
    let prompt: { labels: string[]; text: string } | null = null;
    const pid =
      num(element?.pid) ?? target.pid ?? (owner === front ? front.pid : null);
    if (permission && pid !== null) {
      const scan = await this.op(call, "prompt_visible", { pid });
      if (scan.prompt === true) {
        prompt = {
          labels: promptLabels(scan.labels),
          text: promptText(scan.text),
        };
      }
    }
    const commit =
      commitLabel(labels) ??
      runs ??
      menuItem ??
      permission ??
      opensExternalApp(owner, labels);
    const unlabelled =
      !target.found || labels.length === 0 || target.unlabelledPress;
    // Gatekeeper's "Open" and password prompts let something run; so does
    // opening an app, script or installer: a click on one by name anywhere,
    // a double-click on one (or on what can't be told) in Finder, and a
    // click in the Dock or Spotlight, which opens what it lands on.
    const guarded = isGuardedDialog(owner);
    const runnable = runnableName(target.url, labels);
    const opensFile =
      runnable !== null ||
      (button === "left" &&
        ((count === 2 &&
          (owner.bundleId ?? "").toLowerCase() === FINDER_BUNDLE) ||
          isLauncher(owner)) &&
        opensRunnable(target.url, labels));
    if (commit || guarded || opensFile || (unlabelled && !isFreeApp(owner))) {
      const verb =
        button === "right"
          ? "Right-click"
          : count === 2
            ? "Double-click"
            : args.ref
              ? "Press"
              : "Click";
      const what = commit
        ? `"${commit}"`
        : runnable
          ? `"${runnable}"`
          : labels[0] && !target.unlabelledPress
            ? `"${clip(labels[0], 60)}"`
            : "a spot with no label";
      this.gate(call, `${verb} ${what}${owner.app ? ` in ${owner.app}` : ""}`, {
        place: place(front),
        target: {
          kind: "click",
          app: owner.bundleId || owner.app,
          role: str(element?.role) || target.role,
          labels,
          pressLabels: promptLabels(pressLabels),
          menuPath: path,
          url: target.url,
          at: args.ref ? null : point,
          prompt: prompt ?? undefined,
        },
      });
    }
    if (args.ref && button === "left" && count === 1) {
      await this.op(call, "press", { ref: args.ref, fallbackClick: true });
    } else {
      if (!point)
        refuse("FAILED", "Couldn't tell where that element is on screen.");
      await this.op(call, "click", { ...point, button, count });
    }
    return this.done(call, { clicked: labels[0] ?? "" });
  }

  private async fill(
    call: Call,
    args: MacToolArgs<"mac_fill">
  ): Promise<MacControlResponse> {
    const element = await this.op(call, "describe", { ref: args.ref });
    if (element.secure === true || str(element.role) === "AXSecureTextField") {
      refuse(
        "SECURE_FIELD",
        "That's a password field. Ask the user to fill it."
      );
    }
    const owner = { app: str(element.app), bundleId: str(element.bundleId) };
    if (keyContext(owner) === "runsCode") {
      this.gate(
        call,
        `Fill a field in ${owner.app} ${textSize(args.value)}`,
        { target: { kind: "fill", ref: args.ref, owner: owner.bundleId } },
        textPreview(args.value, true)
      );
    }
    await this.op(call, "set_value", { ref: args.ref, value: args.value });
    return this.done(call, { filled: str(element.label) || args.ref });
  }

  private async type(
    call: Call,
    args: MacToolArgs<"mac_type">
  ): Promise<MacControlResponse> {
    if (CONTROL_CHARACTERS.test(args.text)) {
      return failure(
        "INVALID_ARGS",
        "mac_type types text only: line breaks (\\n) and tabs (\\t) are the only control characters it takes. Use mac_key for keys like Return, Escape or ⌃C."
      );
    }
    const front = await this.keyboardTarget(call, args.app);
    this.noPasswordManager(front);
    const focus = await this.focus(call);
    // Typing at a button or a list presses it or fires its shortcuts.
    if (!focus.editable) {
      refuse(
        "ELEMENT_NOT_FOUND",
        `Nothing that takes text has focus in ${front.app} (${focus.role || "nothing"} has). Focus a text field first, e.g. click it.`
      );
    }
    // In a terminal anything typed can run, so it all waits for the user's
    // OK, shown exactly. Elsewhere outside free apps a line break is Return
    // (it can send or run) and a tab can accept or move focus.
    const context = keyContext(front, focus);
    await this.aiAppAnswer(call, front, focus, args.text);
    if (context === "runsCode") {
      this.wholeOrRefuse(args.text);
      this.gate(
        call,
        `Type into ${front.app}, where it can run ${textSize(args.text)}`,
        { place: place(front), target: { kind: "focus", ...focus } },
        textPreview(args.text, true)
      );
    } else if (LINE_BREAK_OR_TAB.test(args.text) && context !== "free") {
      this.gate(
        call,
        `Type text with ${args.text.includes("\n") ? "a line break (Return)" : "a tab"} in ${front.app} ${textSize(args.text)}`,
        { place: place(front), target: { kind: "focus", ...focus } },
        textPreview(args.text)
      );
    }
    await this.op(
      call,
      "type",
      { text: args.text, pid: front.pid, token: call.token },
      CALL_TIMEOUT_MS
    );
    return this.done(call, { typed: args.text.length });
  }

  private async paste(
    call: Call,
    args: MacToolArgs<"mac_paste">
  ): Promise<MacControlResponse> {
    if (CONTROL_CHARACTERS.test(args.text)) {
      return failure(
        "INVALID_ARGS",
        "mac_paste pastes text only: line breaks (\\n) and tabs (\\t) are the only control characters it takes."
      );
    }
    const front = await this.keyboardTarget(call, args.app);
    this.noPasswordManager(front);
    const focus = await this.focus(call);
    const context = keyContext(front, focus);
    await this.aiAppAnswer(call, front, focus, args.text);
    // A terminal runs what's pasted: always held, shown whole. Submit
    // sends outside free apps. A pasted line break doesn't send in a normal
    // app, but in an editor it can land in a terminal or prompt.
    const lines = args.text.includes("\n");
    const held =
      context === "runsCode" ||
      (context !== "free" && args.submit === true) ||
      (context === "codeEditor" && lines);
    if (held) {
      const whole = context === "runsCode";
      if (whole) this.wholeOrRefuse(args.text);
      const verb = whole ? "run" : "send";
      this.gate(
        call,
        args.submit
          ? `Paste and ${verb} "${clip(args.text.replace(/\s+/g, " ").trim(), 60)}" in ${front.app} ${textSize(args.text)}`
          : `Paste into ${front.app}${whole ? ", where it can run" : ""} ${textSize(args.text)}`,
        {
          place: place(front),
          target: { kind: "focus", ...focus, submit: args.submit === true },
        },
        textPreview(args.text, whole)
      );
    }
    await this.op(
      call,
      "paste",
      {
        text: args.text,
        pid: front.pid,
        submit: args.submit === true,
        token: call.token,
      },
      CALL_TIMEOUT_MS
    );
    return this.done(call, {
      pasted: args.text.length,
      submitted: args.submit === true,
    });
  }

  private async key(
    call: Call,
    args: MacToolArgs<"mac_key">
  ): Promise<MacControlResponse> {
    const strokes = parseKeySequence(args.keys);
    if (!strokes) {
      return failure(
        "INVALID_ARGS",
        `Can't read the keys "${args.keys}". Use names like return, escape, tab, down, cmd+shift+t, or "tab space" for two in a row.`
      );
    }
    const front = await this.keyboardTarget(call, args.app);
    this.noPasswordManager(front);
    const focus = await this.focus(call);
    this.noPasswordExtension(front, [focus.label, focus.description]);
    const context = keyContext(front, focus);
    // In an AI app a key alone can answer its agent's permission prompt
    // (Return, "y", "2", Shift+Tab): only Escape is free there.
    if (
      isAiApp(front) &&
      strokes.some((stroke) => stroke.keyCode !== ESCAPE_KEY)
    ) {
      this.gate(
        call,
        `Press ${args.keys} in ${front.app} (a key there can answer its agent's prompt)`,
        { place: place(front), target: { kind: "focus", ...focus } },
        args.keys
      );
    }
    // Decided stroke by stroke, over every repeat ("tab delete" twice puts
    // the second Delete after a Tab); the helper checks focus again before
    // each stroke that's only harmless in a text field.
    const repeat = args.repeat ?? 1;
    const plan = planStrokes(
      Array.from({ length: repeat }, () => strokes).flat(),
      {
        context,
        editable: focus.editable,
        finder: (front.bundleId ?? "").toLowerCase() === FINDER_BUNDLE,
      }
    );
    const guarded = strokes.map((_, index) =>
      plan.editable.some((flag, at) => flag && at % strokes.length === index)
    );
    if (plan.risky) {
      this.gate(
        call,
        `Press ${args.keys} in ${front.app} (${plan.risky})`,
        { place: place(front), target: { kind: "focus", ...focus } },
        args.keys
      );
    }
    await this.op(
      call,
      "key",
      {
        strokes: strokes.map(({ keyCode, flags }, index) => ({
          keyCode,
          flags,
          ...(guarded[index] ? { editable: true } : {}),
        })),
        repeat,
        pid: front.pid,
        token: call.token,
      },
      CALL_TIMEOUT_MS
    );
    return this.done(call, { pressed: args.keys });
  }

  private async scroll(
    call: Call,
    args: MacToolArgs<"mac_scroll">
  ): Promise<MacControlResponse> {
    const amount = args.amount ?? 5;
    const dy =
      args.direction === "up"
        ? amount
        : args.direction === "down"
          ? -amount
          : 0;
    const dx =
      args.direction === "left"
        ? amount
        : args.direction === "right"
          ? -amount
          : 0;
    let point: { x: number; y: number } | null = null;
    if (args.x !== undefined && args.y !== undefined) {
      point = this.toScreen(call, args.x, args.y);
      await this.hit(call, point);
    }
    await this.op(call, "scroll", {
      dx,
      dy,
      ...(point ?? {}),
      ...(args.app ? { app: args.app } : {}),
    });
    return this.done(call, { scrolled: args.direction });
  }

  /** A drop on the Trash or Bin deletes, so it needs the user's OK. */
  private async drag(
    call: Call,
    args: MacToolArgs<"mac_drag">
  ): Promise<MacControlResponse> {
    const from = this.toScreen(call, args.from.x, args.from.y);
    const to = this.toScreen(call, args.to.x, args.to.y);
    const source = await this.hit(call, from);
    const drop = await this.hit(call, to);
    this.noPasswordManager(source);
    this.noPasswordManager(drop);
    if (
      drop.role === "AXSecureTextField" ||
      source.role === "AXSecureTextField"
    ) {
      refuse(
        "SECURE_FIELD",
        "That's a password field. Ask the user to fill it."
      );
    }
    const trash = trashLabel(drop.labels);
    const why = trash ? null : dragHold(source, drop);
    if (trash || why) {
      const front = await this.front(call);
      const what = source.labels[0] ? `"${clip(source.labels[0], 60)}"` : "it";
      this.gate(
        call,
        trash
          ? `Drag ${what} to the ${trash}`
          : `Drag ${what} to ${drop.labels[0] ? `"${clip(drop.labels[0], 60)}"` : "a spot"}${drop.app ? ` in ${drop.app}` : ""} (${why})`,
        {
          place: place(front),
          target: {
            kind: "drag",
            from: source.labels,
            to: drop.labels,
            toApp: drop.bundleId || drop.app,
          },
        },
        source.selectedText ? textPreview(source.selectedText) : undefined
      );
    }
    await this.op(call, "drag", {
      fromX: from.x,
      fromY: from.y,
      toX: to.x,
      toY: to.y,
    });
    return this.done(call, { dragged: true });
  }

  /** Menus match titles exactly; the item that resolved is what's checked. */
  private async menu(
    call: Call,
    args: MacToolArgs<"mac_menu">
  ): Promise<MacControlResponse> {
    this.noPasswordManager({ app: args.app, bundleId: args.app });
    const found = await this.op(call, "menu", {
      app: args.app,
      path: args.path,
      dryRun: true,
    });
    const resolved = strings(found.resolved);
    const owner = {
      app: str(found.app) || args.app,
      bundleId: str(found.bundleId),
    };
    this.noPasswordManager(owner);
    this.noPasswordExtension(owner, resolved);
    // Sends or deletes; runs, builds or pastes where code runs; opens an
    // app or script (Finder's Open, Open With…, or one by name).
    const label = menuHold(owner, resolved);
    if (label) {
      const front = await this.front(call);
      this.gate(
        call,
        `Choose ${resolved.join(" > ")} in ${str(found.app) || args.app}`,
        {
          place: place(front),
          target: {
            kind: "menu",
            app: str(found.bundleId) || str(found.app),
            resolved,
          },
        },
        resolved.join(" > ")
      );
    }
    const body = await this.op(call, "menu", {
      app: args.app,
      path: args.path,
    });
    return this.done(call, { pressed: body.pressed ?? resolved });
  }

  private async clipboard(
    call: Call,
    args: MacToolArgs<"mac_clipboard">
  ): Promise<MacControlResponse> {
    if (args.action === "set") {
      // With a terminal in front, the next ⌘V runs it.
      const front = await this.front(call);
      const text = args.text ?? "";
      if (keyContext(front) === "runsCode") {
        this.wholeOrRefuse(text);
        this.gate(
          call,
          `Put text on the clipboard with ${front.app} in front, where pasting runs it ${textSize(text)}`,
          { place: place(front), target: { kind: "clipboard" } },
          textPreview(text, true)
        );
      }
      await this.op(call, "clipboard", {
        action: "set",
        text: args.text ?? "",
      });
      return { ok: true, result: { set: true } };
    }
    const body = await this.op(call, "clipboard", { action: "get" });
    const text = str(body.text);
    return {
      ok: true,
      result: {
        text: clip(text, OUTPUT_CAP),
        truncated: text.length > OUTPUT_CAP,
      },
    };
  }

  /** Every script waits for the user's OK, with the whole script shown (at most 4000 characters). */
  private async appleScript(
    call: Call,
    args: MacToolArgs<"mac_applescript">
  ): Promise<MacControlResponse> {
    const preview = visibleText(args.script);
    this.wholeOrRefuse(args.script, preview);
    this.gate(
      call,
      `Run an AppleScript ${textSize(args.script)}`,
      { target: { kind: "script", hash: sha256(args.script) } },
      preview
    );
    if (call.cancelled) refuse("TIMEOUT", "mac_applescript ran out of time.");
    this.settle(call);
    const run = await this.deps.appleScript(
      args.script,
      SLOW_CALL_TIMEOUT_MS - 5_000
    );
    if (run.timedOut)
      return failure("TIMEOUT", "The AppleScript didn't finish in time.");
    if (run.code !== 0) {
      // -1743: the user hasn't allowed Collabute to control that app.
      if (/-1743\b|not authori[sz]ed to send apple events/i.test(run.stderr)) {
        return failure(
          "NO_PERMISSION",
          "Collabute isn't allowed to control that app. The user can allow it in System Settings → Privacy & Security → Automation."
        );
      }
      return failure(
        "FAILED",
        `The AppleScript failed: ${clip(run.stderr.trim(), 2_000)}`
      );
    }
    return this.done(call, {
      output: clip(run.stdout.replace(/\n$/, ""), OUTPUT_CAP),
    });
  }

  /** Listing is free; running one waits for the user's OK, with its name and input shown. */
  private async shortcut(
    call: Call,
    args: MacToolArgs<"mac_shortcut">
  ): Promise<MacControlResponse> {
    if (!args.name) {
      if (args.input !== undefined) {
        return failure(
          "INVALID_ARGS",
          "Say which shortcut to run with that input."
        );
      }
      const list = await this.deps.shortcut("", undefined, 30_000);
      if (list.timedOut || list.code !== 0) {
        return failure(
          "FAILED",
          `Couldn't list shortcuts: ${clip(list.stderr.trim(), 500)}`
        );
      }
      const names = list.stdout
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
      return { ok: true, result: { shortcuts: names.slice(0, 500) } };
    }
    this.gate(
      call,
      `Run the shortcut "${clip(args.name, 80)}"${args.input === undefined ? "" : ` with input ${textSize(args.input)}`}`,
      {
        target: {
          kind: "shortcut",
          name: args.name,
          input: sha256(args.input ?? ""),
        },
      },
      this.shownWhole(
        visibleText(
          args.input === undefined
            ? args.name
            : `${args.name}\nInput: ${args.input}`
        )
      )
    );
    if (call.cancelled) refuse("TIMEOUT", "mac_shortcut ran out of time.");
    this.settle(call);
    const run = await this.deps.shortcut(
      args.name,
      args.input,
      SLOW_CALL_TIMEOUT_MS - 5_000
    );
    if (run.timedOut)
      return failure(
        "TIMEOUT",
        `The shortcut "${args.name}" didn't finish in time.`
      );
    if (run.code !== 0) {
      const message = run.stderr.trim();
      return failure(
        /couldn.t find|not found|no shortcut/i.test(message)
          ? "ELEMENT_NOT_FOUND"
          : "FAILED",
        `The shortcut "${args.name}" failed: ${clip(message, 2_000)}`
      );
    }
    return this.done(call, {
      output: clip(run.stdout.replace(/\n$/, ""), OUTPUT_CAP),
    });
  }
}

/**
 * The acknowledgement for one `mac-control:call` from the server: a
 * malformed call, or a Mac that can't be controlled (Windows), answers with
 * an error instead of running anything.
 */
export async function answerMacControlCall(
  control: Pick<MacControl, "call">,
  payload: unknown,
  platform: NodeJS.Platform = process.platform
): Promise<MacControlResponse> {
  const parsed = parseMacControlCall(payload);
  if (!parsed.ok) return failure("INVALID_ARGS", parsed.message);
  if (platform !== "darwin") {
    return failure(
      "FAILED",
      "Flow can only control a Mac, and this computer isn't one."
    );
  }
  const { call } = parsed;
  return control.call(call.tool, call.args, {
    approved: call.approved,
    callId: call.callId,
    session: "flow",
  });
}
