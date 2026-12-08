import { describe, expect, it } from "bun:test";
import { parseMacArgs, parseMacControlCall } from "./catalogue";
import {
  answerMacControlCall,
  MacControl,
  type ExecResult,
  type MacControlResponse,
} from "./executor";
import { isSubmitStroke, KEY_FLAGS, parseKeys } from "./keys";
import {
  commitLabel,
  isPeopleMessaging,
  riskyAppleScript,
  screenPoint,
} from "./rails";

type Body = Record<string, unknown>;
type Handler = (args: Body) => Body;

const FRONT: Record<string, Body> = {
  claude: {
    ok: true,
    app: "Claude",
    bundleId: "com.anthropic.claudefordesktop",
    windowTitle: "Claude",
    collabuteInFront: false,
  },
  slack: {
    ok: true,
    app: "Slack",
    bundleId: "com.tinyspeck.slackmacgap",
    windowTitle: "general - Acme",
    collabuteInFront: false,
  },
  gmail: {
    ok: true,
    app: "Google Chrome",
    bundleId: "com.google.Chrome",
    windowTitle: "Inbox (3) - me@example.com - Gmail",
    collabuteInFront: false,
  },
};

/** MacControl on a fake notch helper, clipboard and CLIs. */
function fakeMac(handlers: Record<string, Handler> = {}) {
  const calls: Array<{ op: string; args: Body }> = [];
  const logs: string[] = [];
  const clipboard = { text: "the user's clipboard", pastes: 0, restores: 0 };
  const scripts: string[] = [];
  const defaults: Record<string, Handler> = {
    trusted: () => ({
      ok: true,
      trusted: true,
      screenRecording: true,
      locked: false,
    }),
    frontmost: () => FRONT.claude,
    focus_info: () => ({ ok: true, secureInput: false, focusedSecure: false }),
  };
  const control = new MacControl({
    helper: async (op, args) => {
      calls.push({ op, args });
      const handler = handlers[op] ?? defaults[op];
      return handler ? handler(args) : { ok: true };
    },
    clipboard: {
      readText: () => clipboard.text,
      writeText: (text) => {
        clipboard.text = text;
      },
      save: () => ({ text: clipboard.text }),
      restore: (saved) => {
        clipboard.restores += 1;
        clipboard.text = (saved as { text: string }).text;
      },
    },
    pasteKeystroke: () => {
      clipboard.pastes += 1;
      return true;
    },
    appleScript: async (script): Promise<ExecResult> => {
      scripts.push(script);
      return { code: 0, stdout: "42\n", stderr: "", timedOut: false };
    },
    shortcut: async (name): Promise<ExecResult> => ({
      code: 0,
      stdout: name ? "ran" : "One\nTwo\n",
      stderr: "",
      timedOut: false,
    }),
    log: (line) => logs.push(line),
    sleep: async () => {},
  });
  /** The ops that did something (not the readiness and front-window checks). */
  const acted = () =>
    calls
      .map((call) => call.op)
      .filter((op) => op !== "trusted" && op !== "frontmost");
  return { control, calls, logs, clipboard, scripts, acted };
}

const errorOf = (response: MacControlResponse) =>
  response.ok ? null : response.error;

describe("keys", () => {
  it("reads combos, names and single keys", () => {
    expect(parseKeys("cmd+shift+t")).toEqual({
      keyCode: 17,
      flags: KEY_FLAGS.cmd | KEY_FLAGS.shift,
      key: "t",
    });
    expect(parseKeys("Return")).toMatchObject({ keyCode: 36, flags: 0 });
    expect(parseKeys("escape")?.keyCode).toBe(53);
    expect(parseKeys("cmd + enter")).toMatchObject({
      keyCode: 36,
      flags: KEY_FLAGS.cmd,
    });
    // Arrows carry fn and the keypad flag, as a keyboard sends them.
    expect(parseKeys("down")).toMatchObject({
      keyCode: 125,
      flags: KEY_FLAGS.fn | KEY_FLAGS.numericPad,
    });
    expect(parseKeys("hyper+x")).toBeNull();
    expect(parseKeys("cmd+")).toBeNull();
    expect(parseKeys("")).toBeNull();
  });

  it("counts Return and ⌘/⌃+Return as sending, not Shift+Return", () => {
    expect(isSubmitStroke(parseKeys("return")!)).toBe(true);
    expect(isSubmitStroke(parseKeys("cmd+enter")!)).toBe(true);
    expect(isSubmitStroke(parseKeys("shift+return")!)).toBe(false);
    expect(isSubmitStroke(parseKeys("tab")!)).toBe(false);
  });
});

describe("rails", () => {
  it("knows where Return sends to people", () => {
    expect(isPeopleMessaging({ app: "Slack" })).toBe(true);
    expect(isPeopleMessaging({ app: "Messages" })).toBe(true);
    expect(isPeopleMessaging({ app: "Microsoft Teams" })).toBe(true);
    expect(
      isPeopleMessaging({
        app: "Slack Beta",
        bundleId: "com.tinyspeck.slackmacgap",
      })
    ).toBe(true);
    expect(isPeopleMessaging(FRONT.gmail as never)).toBe(true);
    expect(
      isPeopleMessaging({ app: "Safari", windowTitle: "(2) Home / X" })
    ).toBe(true);
    expect(
      isPeopleMessaging({ app: "Arc", windowTitle: "Messenger | Facebook" })
    ).toBe(true);
    // AI apps, terminals and editors take a prompt on Return right away.
    for (const app of [
      "Claude",
      "Conductor",
      "ChatGPT",
      "Cursor",
      "Codex",
      "Terminal",
      "Ghostty",
      "Visual Studio Code",
    ]) {
      expect(isPeopleMessaging({ app, windowTitle: "Slack bot notes" })).toBe(
        false
      );
    }
    expect(
      isPeopleMessaging({
        app: "Google Chrome",
        windowTitle: "Xcode release notes",
      })
    ).toBe(false);
    expect(
      isPeopleMessaging({
        app: "Google Chrome",
        windowTitle: "Pull request #12 · GitHub",
      })
    ).toBe(false);
  });

  it("finds labels that commit something", () => {
    expect(commitLabel(["", "Send"])).toBe("Send");
    expect(commitLabel(["Move to Trash"])).toBe("Move to Trash");
    expect(commitLabel(["Pay now"])).toBe("Pay now");
    expect(commitLabel(["Open", "Sender details"])).toBeNull();
    expect(commitLabel([undefined, 3])).toBeNull();
  });

  it("holds risky AppleScript", () => {
    expect(riskyAppleScript('do shell script "rm -rf ~/x"')).toBe(
      "do shell script"
    );
    expect(riskyAppleScript('tell application "Finder" to empty trash')).toBe(
      "empty trash"
    );
    expect(
      riskyAppleScript('tell application "Messages" to send "hi" to buddy "A"')
    ).toBe("send");
    expect(
      riskyAppleScript('tell application "System Events" to keystroke return')
    ).toBe("keystroke");
    expect(riskyAppleScript('tell application "Music" to play')).toBeNull();
    expect(
      riskyAppleScript('tell application "Safari" to get URL of front document')
    ).toBeNull();
  });

  it("maps screenshot pixels to screen points", () => {
    const frame = {
      originX: 100,
      originY: 50,
      scale: 2,
      width: 1440,
      height: 900,
    };
    expect(screenPoint(frame, 200, 100)).toEqual({ x: 200, y: 100 });
    expect(screenPoint(frame, 0, 0)).toEqual({ x: 100, y: 50 });
    expect(screenPoint({ ...frame, scale: 0.75 }, 300, 150)).toEqual({
      x: 500,
      y: 250,
    });
    expect(screenPoint(frame, 1441, 10)).toBeNull();
    expect(screenPoint(frame, -1, 10)).toBeNull();
    expect(screenPoint(frame, Number.NaN, 10)).toBeNull();
  });
});

describe("arguments", () => {
  it("checks each tool's arguments", () => {
    expect(parseMacArgs("mac_click", { ref: "e4" }).ok).toBe(true);
    expect(parseMacArgs("mac_click", { x: 10, y: 20, count: 2 }).ok).toBe(true);
    expect(parseMacArgs("mac_click", {}).ok).toBe(false);
    expect(parseMacArgs("mac_click", { x: 10 }).ok).toBe(false);
    expect(parseMacArgs("mac_click", { ref: "e4", x: 1, y: 2 }).ok).toBe(false);
    expect(parseMacArgs("mac_click", { ref: "button-1" }).ok).toBe(false);
    expect(parseMacArgs("mac_click", { x: 1, y: 2, count: 3 }).ok).toBe(false);
    expect(parseMacArgs("mac_scroll", { direction: "down", x: 3 }).ok).toBe(
      false
    );
    expect(parseMacArgs("mac_clipboard", { action: "set" }).ok).toBe(false);
    expect(parseMacArgs("mac_menu", { app: "Notes", path: [] }).ok).toBe(false);
    expect(parseMacArgs("mac_read", { maxElements: 5000 }).ok).toBe(false);
    expect(parseMacArgs("mac_shortcut", { name: "" }).ok).toBe(true);
    const read = parseMacArgs("mac_read", { app: " Safari ", extra: 1 });
    expect(read).toEqual({ ok: true, args: { app: "Safari" } });
  });

  it("reads a socket call", () => {
    expect(
      parseMacControlCall({
        callId: "c1",
        tool: "mac_key",
        args: { keys: "return" },
        approved: true,
      })
    ).toEqual({
      ok: true,
      call: {
        callId: "c1",
        tool: "mac_key",
        args: { keys: "return" },
        approved: true,
      },
    });
    expect(parseMacControlCall({ callId: "c1", tool: "mac_rm" }).ok).toBe(
      false
    );
    expect(parseMacControlCall({ tool: "mac_apps" }).ok).toBe(false);
    expect(parseMacControlCall(null).ok).toBe(false);
    expect(
      parseMacControlCall({ callId: "c1", tool: "mac_apps", approved: "yes" })
    ).toMatchObject({ ok: true, call: { approved: false, args: {} } });
  });
});

describe("MacControl", () => {
  it("says what this Mac can do", async () => {
    const { control } = fakeMac({
      trusted: () => ({
        ok: true,
        trusted: true,
        screenRecording: false,
        locked: false,
      }),
    });
    expect(await control.capability()).toEqual({
      version: 1,
      accessibility: true,
      screenRecording: false,
    });
    const gone = fakeMac({
      trusted: () => ({ ok: false, code: "HELPER_UNAVAILABLE" }),
    });
    expect(await gone.control.capability()).toBeNull();
  });

  it("refuses everything while the Mac is locked", async () => {
    const { control, acted } = fakeMac({
      trusted: () => ({
        ok: true,
        trusted: true,
        screenRecording: true,
        locked: true,
      }),
    });
    const out = await control.call("mac_open", { app: "Notes" });
    expect(errorOf(out)?.code).toBe("SCREEN_LOCKED");
    expect(acted()).toEqual([]);
  });

  it("says which permission is missing", async () => {
    const noAx = fakeMac({
      trusted: () => ({
        ok: true,
        trusted: false,
        screenRecording: true,
        locked: false,
      }),
    });
    const read = errorOf(await noAx.control.call("mac_read", {}));
    expect(read?.code).toBe("NO_PERMISSION");
    expect(read?.message).toContain("Accessibility");
    // A screenshot doesn't need Accessibility (this fake one just comes back empty).
    expect(errorOf(await noAx.control.call("mac_screenshot", {}))?.code).toBe(
      "FAILED"
    );

    const noScreen = fakeMac({
      trusted: () => ({
        ok: true,
        trusted: true,
        screenRecording: false,
        locked: false,
      }),
    });
    const shot = errorOf(await noScreen.control.call("mac_screenshot", {}));
    expect(shot?.code).toBe("NO_PERMISSION");
    expect(shot?.message).toContain("Screen Recording");
    expect(noScreen.acted()).toEqual([]);
  });

  it("reads the front app's window in Flow's shape", async () => {
    const { control, calls } = fakeMac({
      read: () => ({
        ok: true,
        app: "Conductor",
        windowTitle: "Workspace",
        elements: '[e1] AXTextArea "Message"',
        count: 1,
        truncated: false,
      }),
    });
    const out = await control.call("mac_read", {
      query: "message",
      maxElements: 2000,
    });
    expect(out).toEqual({
      ok: true,
      result: {
        app: "Conductor",
        windowTitle: "Workspace",
        elements: '[e1] AXTextArea "Message"',
        truncated: false,
      },
    });
    expect(calls.find((call) => call.op === "read")?.args).toEqual({
      query: "message",
      maxNodes: 2000,
    });
  });

  it("maps the helper's errors to the protocol's codes", async () => {
    const { control } = fakeMac({
      describe: () => ({
        ok: false,
        code: "UNKNOWN_REF",
        error: "No element e9.",
      }),
      read: () => ({
        ok: false,
        code: "APP_NOT_RUNNING",
        error: "Notes isn't open.",
      }),
    });
    expect(errorOf(await control.call("mac_click", { ref: "e9" }))).toEqual({
      code: "ELEMENT_NOT_FOUND",
      message: "No element e9.",
    });
    expect(
      errorOf(await control.call("mac_read", { app: "Notes" }))?.code
    ).toBe("APP_NOT_FOUND");
    expect(errorOf(await control.call("mac_click", {}))?.code).toBe(
      "INVALID_ARGS"
    );
    expect(errorOf(await control.call("mac_nope", {}))?.code).toBe(
      "INVALID_ARGS"
    );
  });

  it("holds a press that sends until it's approved", async () => {
    const { control, acted } = fakeMac({
      describe: () => ({
        ok: true,
        role: "AXButton",
        label: "Send",
        app: "Mail",
      }),
    });
    const held = await control.call("mac_click", { ref: "e9" });
    expect(held).toEqual({
      ok: false,
      error: {
        code: "NEEDS_APPROVAL",
        message: expect.stringContaining("approved: true"),
      },
      approval: { title: 'Press "Send" in Mail' },
    });
    expect(acted()).toEqual(["describe"]);

    const pressed = await control.call(
      "mac_click",
      { ref: "e9" },
      { approved: true }
    );
    expect(pressed.ok).toBe(true);
    expect(acted()).toEqual(["describe", "describe", "press"]);
  });

  it("presses plain buttons straight away and says what's in front after", async () => {
    const { control, calls } = fakeMac({
      describe: () => ({ ok: true, role: "AXButton", label: "7" }),
      frontmost: () => ({ ...FRONT.claude, windowTitle: "New chat" }),
    });
    const out = await control.call("mac_click", { ref: "e3" });
    expect(out).toEqual({
      ok: true,
      result: { clicked: "7", app: "Claude", windowTitle: "New chat" },
    });
    expect(calls.find((call) => call.op === "press")?.args).toEqual({
      ref: "e3",
      fallbackClick: true,
    });
  });

  it("double-clicks a ref at its middle", async () => {
    const { control, calls } = fakeMac({
      describe: () => ({
        ok: true,
        role: "AXRow",
        label: "Report.pdf",
        frame: { x: 100, y: 200, width: 300, height: 20 },
      }),
    });
    await control.call("mac_click", { ref: "e5", count: 2 });
    expect(calls.find((call) => call.op === "click")?.args).toEqual({
      x: 250,
      y: 210,
      button: "left",
      count: 2,
    });
  });

  it("clicks screenshot pixels at screen points, checking what's there", async () => {
    const { control, calls } = fakeMac({
      screenshot: () => ({
        ok: true,
        image: "aGVsbG8=",
        mimeType: "image/jpeg",
        width: 1440,
        height: 900,
        scale: 1.5,
        originX: 40,
        originY: 30,
        app: "Figma",
        windowTitle: "Design",
      }),
      hit: () => ({
        ok: true,
        found: true,
        app: "Figma",
        labels: ["Delete page"],
      }),
    });
    expect(
      errorOf(await control.call("mac_click", { x: 10, y: 10 }))?.code
    ).toBe("INVALID_ARGS");
    const shot = await control.call("mac_screenshot", {});
    expect(shot).toEqual({
      ok: true,
      result: {
        image: "aGVsbG8=",
        mimeType: "image/jpeg",
        width: 1440,
        height: 900,
        scale: 1.5,
        app: "Figma",
        windowTitle: "Design",
      },
    });
    const held = await control.call("mac_click", { x: 300, y: 150 });
    expect(held.ok ? null : held.approval).toEqual({
      title: 'Click "Delete page" in Figma',
    });
    expect(calls.filter((call) => call.op === "hit").at(-1)?.args).toEqual({
      x: 240,
      y: 130,
    });
    expect(calls.some((call) => call.op === "click")).toBe(false);
    // A right click only opens a menu.
    expect(
      (await control.call("mac_click", { x: 300, y: 150, button: "right" })).ok
    ).toBe(true);
    expect(calls.find((call) => call.op === "click")?.args).toEqual({
      x: 240,
      y: 130,
      button: "right",
      count: 1,
    });
    expect(
      errorOf(await control.call("mac_click", { x: 5000, y: 10 }))?.code
    ).toBe("INVALID_ARGS");
  });

  it("never acts on Collabute's own windows", async () => {
    const { control, calls } = fakeMac({
      screenshot: () => ({
        ok: true,
        image: "eA==",
        width: 100,
        height: 100,
        scale: 1,
        originX: 0,
        originY: 0,
      }),
      hit: () => ({
        ok: true,
        found: true,
        app: "Collabute",
        collabute: true,
        labels: ["Settings"],
      }),
    });
    await control.call("mac_screenshot", { display: "main" });
    const out = await control.call("mac_click", { x: 10, y: 10 });
    expect(errorOf(out)?.code).toBe("FAILED");
    expect(calls.some((call) => call.op === "click")).toBe(false);
  });

  it("sends keys to the app the user was in when Collabute is in front", async () => {
    let collabute = true;
    const { control, calls } = fakeMac({
      frontmost: () => ({ ...FRONT.claude, collabuteInFront: collabute }),
      activate: () => {
        collabute = false;
        return { ok: true };
      },
    });
    expect((await control.call("mac_key", { keys: "cmd+a" })).ok).toBe(true);
    expect(calls.find((call) => call.op === "activate")?.args).toEqual({
      app: "com.anthropic.claudefordesktop",
    });

    const stuck = fakeMac({
      frontmost: () => ({
        ok: true,
        app: "",
        windowTitle: "",
        collabuteInFront: true,
      }),
    });
    expect(
      errorOf(await stuck.control.call("mac_type", { text: "hi" }))?.code
    ).toBe("FAILED");
    expect(stuck.acted()).toEqual([]);
  });

  it("holds Return in chat and mail apps, not in AI apps", async () => {
    const slack = fakeMac({ frontmost: () => FRONT.slack });
    const held = await slack.control.call("mac_key", { keys: "return" });
    expect(held.ok ? null : held.approval?.title).toBe(
      "Press return in Slack, which sends the message"
    );
    expect(slack.acted()).toEqual([]);
    expect(
      (await slack.control.call("mac_key", { keys: "shift+return" })).ok
    ).toBe(true);
    expect(
      (
        await slack.control.call(
          "mac_key",
          { keys: "return" },
          { approved: true }
        )
      ).ok
    ).toBe(true);

    const gmail = fakeMac({ frontmost: () => FRONT.gmail });
    expect(
      errorOf(await gmail.control.call("mac_key", { keys: "cmd+enter" }))?.code
    ).toBe("NEEDS_APPROVAL");

    const claude = fakeMac({ activate: () => ({ ok: true, app: "Claude" }) });
    expect(
      (await claude.control.call("mac_key", { keys: "return", app: "Claude" }))
        .ok
    ).toBe(true);
    expect(claude.calls.find((call) => call.op === "key")?.args).toEqual({
      keyCode: 36,
      flags: 0,
      repeat: 1,
    });
    expect(claude.calls.find((call) => call.op === "activate")?.args).toEqual({
      app: "Claude",
    });
  });

  it("types nothing when the app it's for didn't come to the front", async () => {
    const { control, acted, clipboard } = fakeMac({
      activate: () => ({ ok: true, app: "Slack" }),
      frontmost: () => FRONT.claude,
    });
    const out = await control.call("mac_paste", {
      text: "hello",
      app: "Slack",
    });
    expect(errorOf(out)?.code).toBe("FAILED");
    expect(errorOf(out)?.message).toContain(
      "Couldn't bring Slack to the front"
    );
    expect(acted()).toEqual(["activate"]);
    expect(clipboard.text).toBe("the user's clipboard");
  });

  it("holds typed line breaks in chat apps", async () => {
    const mail = fakeMac({
      frontmost: () => ({
        ok: true,
        app: "Mail",
        bundleId: "com.apple.mail",
        windowTitle: "New Message",
      }),
    });
    expect(
      errorOf(await mail.control.call("mac_type", { text: "Hi\nThanks" }))?.code
    ).toBe("NEEDS_APPROVAL");
    expect((await mail.control.call("mac_type", { text: "Hi there" })).ok).toBe(
      true
    );
  });

  it("pastes through the clipboard, gives it back, and submits in AI apps", async () => {
    const { control, clipboard, acted, calls } = fakeMac({
      activate: () => ({ ok: true, app: "Conductor" }),
      frontmost: () => ({
        ok: true,
        app: "Conductor",
        bundleId: "com.conductor.app",
        windowTitle: "Workspace",
      }),
    });
    const out = await control.call("mac_paste", {
      text: "Refactor the upload flow",
      app: "Conductor",
      submit: true,
    });
    expect(out).toEqual({
      ok: true,
      result: {
        pasted: 24,
        submitted: true,
        app: "Conductor",
        windowTitle: "Workspace",
      },
    });
    expect(clipboard.pastes).toBe(1);
    expect(clipboard.restores).toBe(1);
    expect(clipboard.text).toBe("the user's clipboard");
    expect(acted()).toEqual(["activate", "focus_info", "key"]);
    expect(calls.find((call) => call.op === "key")?.args).toEqual({
      keyCode: 36,
      flags: 0,
    });
  });

  it("holds a paste that sends in chat apps, before touching the clipboard", async () => {
    const { control, clipboard } = fakeMac({
      frontmost: () => ({
        ok: true,
        app: "Messages",
        bundleId: "com.apple.MobileSMS",
        windowTitle: "Sam",
      }),
    });
    const held = await control.call("mac_paste", {
      text: "On my way",
      submit: true,
    });
    expect(held.ok ? null : held.approval?.title).toBe(
      'Send "On my way" in Messages'
    );
    expect(clipboard.text).toBe("the user's clipboard");
    expect(clipboard.pastes).toBe(0);
  });

  it("never types or pastes into password fields or secure input", async () => {
    const secure = fakeMac({
      focus_info: () => ({ ok: true, secureInput: false, focusedSecure: true }),
    });
    expect(
      errorOf(await secure.control.call("mac_paste", { text: "hunter2" }))?.code
    ).toBe("SECURE_FIELD");
    expect(secure.clipboard.text).toBe("the user's clipboard");

    const input = fakeMac({
      focus_info: () => ({ ok: true, secureInput: true, focusedSecure: false }),
    });
    expect(
      errorOf(await input.control.call("mac_paste", { text: "x" }))?.code
    ).toBe("SECURE_INPUT");

    const typing = fakeMac({
      type: () => ({
        ok: false,
        code: "SECURE_INPUT",
        error: "Secure keyboard entry is on.",
      }),
    });
    expect(
      errorOf(await typing.control.call("mac_type", { text: "x" }))?.code
    ).toBe("SECURE_INPUT");

    const fill = fakeMac({
      describe: () => ({
        ok: true,
        role: "AXSecureTextField",
        label: "Password",
        secure: true,
      }),
    });
    expect(
      errorOf(await fill.control.call("mac_fill", { ref: "e2", value: "x" }))
        ?.code
    ).toBe("SECURE_FIELD");
    expect(fill.acted()).toEqual(["describe"]);
  });

  it("holds menu items and AppleScript that delete or send", async () => {
    const { control, scripts, acted } = fakeMac({
      menu: () => ({ ok: true, pressed: ["File", "New Window"] }),
    });
    expect(
      (
        await control.call("mac_menu", {
          app: "Safari",
          path: ["File", "New Window"],
        })
      ).ok
    ).toBe(true);
    const held = await control.call("mac_menu", {
      app: "Notes",
      path: ["Edit", "Delete"],
    });
    expect(held.ok ? null : held.approval?.title).toBe(
      "Choose Edit > Delete in Notes"
    );
    expect(acted()).toEqual(["menu"]);

    const shell = await control.call("mac_applescript", {
      script: 'do shell script "ls"',
    });
    expect(errorOf(shell)?.code).toBe("NEEDS_APPROVAL");
    expect(scripts).toEqual([]);
    const ran = await control.call(
      "mac_applescript",
      { script: 'do shell script "ls"' },
      { approved: true }
    );
    expect(ran.ok ? ran.result.output : null).toBe("42");
    expect(scripts).toHaveLength(1);
  });

  it("lists and runs shortcuts, and reads and sets the clipboard", async () => {
    const { control, clipboard } = fakeMac();
    expect(await control.call("mac_shortcut", { name: "" })).toEqual({
      ok: true,
      result: { shortcuts: ["One", "Two"] },
    });
    const ran = await control.call("mac_shortcut", { name: "One", input: "x" });
    expect(ran.ok ? ran.result.output : null).toBe("ran");
    await control.call("mac_clipboard", { action: "set", text: "copied" });
    expect(clipboard.text).toBe("copied");
    expect(await control.call("mac_clipboard", { action: "get" })).toEqual({
      ok: true,
      result: { text: "copied", truncated: false },
    });
  });

  it("logs one line per call without the text", async () => {
    const { control, logs } = fakeMac();
    await control.call("mac_paste", { text: "secret plans", app: "Claude" });
    await control.call("mac_clipboard", { action: "get" });
    await control.call("mac_key", { keys: "nope+nope" });
    expect(logs).toEqual([
      'mac_paste app="Claude" ok',
      "mac_clipboard ok",
      "mac_key INVALID_ARGS",
    ]);
    expect(logs.join("\n")).not.toContain("secret");
    expect(logs.join("\n")).not.toContain("the user's clipboard");
  });

  it("runs one call at a time", async () => {
    const order: string[] = [];
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const control = new MacControl({
      helper: async (op, args) => {
        if (op === "read") {
          order.push("read:start");
          await gate;
          order.push("read:end");
        }
        if (op === "apps") order.push("apps");
        return op === "trusted"
          ? { ok: true, trusted: true, screenRecording: true, locked: false }
          : { ok: true, ...args };
      },
      clipboard: {
        readText: () => "",
        writeText: () => {},
        save: () => null,
        restore: () => {},
      },
      pasteKeystroke: () => true,
      appleScript: async () => ({
        code: 0,
        stdout: "",
        stderr: "",
        timedOut: false,
      }),
      shortcut: async () => ({
        code: 0,
        stdout: "",
        stderr: "",
        timedOut: false,
      }),
      log: () => {},
      sleep: async () => {},
    });
    const first = control.call("mac_read", {});
    const second = control.call("mac_apps", {});
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(order).toEqual(["read:start"]);
    release();
    await Promise.all([first, second]);
    expect(order).toEqual(["read:start", "read:end", "apps"]);
  });

  it("answers socket calls, and nothing runs on Windows", async () => {
    const { control } = fakeMac();
    expect(
      await answerMacControlCall(
        control,
        { callId: "c1", tool: "mac_apps", args: {} },
        "darwin"
      )
    ).toMatchObject({ ok: true });
    expect(
      errorOf(
        await answerMacControlCall(
          control,
          { callId: "c1", tool: "mac_apps" },
          "win32"
        )
      )?.code
    ).toBe("FAILED");
    expect(
      errorOf(
        await answerMacControlCall(control, { tool: "mac_apps" }, "darwin")
      )?.code
    ).toBe("INVALID_ARGS");
  });
});
