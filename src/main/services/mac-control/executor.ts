import {
  isMacToolName,
  parseMacArgs,
  parseMacControlCall,
  type MacControlCapability,
  type MacToolArgs,
  type MacToolName,
} from "./catalogue";
import { isSubmitStroke, KEY_FLAGS, parseKeys } from "./keys";
import {
  commitLabel,
  isPeopleMessaging,
  riskyAppleScript,
  screenPoint,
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
  | "NEEDS_APPROVAL";

/** The acknowledgement for one `mac-control:call`, and what agents' mac tools get. */
export type MacControlResponse =
  | { ok: true; result: Record<string, unknown> }
  | {
      ok: false;
      error: { code: MacErrorCode; message: string };
      /** Only with NEEDS_APPROVAL: what to ask the user. */
      approval?: { title: string };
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
  clipboard: {
    readText(): string;
    writeText(text: string): void;
    /** Everything on the clipboard that can be put back. */
    save(): unknown;
    restore(saved: unknown): void;
  };
  /** ⌘V into the focused app; false when it couldn't be sent. */
  pasteKeystroke(): boolean | Promise<boolean>;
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
};

/** Each call gets this long; AppleScript and Shortcuts get longer. */
export const CALL_TIMEOUT_MS = 25_000;
export const SLOW_CALL_TIMEOUT_MS = 60_000;
const HELPER_TIMEOUT_MS = 20_000;
const OUTPUT_CAP = 20_000;
/** After an action, a moment for the app to react before reading what's in front. */
const SETTLE_MS = 250;
/** The pasted text stays on the clipboard this long before the user's comes back. */
const CLIPBOARD_RESTORE_MS = 400;
const KEY_V = 9;
const KEY_RETURN = 36;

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

const needsApproval = (title: string): MacControlResponse => ({
  ok: false,
  error: {
    code: "NEEDS_APPROVAL",
    message: `This needs the user's OK first: ${title}. Ask them, and only if they say yes send the same call again with approved: true.`,
  },
  approval: { title },
});

/** An early end to a call, carried up to the queue. */
class Refusal extends Error {
  constructor(readonly response: MacControlResponse) {
    super("refused");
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
  TIMEOUT: "TIMEOUT",
  BAD_URL: "INVALID_ARGS",
  INVALID_ARGS: "INVALID_ARGS",
};

/** The helper's own error, in the protocol's codes. */
export function helperFailure(
  body: Record<string, unknown>
): MacControlResponse {
  const code = HELPER_CODES[str(body.code)] ?? "FAILED";
  return failure(code, str(body.error) || "That didn't work.");
}

/**
 * Runs Flow's Mac tools: checks arguments, applies the rails (approval,
 * password fields, Collabute's own windows, a locked screen), drives the
 * notch helper, and says what's in front afterwards. One call at a time.
 */
export class MacControl {
  private chain: Promise<unknown> = Promise.resolve();
  /** The last screenshot, to map its pixels to screen points. */
  private shot: ScreenshotFrame | null = null;

  constructor(private readonly deps: MacControlDeps) {}

  private sleep(ms: number): Promise<void> {
    return this.deps.sleep
      ? this.deps.sleep(ms)
      : new Promise((resolve) => setTimeout(resolve, ms));
  }

  /** What presence says about this Mac; null when the helper can't run. */
  async capability(): Promise<MacControlCapability | null> {
    const body = await this.deps.helper("trusted", {}, 5_000);
    if (body.ok !== true) return null;
    return {
      version: 1,
      accessibility: body.trusted === true,
      screenRecording: body.screenRecording === true,
    };
  }

  /** Names of the apps open now, for reading spoken app names. */
  async runningAppNames(): Promise<string[]> {
    const body = await this.deps.helper("apps", { noWindows: true }, 1_500);
    if (!Array.isArray(body.apps)) return [];
    return body.apps
      .map((entry) => str((entry as Record<string, unknown>)?.name))
      .filter(Boolean);
  }

  /** Runs one tool call after the ones before it. Never throws. */
  call(
    tool: string,
    args: unknown,
    options: { approved?: boolean } = {}
  ): Promise<MacControlResponse> {
    const run = () => this.timed(tool, args, options.approved === true);
    const result = this.chain.then(run, run);
    this.chain = result.catch(() => undefined);
    return result;
  }

  private async timed(
    tool: string,
    args: unknown,
    approved: boolean
  ): Promise<MacControlResponse> {
    const limit =
      tool === "mac_applescript" || tool === "mac_shortcut"
        ? SLOW_CALL_TIMEOUT_MS
        : CALL_TIMEOUT_MS;
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<MacControlResponse>((resolve) => {
      timer = setTimeout(
        () =>
          resolve(
            failure("TIMEOUT", `${tool} didn't finish in ${limit / 1000}s.`)
          ),
        limit
      );
      timer.unref?.();
    });
    let response: MacControlResponse;
    try {
      response = await Promise.race([
        this.execute(tool, args, approved).catch((error: unknown) =>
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

  /** One helper op; its error ends the call. */
  private async op(
    op: string,
    args: Record<string, unknown> = {},
    timeoutMs = HELPER_TIMEOUT_MS
  ): Promise<Record<string, unknown>> {
    const body = await this.deps.helper(op, args, timeoutMs);
    if (body.ok !== true) throw new Refusal(helperFailure(body));
    return body;
  }

  /** The Mac is unlocked and Collabute has the permission the tool needs. */
  private async checkReady(tool: MacToolName): Promise<void> {
    const state = await this.deps.helper("trusted", {}, 5_000);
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
        "Screen Recording permission is off for Collabute, so Flow can't take screenshots. The user can turn it on in System Settings → Privacy & Security → Screen & System Audio Recording."
      );
    }
    if (!WITHOUT_ACCESSIBILITY.has(tool) && state.trusted !== true) {
      refuse(
        "NO_PERMISSION",
        "Accessibility permission is off for Collabute, so Flow can't read or use apps. The user can turn it on in System Settings → Privacy & Security → Accessibility."
      );
    }
  }

  private async front(): Promise<FrontWindow & { collabuteInFront: boolean }> {
    const body = await this.op("frontmost", {}, 5_000);
    return {
      app: str(body.app),
      bundleId: str(body.bundleId),
      windowTitle: str(body.windowTitle),
      collabuteInFront: body.collabuteInFront === true,
    };
  }

  /** The result of an action, with the window in front after it. */
  private async done(
    result: Record<string, unknown> = {}
  ): Promise<MacControlResponse> {
    await this.sleep(SETTLE_MS);
    const front = await this.deps.helper("frontmost", {}, 3_000);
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
   */
  private async keyboardTarget(app?: string): Promise<FrontWindow> {
    let wanted = "";
    if (app) {
      wanted = str((await this.op("activate", { app })).app);
      await this.sleep(150);
    }
    let front = await this.front();
    if (front.collabuteInFront && front.app && !wanted) {
      wanted = front.app;
      await this.op("activate", { app: front.bundleId || front.app });
      await this.sleep(150);
      front = await this.front();
    }
    // Keys only go out once the app they're for really has the keyboard.
    const away = () =>
      front.collabuteInFront || (wanted !== "" && front.app !== wanted);
    for (let tries = 0; away() && tries < 3; tries += 1) {
      await this.sleep(200);
      front = await this.front();
    }
    if (front.collabuteInFront) {
      refuse(
        "FAILED",
        "Collabute's own window is in front, and Flow doesn't type into it. Say which app."
      );
    }
    if (wanted && front.app !== wanted) {
      refuse(
        "FAILED",
        `Couldn't bring ${wanted} to the front (${front.app || "nothing"} is), so nothing was typed.`
      );
    }
    if (!front.app)
      refuse("APP_NOT_FOUND", "No app is in front. Say which app.");
    return front;
  }

  /** A point in the last screenshot's pixels, on the screen. */
  private toScreen(x: number, y: number): { x: number; y: number } {
    if (!this.shot) {
      return refuse(
        "INVALID_ARGS",
        "Take a mac_screenshot first: x and y are pixels in it."
      );
    }
    const point = screenPoint(this.shot, x, y);
    if (!point) {
      return refuse(
        "INVALID_ARGS",
        `${x},${y} is outside the last screenshot (${this.shot.width}×${this.shot.height}).`
      );
    }
    return point;
  }

  /** What's at a screen point; never one of Collabute's windows. */
  private async hit(point: { x: number; y: number }) {
    const hit = await this.op("hit", point, 5_000);
    if (hit.collabute === true) {
      refuse(
        "FAILED",
        "That's on Collabute's own window, and Flow doesn't act on it."
      );
    }
    return {
      app: str(hit.app),
      labels: Array.isArray(hit.labels) ? (hit.labels as unknown[]) : [],
    };
  }

  private async execute(
    tool: string,
    raw: unknown,
    approved: boolean
  ): Promise<MacControlResponse> {
    if (!isMacToolName(tool))
      return failure("INVALID_ARGS", `Unknown tool ${tool.slice(0, 60)}.`);
    const parsed = parseMacArgs(tool, raw);
    if (!parsed.ok) return failure("INVALID_ARGS", parsed.message);
    if (tool !== "mac_clipboard") await this.checkReady(tool);
    const args = parsed.args as never;
    switch (tool) {
      case "mac_apps":
        return this.apps();
      case "mac_read":
        return this.read(args);
      case "mac_screenshot":
        return this.screenshot(args);
      case "mac_open":
        return this.open(args);
      case "mac_focus":
        return this.focus(args);
      case "mac_click":
        return this.click(args, approved);
      case "mac_fill":
        return this.fill(args);
      case "mac_type":
        return this.type(args, approved);
      case "mac_paste":
        return this.paste(args, approved);
      case "mac_key":
        return this.key(args, approved);
      case "mac_scroll":
        return this.scroll(args);
      case "mac_drag":
        return this.drag(args);
      case "mac_menu":
        return this.menu(args, approved);
      case "mac_clipboard":
        return this.clipboard(args);
      case "mac_applescript":
        return this.appleScript(args, approved);
      case "mac_shortcut":
        return this.shortcut(args);
    }
  }

  private async apps(): Promise<MacControlResponse> {
    const body = await this.op("apps");
    return {
      ok: true,
      result: { frontmost: str(body.frontmostApp), apps: body.apps ?? [] },
    };
  }

  private async read(
    args: MacToolArgs<"mac_read">
  ): Promise<MacControlResponse> {
    const body = await this.op(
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
    args: MacToolArgs<"mac_screenshot">
  ): Promise<MacControlResponse> {
    const body = await this.op(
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
    this.shot = frame as ScreenshotFrame;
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

  private async open(
    args: MacToolArgs<"mac_open">
  ): Promise<MacControlResponse> {
    await this.op("open", {
      app: args.app,
      ...(args.url ? { url: args.url } : {}),
      activate: true,
    });
    return this.done({ opened: args.app });
  }

  private async focus(
    args: MacToolArgs<"mac_focus">
  ): Promise<MacControlResponse> {
    const body = await this.deps.helper(
      "activate",
      { app: args.app, ...(args.window ? { window: args.window } : {}) },
      HELPER_TIMEOUT_MS
    );
    if (body.ok !== true) {
      // Not open yet: open it, which brings it forward too.
      if (str(body.code) === "APP_NOT_FOUND" && !args.window) {
        await this.op("open", { app: args.app, activate: true });
      } else {
        return helperFailure(body);
      }
    }
    return this.done({ focused: args.app });
  }

  private async click(
    args: MacToolArgs<"mac_click">,
    approved: boolean
  ): Promise<MacControlResponse> {
    const button = args.button ?? "left";
    const count = args.count ?? 1;
    // A right click opens a menu; it never commits anything by itself.
    const commits = button === "left";
    if (args.ref) {
      const element = await this.op("describe", { ref: args.ref });
      if (element.collabute === true) {
        refuse(
          "FAILED",
          "That's on Collabute's own window, and Flow doesn't act on it."
        );
      }
      const label = commits
        ? commitLabel([element.label, element.value])
        : null;
      if (label && !approved) {
        return needsApproval(
          `Press "${label}"${str(element.app) ? ` in ${str(element.app)}` : ""}`
        );
      }
      if (button === "left" && count === 1) {
        await this.op("press", { ref: args.ref, fallbackClick: true });
      } else {
        const frame = element.frame as Record<string, unknown> | undefined;
        const [x, y, width, height] = ["x", "y", "width", "height"].map((key) =>
          num(frame?.[key])
        );
        if (x === null || y === null || !width || !height) {
          refuse("FAILED", "Couldn't tell where that element is on screen.");
        }
        await this.op("click", {
          x: (x ?? 0) + (width ?? 0) / 2,
          y: (y ?? 0) + (height ?? 0) / 2,
          button,
          count,
        });
      }
      return this.done({ clicked: str(element.label) });
    }

    const point = this.toScreen(args.x ?? 0, args.y ?? 0);
    const target = await this.hit(point);
    const label = commits ? commitLabel(target.labels) : null;
    if (label && !approved) {
      return needsApproval(
        `Click "${label}"${target.app ? ` in ${target.app}` : ""}`
      );
    }
    await this.op("click", { ...point, button, count });
    return this.done({ clicked: str(target.labels[0]) });
  }

  private async fill(
    args: MacToolArgs<"mac_fill">
  ): Promise<MacControlResponse> {
    const element = await this.op("describe", { ref: args.ref });
    if (element.secure === true || str(element.role) === "AXSecureTextField") {
      refuse(
        "SECURE_FIELD",
        "That's a password field. Ask the user to fill it."
      );
    }
    await this.op("set_value", { ref: args.ref, value: args.value });
    return this.done({ filled: str(element.label) || args.ref });
  }

  private async type(
    args: MacToolArgs<"mac_type">,
    approved: boolean
  ): Promise<MacControlResponse> {
    const front = await this.keyboardTarget(args.app);
    // A line break is Return, which sends in a chat or mail app.
    if (/[\r\n]/.test(args.text) && !approved && isPeopleMessaging(front)) {
      return needsApproval(
        `Type a message with a line break in ${front.app}, which sends it`
      );
    }
    await this.op("type", { text: args.text });
    return this.done({ typed: args.text.length });
  }

  private async paste(
    args: MacToolArgs<"mac_paste">,
    approved: boolean
  ): Promise<MacControlResponse> {
    const front = await this.keyboardTarget(args.app);
    if (args.submit && !approved && isPeopleMessaging(front)) {
      return needsApproval(
        `Send "${clip(args.text.replace(/\s+/g, " ").trim(), 60)}" in ${front.app}`
      );
    }
    const focus = await this.op("focus_info", {}, 5_000);
    if (focus.secureInput === true) {
      refuse(
        "SECURE_INPUT",
        "Secure keyboard entry is on (a password prompt or Secure Keyboard Entry), so Flow can't paste right now."
      );
    }
    if (focus.focusedSecure === true) {
      refuse(
        "SECURE_FIELD",
        "The focused field is a password field. Ask the user to fill it."
      );
    }
    const { clipboard } = this.deps;
    const saved = clipboard.save();
    clipboard.writeText(args.text);
    try {
      await this.sleep(40);
      let sent = false;
      try {
        sent = await this.deps.pasteKeystroke();
      } catch {
        sent = false;
      }
      if (!sent) await this.op("key", { keyCode: KEY_V, flags: KEY_FLAGS.cmd });
      await this.sleep(CLIPBOARD_RESTORE_MS);
    } finally {
      // The user's clipboard comes back, unless something else changed it meanwhile.
      if (clipboard.readText() === args.text) {
        try {
          clipboard.restore(saved);
        } catch {
          // Nothing to put back.
        }
      }
    }
    if (args.submit) await this.op("key", { keyCode: KEY_RETURN, flags: 0 });
    return this.done({
      pasted: args.text.length,
      submitted: args.submit === true,
    });
  }

  private async key(
    args: MacToolArgs<"mac_key">,
    approved: boolean
  ): Promise<MacControlResponse> {
    const stroke = parseKeys(args.keys);
    if (!stroke) {
      return failure(
        "INVALID_ARGS",
        `Can't read the keys "${args.keys}". Use names like return, escape, tab, down, cmd+shift+t.`
      );
    }
    const front = await this.keyboardTarget(args.app);
    if (isSubmitStroke(stroke) && !approved && isPeopleMessaging(front)) {
      return needsApproval(
        `Press ${args.keys} in ${front.app}, which sends the message`
      );
    }
    await this.op("key", {
      keyCode: stroke.keyCode,
      flags: stroke.flags,
      repeat: args.repeat ?? 1,
    });
    return this.done({ pressed: args.keys });
  }

  private async scroll(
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
      point = this.toScreen(args.x, args.y);
      await this.hit(point);
    }
    await this.op("scroll", {
      dx,
      dy,
      ...(point ?? {}),
      ...(args.app ? { app: args.app } : {}),
    });
    return this.done({ scrolled: args.direction });
  }

  private async drag(
    args: MacToolArgs<"mac_drag">
  ): Promise<MacControlResponse> {
    const from = this.toScreen(args.from.x, args.from.y);
    const to = this.toScreen(args.to.x, args.to.y);
    await this.hit(from);
    await this.hit(to);
    await this.op("drag", {
      fromX: from.x,
      fromY: from.y,
      toX: to.x,
      toY: to.y,
    });
    return this.done({ dragged: true });
  }

  private async menu(
    args: MacToolArgs<"mac_menu">,
    approved: boolean
  ): Promise<MacControlResponse> {
    const label = commitLabel([args.path.at(-1)]);
    if (label && !approved) {
      return needsApproval(`Choose ${args.path.join(" > ")} in ${args.app}`);
    }
    const body = await this.op("menu", { app: args.app, path: args.path });
    return this.done({ pressed: body.pressed ?? args.path });
  }

  private clipboard(args: MacToolArgs<"mac_clipboard">): MacControlResponse {
    if (args.action === "set") {
      this.deps.clipboard.writeText(args.text ?? "");
      return { ok: true, result: { set: true } };
    }
    const text = this.deps.clipboard.readText();
    return {
      ok: true,
      result: {
        text: clip(text, OUTPUT_CAP),
        truncated: text.length > OUTPUT_CAP,
      },
    };
  }

  private async appleScript(
    args: MacToolArgs<"mac_applescript">,
    approved: boolean
  ): Promise<MacControlResponse> {
    const risky = riskyAppleScript(args.script);
    if (risky && !approved) {
      return needsApproval(`Run an AppleScript that uses "${risky}"`);
    }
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
    return this.done({
      output: clip(run.stdout.replace(/\n$/, ""), OUTPUT_CAP),
    });
  }

  private async shortcut(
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
    return this.done({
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
  return control.call(call.tool, call.args, { approved: call.approved });
}
