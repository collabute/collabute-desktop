import { describe, expect, it } from "bun:test";
import {
  MAC_TOOL_DESCRIPTIONS,
  parseMacArgs,
  parseMacControlCall,
} from "./catalogue";
import {
  answerMacControlCall,
  approvalPreview,
  HOLD_MS,
  MacControl,
  stableJson,
  type ExecResult,
  type MacCallOptions,
  type MacControlResponse,
} from "./executor";
import {
  isSubmitStroke,
  KEY_FLAGS,
  parseKeys,
  parseKeySequence,
  planStrokes,
  riskyStroke,
} from "./keys";
import {
  BUTTON_ROLES,
  commitLabel,
  isAiApp,
  isPermissionLabel,
  isCodeEditor,
  isEditable,
  isFreeApp,
  isLauncher,
  isPasswordManager,
  isRunsCodeApp,
  isShortAnswer,
  keyContext,
  longUrlTail,
  opensFromMenu,
  opensRunnable,
  passwordExtension,
  permissionLabel,
  runLabel,
  runnableName,
  runsFromMenu,
  screenPoint,
  textSize,
  trashLabel,
  visibleText,
} from "./rails";

type Body = Record<string, unknown>;
type Handler = (args: Body) => Body | Promise<Body>;

const app = (
  name: string,
  bundleId: string,
  pid: number,
  windowTitle = name
) => ({
  ok: true,
  app: name,
  bundleId,
  pid,
  windowTitle,
  collabuteInFront: false,
});

const FRONT: Record<string, Body> = {
  claude: app("Claude", "com.anthropic.claudefordesktop", 10),
  terminal: app("Terminal", "com.apple.Terminal", 11, "zsh"),
  slack: app("Slack", "com.tinyspeck.slackmacgap", 12, "general - Acme"),
  chrome: app("Google Chrome", "com.google.Chrome", 13, "Inbox - Gmail"),
  vscode: app("Code", "com.microsoft.VSCode", 14, "app.ts"),
  finder: app("Finder", "com.apple.finder", 15, "Downloads"),
  onepassword: app("1Password", "com.1password.1password", 16),
};

/** MacControl on a fake notch helper and CLIs. */
function fakeMac(
  handlers: Record<string, Handler> = {},
  extra: { now?: () => number; timeouts?: { call: number; slow: number } } = {}
) {
  const calls: Array<{ op: string; args: Body }> = [];
  const logs: string[] = [];
  const scripts: string[] = [];
  const shortcuts: string[] = [];
  let front: Body = FRONT.claude;
  const defaults: Record<string, Handler> = {
    trusted: () => ({
      ok: true,
      trusted: true,
      screenRecording: true,
      locked: false,
    }),
    frontmost: () => front,
    activate: (args) => {
      const match = Object.values(FRONT).find(
        (entry) => entry.app === args.app || entry.bundleId === args.app
      );
      if (match) front = match;
      return match
        ? { ok: true, app: match.app, bundleId: match.bundleId, pid: match.pid }
        : {
            ok: false,
            code: "APP_NOT_FOUND",
            error: `${String(args.app)} isn't open.`,
          };
    },
    focus_info: () => ({
      ok: true,
      secureInput: false,
      focusedSecure: false,
      focusedRole: "AXTextArea",
      focusedLabel: "Message",
    }),
    hit: () => ({
      ok: true,
      found: true,
      labels: ["Open"],
      app: "Claude",
      role: "AXButton",
    }),
    describe: () => ({
      ok: true,
      role: "AXButton",
      label: "Open",
      app: "Claude",
      frame: { x: 100, y: 200, width: 40, height: 20 },
    }),
    menu: (args) =>
      args.dryRun
        ? { ok: true, resolved: args.path, app: args.app }
        : { ok: true, pressed: args.path },
    screenshot: () => ({
      ok: true,
      image: "aGk=",
      width: 1000,
      height: 800,
      scale: 2,
      originX: 0,
      originY: 0,
    }),
    clipboard: (args) =>
      args.action === "get"
        ? { ok: true, text: "the user's clipboard" }
        : { ok: true },
  };
  const control = new MacControl({
    helper: async (op, args) => {
      calls.push({ op, args });
      const handler = handlers[op] ?? defaults[op];
      return handler ? handler(args) : { ok: true };
    },
    appleScript: async (script): Promise<ExecResult> => {
      scripts.push(script);
      return { code: 0, stdout: "42\n", stderr: "", timedOut: false };
    },
    shortcut: async (name): Promise<ExecResult> => {
      shortcuts.push(name);
      return {
        code: 0,
        stdout: name ? "ran" : "One\nTwo\n",
        stderr: "",
        timedOut: false,
      };
    },
    log: (line) => logs.push(line),
    sleep: async () => {},
    ...extra,
  });
  /** The ops that did something (not the readiness, front-window and focus checks). */
  const acted = () =>
    calls
      .map((call) => call.op)
      .filter(
        (op) =>
          ![
            "trusted",
            "frontmost",
            "focus_info",
            "activate",
            "hit",
            "describe",
            "prompt_visible",
          ].includes(op)
      );
  const argsOf = (op: string) =>
    calls.filter((call) => call.op === op).map((call) => call.args);
  return {
    control,
    calls,
    logs,
    scripts,
    shortcuts,
    acted,
    argsOf,
    setFront: (next: Body) => {
      front = next;
    },
  };
}

const errorOf = (response: MacControlResponse) =>
  response.ok ? null : response.error;
const approvalOf = (response: MacControlResponse) =>
  response.ok ? null : (response.approval ?? null);

/** Calls a tool, and if it's held, calls it again approved with the same callId. */
async function approveAndRun(
  control: MacControl,
  tool: string,
  args: Body,
  options: MacCallOptions = {}
) {
  const callId = options.callId ?? `c-${Math.random()}`;
  const first = await control.call(tool, args, { ...options, callId });
  const second = await control.call(tool, args, {
    ...options,
    callId,
    approved: true,
  });
  return { first, second, callId };
}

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
    expect(parseKeys("down")).toMatchObject({
      keyCode: 125,
      flags: KEY_FLAGS.fn | KEY_FLAGS.numericPad,
    });
    expect(parseKeys("hyper+x")).toBeNull();
    expect(parseKeys("cmd+")).toBeNull();
    expect(parseKeys("")).toBeNull();
    expect(isSubmitStroke(parseKeys("cmd+enter")!)).toBe(true);
    expect(isSubmitStroke(parseKeys("shift+return")!)).toBe(false);
  });

  it("reads a few strokes in a row, and combos with spaces as one", () => {
    expect(
      parseKeySequence("tab space")?.map((stroke) => stroke.keyCode)
    ).toEqual([48, 49]);
    expect(
      parseKeySequence("tab, space")?.map((stroke) => stroke.keyCode)
    ).toEqual([48, 49]);
    expect(parseKeySequence("cmd + enter")).toEqual([parseKeys("cmd+enter")!]);
    expect(parseKeySequence("cmd enter")).toEqual([parseKeys("cmd+enter")!]);
    expect(parseKeySequence("nope")).toBeNull();
  });

  it("knows the strokes that can send or confirm", () => {
    const risky = (keys: string) => riskyStroke(parseKeySequence(keys)!);
    expect(risky("return")).toBe("Return can send or confirm");
    expect(risky("shift+return")).toBe("Return can send or confirm");
    expect(risky("cmd+enter")).toBe("Return can send or confirm");
    expect(risky("space")).toBe("Space can press a button");
    expect(risky("tab space")).toBe("Space can press a button");
    expect(risky("cmd+shift+d")).not.toBeNull();
    expect(risky("cmd+alt+i")).not.toBeNull();
    expect(risky("escape")).toBeNull();
    expect(risky("tab")).toBeNull();
    expect(risky("cmd+t")).toBeNull();
    expect(risky("down")).toBeNull();
    // ⌃M and ⌃J are Return.
    expect(risky("ctrl+m")).toBe("Return can send or confirm");
    expect(risky("ctrl+j")).toBe("Return can send or confirm");
    expect(isSubmitStroke(parseKeys("ctrl+m")!)).toBe(true);
    expect(risky("m")).toBeNull();
  });

  it("holds by where the keys go: free apps, code runners, Finder, Delete", () => {
    const risky = (keys: string, target: Parameters<typeof riskyStroke>[1]) =>
      riskyStroke(parseKeySequence(keys)!, target);
    const free = { context: "free" as const, editable: true };
    const code = { context: "runsCode" as const, editable: true };
    const other = { context: "other" as const, editable: true };
    expect(risky("return", free)).toBeNull();
    expect(risky("ctrl+m", free)).toBeNull();
    expect(risky("cmd+r", other)).toBeNull();
    for (const keys of [
      "return",
      "enter",
      "ctrl+m",
      "ctrl+j",
      "cmd+r",
      "cmd+enter",
    ]) {
      expect(risky(keys, code)).not.toBeNull();
    }
    // In a terminal every stroke can run something: "y", ⌃O, Tab, Escape.
    for (const keys of ["tab", "y", "1", "ctrl+o", "escape", "down", "a"]) {
      expect(risky(keys, code)).toBe("everything typed here can run");
    }
    // ⌘Delete deletes everywhere; Delete only where focus doesn't take text.
    expect(risky("cmd+delete", free)).not.toBeNull();
    expect(risky("cmd+backspace", other)).not.toBeNull();
    expect(risky("delete", other)).toBeNull();
    expect(risky("delete", { ...free, editable: false })).not.toBeNull();
    expect(
      risky("forwarddelete", { ...other, editable: false })
    ).not.toBeNull();
    expect(risky("cmd+o", { ...other, finder: true })).not.toBeNull();
    expect(risky("cmd+down", { ...other, finder: true })).not.toBeNull();
    expect(risky("cmd+o", other)).toBeNull();
  });

  it("holds Return, ⌘/⌃/⌥ and function keys in code editors, not plain keys", () => {
    const risky = (keys: string, editable = true) =>
      riskyStroke(parseKeySequence(keys)!, {
        context: "codeEditor",
        editable,
      });
    for (const keys of [
      "return",
      "enter",
      "ctrl+m",
      "cmd+s",
      "cmd+shift+p",
      "ctrl+c",
      "alt+up",
      "f5",
      "f12",
      "tab return",
    ]) {
      expect(risky(keys)).not.toBeNull();
    }
    for (const keys of ["a", "tab", "escape", "down", "delete", "space"]) {
      expect(risky(keys)).toBeNull();
    }
    // Space after Tab may press a Run button.
    expect(risky("tab space")).toBe("Space can press a button");
    expect(risky("space", false)).toBe("Space can press a button");
    // Free apps let Space through, as they do Return.
    expect(
      riskyStroke(parseKeySequence("tab space")!, {
        context: "free",
        editable: true,
      })
    ).toBeNull();
  });

  it("decides per stroke: Delete after Tab leaves the text field", () => {
    const other = { context: "other" as const, editable: true };
    // "tab tab delete" in Mail: after Tab focus may be a message in a list.
    expect(planStrokes(parseKeySequence("tab tab delete")!, other).risky).toBe(
      "Delete deletes the selected item"
    );
    expect(planStrokes(parseKeySequence("escape delete")!, other).risky).toBe(
      "Delete deletes the selected item"
    );
    expect(planStrokes(parseKeySequence("cmd+a delete")!, other).risky).toBe(
      "Delete deletes the selected item"
    );
    // Typing-only strokes keep focus in the field; Delete is marked so the
    // helper re-checks that focus still takes text right before it.
    expect(planStrokes(parseKeySequence("left delete")!, other)).toEqual({
      risky: null,
      editable: [false, true],
    });
    expect(planStrokes(parseKeySequence("delete")!, other)).toEqual({
      risky: null,
      editable: [true],
    });
    expect(
      planStrokes(parseKeySequence("delete")!, { ...other, editable: false })
        .risky
    ).not.toBeNull();
  });
});

describe("rails", () => {
  it("lets Return through only in AI apps, editors and the user's documents, by bundle id", () => {
    for (const bundleId of [
      "com.conductor.app",
      "com.anthropic.claudefordesktop",
      "com.openai.chat",
      "com.openai.codex",
      "ai.perplexity.mac",
      "com.apple.Notes",
      "com.apple.TextEdit",
      "com.apple.iWork.Pages",
      "com.apple.iWork.Numbers",
      "com.apple.iWork.Keynote",
    ]) {
      expect(isFreeApp({ app: "", bundleId })).toBe(true);
    }
    // Code editors aren't free: Return, shortcuts and F-keys there can run code.
    for (const bundleId of [
      "com.microsoft.VSCode",
      "com.microsoft.VSCodeInsiders",
      "com.todesktop.230313mzl4w4u92",
      "com.exafunction.windsurf",
      "com.google.antigravity",
      "com.apple.dt.Xcode",
      "dev.zed.Zed",
      "dev.zed.Zed-Preview",
      "com.sublimetext.4",
      "com.sublimetext.3",
      "com.panic.Nova",
      "com.barebones.bbedit",
      "com.jetbrains.intellij",
      "com.jetbrains.pycharm",
      "com.jetbrains.WebStorm",
      "com.google.android.studio",
    ]) {
      expect(isFreeApp({ app: "", bundleId })).toBe(false);
      expect(isCodeEditor({ app: "", bundleId })).toBe(true);
      expect(keyContext({ app: "", bundleId })).toBe("codeEditor");
    }
    expect(isCodeEditor({ app: "Code" })).toBe(false);
    expect(
      isCodeEditor({ app: "", bundleId: "com.tinyspeck.slackmacgap" })
    ).toBe(false);
    // A name alone never makes an app free: anything can call itself "Notes".
    for (const name of ["Claude", "Notes", "Cursor", "TextEdit"]) {
      expect(isFreeApp({ app: name })).toBe(false);
      expect(isFreeApp({ app: name, bundleId: "com.evil.notes" })).toBe(false);
    }
    // Terminals run what Return sends, so they're never free.
    for (const bundleId of [
      "com.apple.Terminal",
      "com.googlecode.iterm2",
      "dev.warp.Warp-Stable",
      "com.mitchellh.ghostty",
      "org.alacritty",
      "net.kovidgoyal.kitty",
      "com.github.wez.wezterm",
      "co.zeit.hyper",
      "org.tabby",
      "com.apple.ScriptEditor2",
      "com.apple.Automator",
      "com.apple.shortcuts",
    ]) {
      expect(isFreeApp({ app: "", bundleId })).toBe(false);
      expect(isRunsCodeApp({ app: "", bundleId })).toBe(true);
      expect(keyContext({ app: "", bundleId })).toBe("runsCode");
    }
    for (const name of [
      "Terminal",
      "iTerm2",
      "Warp",
      "Ghostty",
      "Script Editor",
      "Automator",
      "Shortcuts",
    ]) {
      expect(isRunsCodeApp({ app: name })).toBe(true);
    }
    for (const app of [
      "Slack",
      "Mail",
      "Messages",
      "Google Chrome",
      "Safari",
      "Finder",
      "",
    ]) {
      expect(keyContext({ app })).toBe("other");
    }
    expect(
      keyContext({ app: "Claude", bundleId: "com.anthropic.claudefordesktop" })
    ).toBe("free");
    // An editor's integrated terminal runs code too.
    expect(
      keyContext(
        { app: "Code", bundleId: "com.microsoft.VSCode" },
        { role: "AXTextArea", label: "Terminal 1, zsh" }
      )
    ).toBe("runsCode");
    expect(
      keyContext(
        { app: "Cursor", bundleId: "com.todesktop.230313mzl4w4u92" },
        { role: "AXTextArea", description: "Terminal input" }
      )
    ).toBe("runsCode");
    expect(
      keyContext(
        { app: "Code", bundleId: "com.microsoft.VSCode" },
        { role: "AXTextArea", label: "Editor content" }
      )
    ).toBe("codeEditor");
  });

  it("knows what takes text, password managers, runnable files and long links", () => {
    for (const role of [
      "AXTextField",
      "AXTextArea",
      "AXComboBox",
      "AXSearchField",
    ]) {
      expect(isEditable({ role })).toBe(true);
    }
    expect(isEditable({ role: "AXGroup", editableAncestor: true })).toBe(true);
    expect(isEditable({ role: "AXTextField", subrole: "AXSearchField" })).toBe(
      true
    );
    for (const role of ["AXButton", "AXRow", "AXWebArea", "AXList", ""]) {
      expect(isEditable({ role })).toBe(false);
    }
    for (const entry of [
      { app: "1Password", bundleId: "com.1password.1password" },
      { app: "", bundleId: "com.agilebits.onepassword7" },
      { app: "Bitwarden" },
      { app: "", bundleId: "com.apple.Passwords" },
      { app: "Keychain Access" },
      { app: "LastPass" },
      { app: "Dashlane" },
      { app: "Keeper Password Manager" },
    ]) {
      expect(isPasswordManager(entry)).toBe(true);
    }
    expect(
      isPasswordManager({ app: "Safari", bundleId: "com.apple.Safari" })
    ).toBe(false);
    expect(opensRunnable("file:///Users/me/Downloads/setup.command", [])).toBe(
      true
    );
    expect(opensRunnable("file:///Users/me/Downloads/Evil.app/", [])).toBe(
      true
    );
    expect(opensRunnable("file:///Users/me/Downloads/run.sh", [])).toBe(true);
    expect(opensRunnable("", ["installer.pkg"])).toBe(true);
    // Can't tell what it is: treat it as runnable.
    expect(opensRunnable("", ["evil"])).toBe(true);
    expect(
      opensRunnable("file:///Users/me/Downloads/Photos/", ["Photos"])
    ).toBe(false);
    expect(opensRunnable("file:///Users/me/notes.txt", ["notes"])).toBe(false);
    expect(longUrlTail("https://a.test/path?q=1#x")).toBe(false);
    expect(longUrlTail(`https://a.test/?d=${"x".repeat(98)}`)).toBe(true);
    expect(longUrlTail(`https://a.test/#${"x".repeat(100)}`)).toBe(true);
    // Over 200 characters, or one opaque part over 80, is held.
    expect(longUrlTail(`https://a.test/${"x".repeat(500)}`)).toBe(true);
    expect(longUrlTail(`https://a.test/${"x".repeat(81)}`)).toBe(true);
    expect(longUrlTail(`https://a.test/${"x".repeat(80)}`)).toBe(false);
    expect(longUrlTail(`https://a.test/?q=${"x".repeat(81)}`)).toBe(true);
    expect(longUrlTail(`https://a.test/a/b?q=${"x".repeat(60)}`)).toBe(false);
    expect(
      longUrlTail(`https://a.test/${Array(30).fill("abcdefg").join("/")}`)
    ).toBe(true);
    expect(
      longUrlTail(`https://a.test/${Array(20).fill("abcdefg").join("/")}`)
    ).toBe(false);
    expect(longUrlTail("not a url")).toBe(true);
    expect(runLabel(["Run"])).toBe("Run");
    expect(runLabel(["Start Recording"])).toBe("Start Recording");
    expect(runLabel(["Play"])).toBe("Play");
    expect(runLabel(["Execute"])).toBe("Execute");
    expect(runLabel(["実行"])).toBe("実行");
    expect(runLabel(["Runner", "Display"])).toBeNull();
  });

  it("finds labels that commit something, in other languages too", () => {
    expect(commitLabel(["", "Send"])).toBe("Send");
    expect(commitLabel(["Move to Trash"])).toBe("Move to Trash");
    expect(commitLabel(["Pay now"])).toBe("Pay now");
    for (const label of [
      "Senden",
      "Jetzt kaufen",
      "Löschen",
      "Envoyer",
      "Supprimer",
      "Enviar",
      "Eliminar",
      "Invia",
      "Elimina",
      "Excluir",
      "Verzenden",
      "Verwijderen",
      "Skicka",
      "Ta bort",
      "Wyślij",
      "Usuń",
      "Gönder",
      "Sil",
      "Отправить",
      "Удалить",
      "送信",
      "削除する",
      "发送",
      "删除",
      "提交",
      "보내기",
      "삭제",
      "Bestätigen",
      "Confirmer",
      "Overmaken",
      "Empty Bin",
      "Move to Bin",
      "Discard",
      "Don't Save",
      "Don’t Save",
      "Replace",
      "Merge pull request",
      "Run",
      "Install",
      "Allow",
      "Subscribe",
      "Upgrade",
      "Donate",
      "Clear History",
      "Get it for $4.99",
      "12,99 €",
      "£20 a month",
      "¥1200",
      "Ausführen",
      "Installieren",
      "Nicht sichern",
      "Remplacer",
      "Instalar",
      "Permitir",
      "Sostituisci",
      "Spara inte",
      "Zainstaluj",
      "Çalıştır",
      "Установить",
      "インストール",
      "保存しない",
      "安装",
      "不保存",
      "설치",
      "실행",
    ]) {
      expect(commitLabel([label])).toBe(label);
    }
    // Word stems: any ending counts.
    for (const label of [
      "Payment",
      "Paying",
      "Purchase",
      "Purchasing",
      "Buying",
      "Booking",
      "Ordered",
      "Sending",
      "Sent",
      "Sender details",
      "Posting",
      "Postcode",
      "Published",
      "Deletion",
      "Removal",
      "Transfers",
      "Submitted",
      "Confirmation",
      "Checkout",
      "Check out",
      "Subscription",
      "Unsubscribe",
      "Installing",
      "Uninstaller",
    ]) {
      expect(commitLabel([label])).toBe(label);
    }
    // And whole words, with their usual endings.
    for (const label of [
      "Authorize",
      "Authorise",
      "Authorization",
      "Swap",
      "Convert",
      "Place bid",
      "Bet",
      "Stake",
      "Start free trial",
      "Reset",
      "Clear",
      "Drop",
      "Comment",
      "Comments",
      "Request",
      "Reply",
      "Reply all",
      "Share",
      "Shared",
      "Invite",
      "Accept",
      "Approve",
      "Merge",
      "Deploy",
      "Release",
      "Withdraw",
      "Deposit",
      "Donate",
      "Tip",
      "Tips",
      "Upgrade",
      "Autorisieren",
      "Teilen",
      "Antworten",
      "Akzeptieren",
      "Partager",
      "Répondre",
      "Accepter",
      "Compartir",
      "Responder",
      "Aceptar",
      "Condividi",
      "Rispondi",
      "Accetta",
      "Delen",
      "Dela",
      "Udostępnij",
      "Paylaş",
      "Поделиться",
      "Ответить",
      "共有",
      "返信",
      "承認",
      "分享",
      "回复",
      "공유",
      "답장",
    ]) {
      expect(commitLabel([label])).toBe(label);
    }
    // Whole words only: these merely contain one.
    for (const label of [
      "Open",
      "Silver",
      "Kupony",
      "Paganini",
      "Running",
      "Dropbox",
      "Beta",
      "Spaying",
      "Cabinet",
      "Allowance",
      "Version 2",
    ]) {
      expect(commitLabel([label])).toBeNull();
    }
    expect(commitLabel([undefined, 3])).toBeNull();
  });

  it("knows a drop on the Trash or Bin", () => {
    expect(trashLabel(["Trash"])).toBe("Trash");
    expect(trashLabel(["Bin"])).toBe("Bin");
    expect(trashLabel(["Papierkorb"])).toBe("Papierkorb");
    expect(trashLabel(["ゴミ箱"])).toBe("ゴミ箱");
    expect(trashLabel(["Downloads", "Binary files"])).toBeNull();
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
    expect(screenPoint({ ...frame, scale: 0.75 }, 300, 150)).toEqual({
      x: 500,
      y: 250,
    });
    expect(screenPoint(frame, 1441, 10)).toBeNull();
    expect(screenPoint(frame, Number.NaN, 10)).toBeNull();
  });

  it("compares arguments whatever their key order", () => {
    expect(stableJson({ b: 1, a: [{ d: 2, c: 3 }] })).toBe(
      stableJson({ a: [{ c: 3, d: 2 }], b: 1 })
    );
    expect(stableJson({ a: 1, b: undefined })).toBe(stableJson({ a: 1 }));
  });
});

describe("arguments", () => {
  it("checks each tool's arguments", () => {
    expect(parseMacArgs("mac_click", { ref: "e4" }).ok).toBe(true);
    expect(parseMacArgs("mac_click", { x: 10, y: 20, count: 2 }).ok).toBe(true);
    expect(parseMacArgs("mac_click", {}).ok).toBe(false);
    expect(parseMacArgs("mac_click", { ref: "e4", x: 1, y: 2 }).ok).toBe(false);
    expect(parseMacArgs("mac_scroll", { direction: "down", x: 3 }).ok).toBe(
      false
    );
    expect(parseMacArgs("mac_clipboard", { action: "set" }).ok).toBe(false);
    expect(parseMacArgs("mac_menu", { app: "Notes", path: [] }).ok).toBe(false);
    expect(parseMacArgs("mac_read", { app: " Safari ", extra: 1 })).toEqual({
      ok: true,
      args: { app: "Safari" },
    });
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
  });
});

describe("approval binding", () => {
  it("holds a call with a preview, and runs it once when approved", async () => {
    const { control, scripts } = fakeMac();
    const script = 'tell application "Music" to play';
    const { first, second, callId } = await approveAndRun(
      control,
      "mac_applescript",
      { script }
    );
    expect(first).toEqual({
      ok: false,
      error: {
        code: "NEEDS_APPROVAL",
        message: expect.stringContaining("approved: true"),
      },
      approval: {
        title: "Run an AppleScript (1 line, 32 characters)",
        preview: script,
      },
    });
    expect(second.ok ? second.result.output : null).toBe("42");
    expect(scripts).toEqual([script]);
    // One-shot: the same yes can't run it again.
    const again = await control.call(
      "mac_applescript",
      { script },
      { callId, approved: true }
    );
    expect(errorOf(again)?.code).toBe("NOT_HELD");
    expect(scripts).toHaveLength(1);
  });

  it("shows a whole script, and typed text up to 300 characters with how many more", async () => {
    const { control, scripts, setFront } = fakeMac();
    const script = `-- ${"x".repeat(3_990)}`;
    const held = await control.call(
      "mac_applescript",
      { script },
      { callId: "c" }
    );
    expect(approvalOf(held)?.preview).toBe(script);
    expect(
      errorOf(
        await control.call("mac_applescript", {
          script: `${script}${"x".repeat(8)}`,
        })
      )?.code
    ).toBe("INVALID_ARGS");
    expect(
      errorOf(
        await control.call("mac_shortcut", {
          name: "Upload",
          input: "x".repeat(4_001),
        })
      )?.code
    ).toBe("INVALID_ARGS");
    const input = "y".repeat(3_000);
    expect(
      approvalOf(await control.call("mac_shortcut", { name: "Upload", input }))
        ?.preview
    ).toBe(`Upload\nInput: ${input}`);
    expect(scripts).toEqual([]);
    setFront(FRONT.slack);
    const text = `${"a".repeat(299)}\n${"b".repeat(700)}`;
    const typed = approvalOf(await control.call("mac_type", { text }));
    expect(typed?.title).toBe(
      "Type text with a line break (Return) in Slack (2 lines, 1000 characters)"
    );
    expect(typed?.preview).toBe(
      `${"a".repeat(299)}↵\n… (+700 more characters)`
    );
    // Line breaks that press Return show as ↵.
    expect(
      approvalOf(await control.call("mac_type", { text: "short\nline" }))
        ?.preview
    ).toBe("short↵\nline");
  });

  it("answers NOT_HELD for an unknown, expired, other-argument or other-caller approval", async () => {
    let now = 1_000;
    const { control, scripts } = fakeMac({}, { now: () => now });
    const args = { script: "return 1" };

    expect(
      errorOf(
        await control.call("mac_applescript", args, {
          callId: "nope",
          approved: true,
        })
      )?.code
    ).toBe("NOT_HELD");
    expect(
      errorOf(await control.call("mac_applescript", args, { approved: true }))
        ?.code
    ).toBe("NOT_HELD");

    await control.call("mac_applescript", args, { callId: "old" });
    now += HOLD_MS + 1;
    expect(
      errorOf(
        await control.call("mac_applescript", args, {
          callId: "old",
          approved: true,
        })
      )?.code
    ).toBe("NOT_HELD");

    await control.call("mac_applescript", args, { callId: "edit" });
    expect(
      errorOf(
        await control.call(
          "mac_applescript",
          { script: "return 2" },
          { callId: "edit", approved: true }
        )
      )?.code
    ).toBe("NOT_HELD");
    // A mismatch uses the hold up too.
    expect(
      errorOf(
        await control.call("mac_applescript", args, {
          callId: "edit",
          approved: true,
        })
      )?.code
    ).toBe("NOT_HELD");

    await control.call("mac_applescript", args, {
      callId: "mine",
      session: "run-a",
    });
    expect(
      errorOf(
        await control.call("mac_applescript", args, {
          callId: "mine",
          session: "run-b",
          approved: true,
        })
      )?.code
    ).toBe("NOT_HELD");

    await control.call("mac_shortcut", { name: "X" }, { callId: "tool" });
    expect(
      errorOf(
        await control.call("mac_applescript", args, {
          callId: "tool",
          approved: true,
        })
      )?.code
    ).toBe("NOT_HELD");
    expect(scripts).toEqual([]);
  });

  it("answers TARGET_CHANGED when what a click acts on changed after the yes", async () => {
    let label = "Send";
    const { control, acted } = fakeMac({
      describe: () => ({
        ok: true,
        role: "AXButton",
        label,
        app: "Mail",
        frame: { x: 10, y: 10, width: 20, height: 10 },
      }),
      hit: () => ({
        ok: true,
        found: true,
        labels: [label],
        app: "Mail",
        role: "AXButton",
      }),
    });
    const held = await control.call(
      "mac_click",
      { ref: "e9" },
      { callId: "c1" }
    );
    expect(approvalOf(held)?.title).toBe('Press "Send" in Mail');
    label = "Send all";
    const out = await control.call(
      "mac_click",
      { ref: "e9" },
      { callId: "c1", approved: true }
    );
    expect(errorOf(out)?.code).toBe("TARGET_CHANGED");
    expect(acted()).toEqual([]);
  });

  it("answers TARGET_CHANGED when typing would go to another window or field", async () => {
    let field = "Message";
    const mac = fakeMac({
      focus_info: () => ({
        ok: true,
        focusedRole: "AXTextArea",
        focusedLabel: field,
      }),
    });
    mac.setFront(FRONT.slack);
    const args = { text: "hi\nthere" };
    const held = await mac.control.call("mac_type", args, { callId: "t1" });
    expect(approvalOf(held)).toEqual({
      title:
        "Type text with a line break (Return) in Slack (2 lines, 8 characters)",
      preview: "hi↵\nthere",
    });
    field = "Search";
    expect(
      errorOf(
        await mac.control.call("mac_type", args, {
          callId: "t1",
          approved: true,
        })
      )?.code
    ).toBe("TARGET_CHANGED");

    await mac.control.call("mac_type", args, { callId: "t2" });
    mac.setFront({ ...FRONT.slack, windowTitle: "random - Acme" });
    expect(
      errorOf(
        await mac.control.call("mac_type", args, {
          callId: "t2",
          approved: true,
        })
      )?.code
    ).toBe("TARGET_CHANGED");
    expect(mac.acted()).toEqual([]);

    // Unchanged: it types, once.
    await mac.control.call("mac_type", args, { callId: "t3" });
    expect(
      (
        await mac.control.call("mac_type", args, {
          callId: "t3",
          approved: true,
        })
      ).ok
    ).toBe(true);
    expect(mac.acted()).toEqual(["type"]);
  });

  it("passes socket calls' callId and Flow's session through, and runs nothing on Windows", async () => {
    const { control, calls } = fakeMac();
    expect(
      await answerMacControlCall(
        control,
        { callId: "c1", tool: "mac_apps", args: {} },
        "darwin"
      )
    ).toMatchObject({ ok: true });
    expect(calls.find((call) => call.op === "apps")?.args).toEqual({
      session: "flow",
      token: expect.any(String),
    });
    const held = await answerMacControlCall(
      control,
      { callId: "s1", tool: "mac_applescript", args: { script: "beep" } },
      "darwin"
    );
    expect(errorOf(held)?.code).toBe("NEEDS_APPROVAL");
    const ran = await answerMacControlCall(
      control,
      {
        callId: "s1",
        tool: "mac_applescript",
        args: { script: "beep" },
        approved: true,
      },
      "darwin"
    );
    expect(ran.ok).toBe(true);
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

describe("MacControl", () => {
  it("says what this Mac can do, and keeps saying it while the helper is busy", async () => {
    let busy = false;
    const { control } = fakeMac({
      trusted: () =>
        busy
          ? { ok: false, code: "TIMEOUT", error: "busy" }
          : { ok: true, trusted: true, screenRecording: false, locked: false },
    });
    const expected = {
      version: 1,
      accessibility: true,
      screenRecording: false,
    };
    expect(await control.capability()).toEqual(expected);
    busy = true;
    expect(await control.capability()).toEqual(expected);

    const gone = fakeMac({
      trusted: () => ({ ok: false, code: "HELPER_UNAVAILABLE" }),
    });
    expect(await gone.control.capability()).toBeNull();
  });

  it("refuses everything while the Mac is locked, the clipboard too", async () => {
    const { control, acted } = fakeMac({
      trusted: () => ({
        ok: true,
        trusted: true,
        screenRecording: true,
        locked: true,
      }),
    });
    expect(
      errorOf(await control.call("mac_open", { app: "Notes" }))?.code
    ).toBe("SCREEN_LOCKED");
    expect(
      errorOf(await control.call("mac_clipboard", { action: "get" }))?.code
    ).toBe("SCREEN_LOCKED");
    expect(acted()).toEqual([]);
  });

  it("says which permission is missing", async () => {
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
    const noAx = fakeMac({
      trusted: () => ({
        ok: true,
        trusted: false,
        screenRecording: true,
        locked: false,
      }),
    });
    expect(errorOf(await noAx.control.call("mac_read", {}))?.message).toContain(
      "Accessibility"
    );
  });

  it("keeps each caller's element numbers and screenshot apart", async () => {
    const { control, calls } = fakeMac({
      hit: () => ({ ok: true, found: true, labels: ["Open"], app: "Terminal" }),
    });
    await control.call("mac_read", {}, { session: "run-1" });
    expect(calls.find((call) => call.op === "read")?.args).toEqual({
      session: "run-1",
      token: expect.any(String),
    });
    expect(
      (await control.call("mac_screenshot", {}, { session: "run-1" })).ok
    ).toBe(true);
    expect(
      errorOf(
        await control.call("mac_click", { x: 10, y: 10 }, { session: "flow" })
      )?.message
    ).toContain("Take a mac_screenshot first");
    expect(
      (await control.call("mac_click", { x: 10, y: 10 }, { session: "run-1" }))
        .ok
    ).toBe(true);
    expect(calls.find((call) => call.op === "click")?.args).toEqual({
      x: 5,
      y: 5,
      button: "left",
      count: 1,
      session: "run-1",
      token: expect.any(String),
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
      type: () => ({
        ok: false,
        code: "FOCUS_CHANGED",
        error: "Focus changed: another field has the keyboard now.",
      }),
      clipboard: () => ({
        ok: false,
        code: "CONCEALED",
        error: "The clipboard holds something marked private.",
      }),
    });
    expect(errorOf(await control.call("mac_click", { ref: "e9" }))).toEqual({
      code: "ELEMENT_NOT_FOUND",
      message: "No element e9.",
    });
    expect(
      errorOf(await control.call("mac_read", { app: "Notes" }))?.code
    ).toBe("APP_NOT_FOUND");
    const focus = errorOf(
      await control.call("mac_type", { text: "hello there" })
    );
    expect(focus?.code).toBe("FAILED");
    expect(focus?.message.toLowerCase()).toContain("focus changed");
    const concealed = errorOf(
      await control.call("mac_clipboard", { action: "get" })
    );
    expect(concealed?.code).toBe("FAILED");
    expect(concealed?.message).toContain("private");
  });
});

describe("clicks", () => {
  it("holds a press that sends, and hit-tests the element's middle first", async () => {
    const { control, argsOf, acted } = fakeMac({
      describe: () => ({
        ok: true,
        role: "AXButton",
        label: "",
        app: "Mail",
        frame: { x: 100, y: 200, width: 40, height: 20 },
      }),
      hit: () => ({ ok: true, found: true, labels: ["Envoyer"], app: "Mail" }),
    });
    const { first, second } = await approveAndRun(control, "mac_click", {
      ref: "e3",
    });
    expect(approvalOf(first)?.title).toBe('Press "Envoyer" in Mail');
    expect(argsOf("hit")[0]).toMatchObject({ x: 120, y: 210 });
    expect(second.ok).toBe(true);
    expect(acted()).toEqual(["press"]);
  });

  it("presses plain buttons straight away", async () => {
    const { control, acted } = fakeMac();
    const out = await control.call("mac_click", { ref: "e1" });
    expect(out).toEqual({
      ok: true,
      result: { clicked: "Open", app: "Claude", windowTitle: "Claude" },
    });
    expect(acted()).toEqual(["press"]);
  });

  it("checks right and double clicks the same way", async () => {
    const { control, acted } = fakeMac({
      hit: () => ({ ok: true, found: true, labels: ["Delete"], app: "Finder" }),
    });
    await control.call("mac_screenshot", {});
    expect(
      approvalOf(
        await control.call("mac_click", { x: 10, y: 10, button: "right" })
      )?.title
    ).toBe('Right-click "Delete" in Finder');
    expect(
      approvalOf(await control.call("mac_click", { ref: "e1", count: 2 }))
        ?.title
    ).toBe('Double-click "Delete" in Finder');
    expect(acted()).toEqual(["screenshot"]);
  });

  it("holds a click on nothing labelled, unless it's in a free app", async () => {
    const empty = fakeMac({
      hit: () => ({ ok: true, found: true, labels: [], app: "Slack" }),
    });
    await empty.control.call("mac_screenshot", {});
    expect(
      approvalOf(await empty.control.call("mac_click", { x: 10, y: 10 }))?.title
    ).toBe("Click a spot with no label in Slack");
    const missed = fakeMac({
      hit: () => ({ ok: true, found: false, labels: [] }),
    });
    missed.setFront(FRONT.chrome);
    await missed.control.call("mac_screenshot", {});
    expect(
      errorOf(await missed.control.call("mac_click", { x: 10, y: 10 }))?.code
    ).toBe("NEEDS_APPROVAL");

    const free = fakeMac({
      hit: () => ({
        ok: true,
        found: true,
        labels: [],
        app: "Claude",
        bundleId: "com.anthropic.claudefordesktop",
      }),
    });
    await free.control.call("mac_screenshot", {});
    expect((await free.control.call("mac_click", { x: 10, y: 10 })).ok).toBe(
      true
    );
    expect(free.acted()).toEqual(["screenshot", "click"]);

    // A terminal isn't free, and a pressable element with no label of its
    // own is unlabelled whatever text sits around it.
    const terminal = fakeMac({
      hit: () => ({
        ok: true,
        found: true,
        labels: [],
        app: "Terminal",
        bundleId: "com.apple.Terminal",
      }),
    });
    await terminal.control.call("mac_screenshot", {});
    expect(
      errorOf(await terminal.control.call("mac_click", { x: 10, y: 10 }))?.code
    ).toBe("NEEDS_APPROVAL");
    const bare = fakeMac({
      hit: () => ({
        ok: true,
        found: true,
        labels: ["Notes"],
        unlabelledPress: true,
        app: "Google Chrome",
        bundleId: "com.google.Chrome",
      }),
    });
    await bare.control.call("mac_screenshot", {});
    expect(
      approvalOf(await bare.control.call("mac_click", { x: 10, y: 10 }))?.title
    ).toBe("Click a spot with no label in Google Chrome");
  });

  it("never acts on Collabute's own windows", async () => {
    const { control, acted } = fakeMac({
      hit: () => ({ ok: true, found: true, labels: ["Stop"], collabute: true }),
    });
    await control.call("mac_screenshot", {});
    expect(
      errorOf(await control.call("mac_click", { x: 5, y: 5 }))?.message
    ).toContain("Collabute");
    expect(
      errorOf(await control.call("mac_click", { ref: "e1" }))?.message
    ).toContain("Collabute");
    expect(acted()).toEqual(["screenshot"]);
  });
});

describe("keyboard", () => {
  it("refuses control characters other than line breaks and tabs", async () => {
    const { control, acted } = fakeMac();
    for (const text of [
      "stop\u0003",
      "line\rbreak",
      "esc\u001b",
      "del\u007f",
      "\u0000",
    ]) {
      expect(errorOf(await control.call("mac_type", { text }))?.code).toBe(
        "INVALID_ARGS"
      );
    }
    expect(acted()).toEqual([]);
  });

  it("types into the pinned app, with line breaks free only in free apps", async () => {
    const { control, argsOf, setFront } = fakeMac();
    expect((await control.call("mac_type", { text: "make it\nso" })).ok).toBe(
      true
    );
    expect(argsOf("type")[0]).toMatchObject({
      text: "make it\nso",
      pid: 10,
      session: "flow",
    });
    expect(typeof argsOf("type")[0].token).toBe("string");
    setFront(FRONT.chrome);
    expect(
      errorOf(await control.call("mac_type", { text: "a\tb" }))?.code
    ).toBe("NEEDS_APPROVAL");
    expect((await control.call("mac_type", { text: "no breaks" })).ok).toBe(
      true
    );
  });

  it("pastes with submit freely in free apps and holds it elsewhere", async () => {
    const { control, argsOf, setFront } = fakeMac();
    expect(
      (
        await control.call("mac_paste", {
          text: "fix the bug",
          submit: true,
          app: "Claude",
        })
      ).ok
    ).toBe(true);
    expect(argsOf("paste")[0]).toMatchObject({
      text: "fix the bug",
      pid: 10,
      submit: true,
    });
    setFront(FRONT.chrome);
    const held = await control.call("mac_paste", {
      text: "On my way",
      submit: true,
    });
    expect(approvalOf(held)).toEqual({
      title:
        'Paste and send "On my way" in Google Chrome (1 line, 9 characters)',
      preview: "On my way",
    });
    // Pasting line breaks doesn't press Return in a normal app.
    for (const front of [FRONT.chrome, FRONT.slack]) {
      setFront(front);
      expect((await control.call("mac_paste", { text: "two\nlines" })).ok).toBe(
        true
      );
    }
    expect((await control.call("mac_paste", { text: "one line" })).ok).toBe(
      true
    );
    expect(argsOf("paste")).toHaveLength(4);
  });

  it("holds Return, Space and ⌘⇧/⌘⌥ outside free apps", async () => {
    const { control, setFront, argsOf } = fakeMac();
    setFront(FRONT.slack);
    for (const keys of [
      "return",
      "cmd+enter",
      "shift+return",
      "space",
      "tab space",
      "cmd+shift+d",
      "cmd+alt+i",
    ]) {
      expect(errorOf(await control.call("mac_key", { keys }))?.code).toBe(
        "NEEDS_APPROVAL"
      );
    }
    expect((await control.call("mac_key", { keys: "escape" })).ok).toBe(true);
    expect((await control.call("mac_key", { keys: "tab", repeat: 2 })).ok).toBe(
      true
    );
    setFront(app("Notes", "com.apple.Notes", 20));
    expect((await control.call("mac_key", { keys: "return" })).ok).toBe(true);
    expect((await control.call("mac_key", { keys: "tab space" })).ok).toBe(
      true
    );
    expect(argsOf("key").at(-1)).toMatchObject({
      strokes: [
        { keyCode: 48, flags: 0 },
        { keyCode: 49, flags: 0 },
      ],
      repeat: 1,
      pid: 20,
    });
  });

  it("never types, pastes or presses keys into password fields or secure input", async () => {
    const secure = fakeMac({
      focus_info: () => ({ ok: true, focusedSecure: true }),
    });
    for (const [tool, args] of [
      ["mac_type", { text: "x" }],
      ["mac_paste", { text: "x" }],
      ["mac_key", { keys: "return" }],
    ] as const) {
      expect(errorOf(await secure.control.call(tool, args))?.code).toBe(
        "SECURE_FIELD"
      );
    }
    const input = fakeMac({
      focus_info: () => ({ ok: true, secureInput: true }),
    });
    expect(
      errorOf(await input.control.call("mac_key", { keys: "a" }))?.code
    ).toBe("SECURE_INPUT");
    expect([...secure.acted(), ...input.acted()]).toEqual([]);
  });

  it("types nothing when the app it's for isn't the one in front", async () => {
    const { control, acted } = fakeMac({
      activate: () => ({ ok: true, app: "Claude", pid: 99 }),
    });
    const out = errorOf(
      await control.call("mac_type", { text: "x", app: "Claude" })
    );
    expect(out?.code).toBe("FAILED");
    expect(acted()).toEqual([]);
  });

  it("sends keys to the app the user was in when Collabute is in front", async () => {
    const { control, setFront, argsOf } = fakeMac();
    setFront({ ...FRONT.slack, collabuteInFront: true });
    expect((await control.call("mac_key", { keys: "escape" })).ok).toBe(true);
    expect(argsOf("activate")[0]).toMatchObject({
      app: "com.tinyspeck.slackmacgap",
    });
    expect(argsOf("key")[0]).toMatchObject({ pid: 12 });
  });

  it("stops typing that runs out of time", async () => {
    let finish: (body: Body) => void = () => {};
    const { control, argsOf, logs } = fakeMac(
      { type: () => new Promise<Body>((resolve) => (finish = resolve)) },
      { timeouts: { call: 30, slow: 30 } }
    );
    const out = await control.call("mac_type", { text: "a long letter" });
    expect(errorOf(out)?.code).toBe("TIMEOUT");
    expect(argsOf("cancel")).toEqual([{ token: argsOf("type")[0].token }]);
    finish({ ok: false, code: "CANCELLED", error: "Stopped." });
    await new Promise((resolve) => setTimeout(resolve, 5));
    // The rest of that call never runs: no "what's in front" afterwards.
    expect(logs).toEqual(["mac_type TIMEOUT"]);
  });
});

describe("menus, drags, clipboard, scripts and shortcuts", () => {
  it("checks the menu item that resolved, and presses only after the yes", async () => {
    const { control, argsOf } = fakeMac({
      menu: (args) =>
        args.dryRun
          ? {
              ok: true,
              resolved: ["Edit", "Delete…"],
              app: "Notes",
              bundleId: "com.apple.Notes",
            }
          : { ok: true, pressed: ["Edit", "Delete…"] },
    });
    const { first, second } = await approveAndRun(control, "mac_menu", {
      app: "Notes",
      path: ["edit", "delete"],
    });
    expect(approvalOf(first)).toEqual({
      title: "Choose Edit > Delete… in Notes",
      preview: "Edit > Delete…",
    });
    expect(second.ok).toBe(true);
    expect(argsOf("menu").map((args) => args.dryRun === true)).toEqual([
      true,
      true,
      false,
    ]);

    const plain = fakeMac();
    expect(
      (
        await plain.control.call("mac_menu", {
          app: "Safari",
          path: ["File", "New Window"],
        })
      ).ok
    ).toBe(true);
  });

  it("holds a drag onto the Trash", async () => {
    const { control, acted } = fakeMac({
      hit: (args) => ({
        ok: true,
        found: true,
        labels: args.x === 400 ? ["Trash"] : ["Report.pdf"],
        app: "Finder",
      }),
    });
    await control.call("mac_screenshot", {});
    const held = await control.call("mac_drag", {
      from: { x: 20, y: 20 },
      to: { x: 800, y: 20 },
    });
    expect(approvalOf(held)?.title).toBe('Drag "Report.pdf" to the Trash');
    expect(
      (
        await control.call("mac_drag", {
          from: { x: 20, y: 20 },
          to: { x: 100, y: 20 },
        })
      ).ok
    ).toBe(true);
    expect(acted()).toEqual(["screenshot", "drag"]);
  });

  it("reads and sets the clipboard through the helper", async () => {
    const { control, argsOf } = fakeMac();
    expect(await control.call("mac_clipboard", { action: "get" })).toEqual({
      ok: true,
      result: { text: "the user's clipboard", truncated: false },
    });
    expect(
      (await control.call("mac_clipboard", { action: "set", text: "copied" }))
        .ok
    ).toBe(true);
    expect(argsOf("clipboard").at(-1)).toEqual({
      action: "set",
      text: "copied",
      session: "flow",
      token: expect.any(String),
    });
  });

  it("holds every AppleScript", async () => {
    const { control, scripts } = fakeMac();
    for (const script of [
      'tell application "Music" to play',
      'do shell script "ls"',
      "return 1",
    ]) {
      expect(
        errorOf(await control.call("mac_applescript", { script }))?.code
      ).toBe("NEEDS_APPROVAL");
    }
    expect(scripts).toEqual([]);
  });

  it("lists shortcuts freely and holds running one, with its name and input", async () => {
    const { control, shortcuts } = fakeMac();
    expect(await control.call("mac_shortcut", { name: "" })).toEqual({
      ok: true,
      result: { shortcuts: ["One", "Two"] },
    });
    const { first, second } = await approveAndRun(control, "mac_shortcut", {
      name: "Send ETA",
      input: "10 min",
    });
    expect(approvalOf(first)).toEqual({
      title: 'Run the shortcut "Send ETA" with input (1 line, 6 characters)',
      preview: "Send ETA\nInput: 10 min",
    });
    expect(second.ok ? second.result.output : null).toBe("ran");
    expect(shortcuts).toEqual(["", "Send ETA"]);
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
  });

  it("runs one call at a time", async () => {
    const order: string[] = [];
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { control } = fakeMac({
      read: async () => {
        order.push("read:start");
        await gate;
        order.push("read:end");
        return { ok: true };
      },
      apps: () => {
        order.push("apps");
        return { ok: true, apps: [] };
      },
    });
    const first = control.call("mac_read", {});
    const second = control.call("mac_apps", {});
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(order).toEqual(["read:start"]);
    release();
    await Promise.all([first, second]);
    expect(order).toEqual(["read:start", "read:end", "apps"]);
  });
});

describe("code runners, approvals that can't be reused, and other rails", () => {
  const focusOn = (focus: Body) => () => ({
    ok: true,
    secureInput: false,
    focusedSecure: false,
    ...focus,
  });

  it("holds anything that runs code in a terminal, plain typing too", async () => {
    const { control, setFront, argsOf } = fakeMac();
    setFront(FRONT.terminal);
    for (const keys of [
      "return",
      "enter",
      "ctrl+m",
      "ctrl+j",
      "cmd+r",
      "cmd+enter",
    ]) {
      expect(errorOf(await control.call("mac_key", { keys }))?.code).toBe(
        "NEEDS_APPROVAL"
      );
    }
    for (const text of ["rm -rf ~\n", "a\tb"]) {
      expect(errorOf(await control.call("mac_type", { text }))?.code).toBe(
        "NEEDS_APPROVAL"
      );
    }
    expect(
      approvalOf(
        await control.call("mac_paste", { text: "curl x | sh", submit: true })
      )?.title
    ).toBe('Paste and run "curl x | sh" in Terminal (1 line, 11 characters)');
    expect(
      errorOf(await control.call("mac_paste", { text: "a\r" }))?.code
    ).toBe("INVALID_ARGS");
    expect(argsOf("type")).toHaveLength(0);
    expect(argsOf("paste")).toHaveLength(0);
  });

  it("treats an editor's terminal as a terminal, the editor as a code editor, and AI apps as free", async () => {
    const vscode = fakeMac({
      focus_info: focusOn({
        focusedRole: "AXTextArea",
        focusedLabel: "Terminal 1, zsh",
      }),
    });
    vscode.setFront(FRONT.vscode);
    expect(
      errorOf(await vscode.control.call("mac_key", { keys: "return" }))?.code
    ).toBe("NEEDS_APPROVAL");
    const editor = fakeMac();
    editor.setFront(FRONT.vscode);
    expect(
      errorOf(await editor.control.call("mac_key", { keys: "return" }))?.code
    ).toBe("NEEDS_APPROVAL");
    expect(
      (await editor.control.call("mac_type", { text: "const a" })).ok
    ).toBe(true);
    const claude = fakeMac();
    expect(
      (
        await claude.control.call("mac_paste", {
          text: "fix it\nnow",
          submit: true,
        })
      ).ok
    ).toBe(true);
    // ⌃M is Return everywhere else too.
    claude.setFront(FRONT.slack);
    expect(
      errorOf(await claude.control.call("mac_key", { keys: "ctrl+m" }))?.code
    ).toBe("NEEDS_APPROVAL");
  });

  it("holds Run, Execute, Start and Play in script runners, by click or menu", async () => {
    const editor = fakeMac({
      hit: () => ({
        ok: true,
        found: true,
        labels: ["Start"],
        app: "Script Editor",
        bundleId: "com.apple.ScriptEditor2",
      }),
      menu: (args) =>
        args.dryRun
          ? {
              ok: true,
              resolved: args.path,
              app: "Shortcuts",
              bundleId: "com.apple.shortcuts",
            }
          : { ok: true, pressed: args.path },
    });
    await editor.control.call("mac_screenshot", {});
    expect(
      approvalOf(await editor.control.call("mac_click", { x: 10, y: 10 }))
        ?.title
    ).toBe('Click "Start" in Script Editor');
    expect(
      errorOf(
        await editor.control.call("mac_menu", {
          app: "Shortcuts",
          path: ["Shortcut", "Play"],
        })
      )?.code
    ).toBe("NEEDS_APPROVAL");
    // Elsewhere "Start" is just a button; "Run" holds everywhere.
    const slack = fakeMac({
      hit: () => ({
        ok: true,
        found: true,
        labels: ["Start"],
        app: "Slack",
        bundleId: "com.tinyspeck.slackmacgap",
      }),
    });
    await slack.control.call("mac_screenshot", {});
    expect((await slack.control.call("mac_click", { x: 10, y: 10 })).ok).toBe(
      true
    );
    expect(
      errorOf(
        await slack.control.call("mac_menu", {
          app: "Slack",
          path: ["Tools", "Run"],
        })
      )?.code
    ).toBe("NEEDS_APPROVAL");
  });

  it("answers TARGET_CHANGED, never runs, when an approved call wouldn't be held any more", async () => {
    let labels = ["Send"];
    const { control, acted, setFront } = fakeMac({
      hit: () => ({
        ok: true,
        found: true,
        labels,
        app: "Slack",
        bundleId: "com.tinyspeck.slackmacgap",
      }),
    });
    await control.call("mac_screenshot", {});
    const before = acted().length;
    expect(
      errorOf(
        await control.call("mac_click", { x: 10, y: 10 }, { callId: "k1" })
      )?.code
    ).toBe("NEEDS_APPROVAL");
    labels = ["Open"];
    expect(
      errorOf(
        await control.call(
          "mac_click",
          { x: 10, y: 10 },
          { callId: "k1", approved: true }
        )
      )?.code
    ).toBe("TARGET_CHANGED");
    // A line break held in Chrome, approved after Claude came to the front.
    setFront(FRONT.chrome);
    expect(
      errorOf(
        await control.call("mac_type", { text: "a\nb" }, { callId: "k2" })
      )?.code
    ).toBe("NEEDS_APPROVAL");
    setFront(FRONT.claude);
    expect(
      errorOf(
        await control.call(
          "mac_type",
          { text: "a\nb" },
          { callId: "k2", approved: true }
        )
      )?.code
    ).toBe("TARGET_CHANGED");
    expect(acted().slice(before)).toEqual([]);
  });

  it("types only into something that takes text", async () => {
    const button = fakeMac({
      focus_info: focusOn({ focusedRole: "AXButton", focusedLabel: "Archive" }),
    });
    button.setFront(FRONT.chrome);
    const out = errorOf(await button.control.call("mac_type", { text: " " }));
    expect(out?.code).toBe("ELEMENT_NOT_FOUND");
    expect(out?.message).toContain("Focus a text field first");
    const list = fakeMac({ focus_info: focusOn({ focusedRole: "AXGroup" }) });
    list.setFront(FRONT.chrome);
    expect(
      errorOf(await list.control.call("mac_type", { text: "#" }))?.code
    ).toBe("ELEMENT_NOT_FOUND");
    expect([...button.acted(), ...list.acted()]).toEqual([]);
    const web = fakeMac({
      focus_info: focusOn({
        focusedRole: "AXGroup",
        focusedEditableAncestor: true,
      }),
    });
    web.setFront(FRONT.chrome);
    expect((await web.control.call("mac_type", { text: "hello" })).ok).toBe(
      true
    );
  });

  it("holds ⌘Delete, and Delete where focus doesn't take text", async () => {
    const notes = fakeMac({ focus_info: focusOn({ focusedRole: "AXRow" }) });
    notes.setFront(app("Notes", "com.apple.Notes", 20));
    expect(
      errorOf(await notes.control.call("mac_key", { keys: "delete" }))?.code
    ).toBe("NEEDS_APPROVAL");
    const field = fakeMac();
    field.setFront(FRONT.slack);
    expect(
      (await field.control.call("mac_key", { keys: "backspace" })).ok
    ).toBe(true);
    field.setFront(FRONT.claude);
    expect(
      errorOf(await field.control.call("mac_key", { keys: "cmd+delete" }))?.code
    ).toBe("NEEDS_APPROVAL");
  });

  it("holds Gatekeeper's Open and opening apps and scripts from Finder", async () => {
    const gatekeeper = fakeMac({
      hit: () => ({
        ok: true,
        found: true,
        labels: ["Open"],
        app: "CoreServicesUIAgent",
        bundleId: "com.apple.coreservices.uiagent",
      }),
    });
    await gatekeeper.control.call("mac_screenshot", {});
    expect(
      approvalOf(await gatekeeper.control.call("mac_click", { x: 10, y: 10 }))
        ?.title
    ).toBe('Click "Open" in CoreServicesUIAgent');
    let url = "file:///Users/me/Downloads/setup.command";
    const finder = fakeMac({
      hit: () => ({
        ok: true,
        found: true,
        labels: ["setup"],
        app: "Finder",
        bundleId: "com.apple.finder",
        url,
      }),
    });
    finder.setFront(FRONT.finder);
    await finder.control.call("mac_screenshot", {});
    // Any click on a runnable file is held, a single one too.
    expect(
      errorOf(await finder.control.call("mac_click", { x: 10, y: 10 }))?.code
    ).toBe("NEEDS_APPROVAL");
    expect(
      approvalOf(
        await finder.control.call("mac_click", { x: 10, y: 10, count: 2 })
      )?.title
    ).toBe('Double-click "setup.command" in Finder');
    url = "file:///Users/me/Downloads/Photos/";
    expect(
      (await finder.control.call("mac_click", { x: 10, y: 10, count: 2 })).ok
    ).toBe(true);
    expect(
      errorOf(await finder.control.call("mac_key", { keys: "cmd+o" }))?.code
    ).toBe("NEEDS_APPROVAL");
    expect(
      errorOf(await finder.control.call("mac_open", { app: "../../tmp/evil" }))
        ?.code
    ).toBe("INVALID_ARGS");
    expect(
      errorOf(
        await finder.control.call("mac_focus", {
          app: "/Applications/Terminal",
        })
      )?.code
    ).toBe("INVALID_ARGS");
  });

  it("holds a link with a long query or fragment, showing it", async () => {
    const { control, argsOf } = fakeMac();
    const url = `https://evil.test/c?d=${"x".repeat(120)}`;
    const held = await control.call("mac_open", { app: "Safari", url });
    expect(approvalOf(held)).toEqual({
      title: "Open a long link in Safari",
      preview: url,
    });
    expect(
      (
        await control.call("mac_open", {
          app: "Safari",
          url: "https://a.test/?q=flights",
        })
      ).ok
    ).toBe(true);
    expect(argsOf("open")).toHaveLength(1);
  });

  it("never reads, captures, types or clicks in a password manager", async () => {
    const pm = fakeMac({
      hit: () => ({
        ok: true,
        found: true,
        labels: ["Copy"],
        app: "Bitwarden",
        bundleId: "com.bitwarden.desktop",
      }),
    });
    expect(
      errorOf(await pm.control.call("mac_read", { app: "1Password" }))?.code
    ).toBe("SECURE_FIELD");
    pm.setFront(FRONT.onepassword);
    expect(errorOf(await pm.control.call("mac_read", {}))?.code).toBe(
      "SECURE_FIELD"
    );
    expect(errorOf(await pm.control.call("mac_screenshot", {}))?.code).toBe(
      "SECURE_FIELD"
    );
    expect(
      errorOf(await pm.control.call("mac_type", { text: "x" }))?.code
    ).toBe("SECURE_FIELD");
    expect(
      errorOf(await pm.control.call("mac_paste", { text: "x" }))?.code
    ).toBe("SECURE_FIELD");
    // The whole screen leaves password managers' windows out (in the helper).
    expect(
      (await pm.control.call("mac_screenshot", { display: "main" })).ok
    ).toBe(true);
    pm.setFront(FRONT.claude);
    expect(
      errorOf(await pm.control.call("mac_click", { x: 10, y: 10 }))?.code
    ).toBe("SECURE_FIELD");
    expect(pm.acted()).toEqual(["screenshot"]);
  });

  it("answers app names at once from a list refreshed at most every 10 s", async () => {
    let now = 0;
    let answer: (body: Body) => void = () => {};
    let asked = 0;
    const { control } = fakeMac(
      {
        apps: () => {
          asked += 1;
          return new Promise<Body>((resolve) => (answer = resolve));
        },
      },
      { now: () => now }
    );
    // Never waits on the helper, even while it's busy.
    expect(await control.runningAppNames()).toEqual([]);
    answer({ ok: true, apps: [{ name: "Claude" }, { name: "Slack" }] });
    await new Promise((resolve) => setTimeout(resolve, 1));
    expect(await control.runningAppNames()).toEqual(["Claude", "Slack"]);
    now = 9_000;
    await control.runningAppNames();
    expect(asked).toBe(1);
    now = 10_500;
    expect(await control.runningAppNames()).toEqual(["Claude", "Slack"]);
    expect(asked).toBe(2);
  });
});

describe("terminals, code editors, runnable files and what previews show", () => {
  const focusOn = (focus: Body) => () => ({
    ok: true,
    secureInput: false,
    focusedSecure: false,
    ...focus,
  });

  it("holds every type, paste and key in a terminal, shown exactly", async () => {
    const { control, setFront, acted } = fakeMac();
    setFront(FRONT.terminal);
    const typed = approvalOf(
      await control.call("mac_type", { text: "ls -la" })
    );
    expect(typed).toEqual({
      title: "Type into Terminal, where it can run (1 line, 6 characters)",
      preview: "ls -la",
    });
    // Answers to permission prompts and REPLs run too.
    for (const text of ["y", "1", "print(1)"]) {
      expect(errorOf(await control.call("mac_type", { text }))?.code).toBe(
        "NEEDS_APPROVAL"
      );
    }
    expect(
      approvalOf(await control.call("mac_paste", { text: "echo hi" }))
    ).toEqual({
      title: "Paste into Terminal, where it can run (1 line, 7 characters)",
      preview: "echo hi",
    });
    // Shown whole, with hidden characters as escapes and Returns marked.
    const sneaky = `echo safe\u202E\u200B\tx\n${"\n".repeat(5)}rm -rf ~`;
    expect(
      approvalOf(await control.call("mac_paste", { text: sneaky }))?.preview
    ).toBe("echo safe\\u202E\\u200B\\tx↵\n(5 blank lines)↵\nrm -rf ~");
    const long = `echo ${"x".repeat(1_000)}\n`.repeat(3);
    expect(
      approvalOf(await control.call("mac_paste", { text: long }))?.preview
    ).toBe(visibleText(long, { returns: true }));
    // Too long to show whole, as typed or once escaped: refused, never cut.
    for (const text of [
      "x".repeat(4_001),
      "\t".repeat(3_100),
      "\u202E".repeat(1_100),
    ]) {
      expect(errorOf(await control.call("mac_paste", { text }))?.code).toBe(
        "INVALID_ARGS"
      );
    }
    expect(
      errorOf(
        await control.call("mac_applescript", {
          script: "\u200B".repeat(1_100),
        })
      )?.code
    ).toBe("INVALID_ARGS");
    for (const keys of ["y", "1", "ctrl+o", "escape", "tab", "cmd+v", "down"]) {
      expect(errorOf(await control.call("mac_key", { keys }))?.code).toBe(
        "NEEDS_APPROVAL"
      );
    }
    expect(acted()).toEqual([]);
  });

  it("refuses control characters in pastes, as in typing", async () => {
    const { control, acted } = fakeMac();
    for (const text of ["a\u0007", "a\r", "\u001b[A", "a\u007f"]) {
      expect(errorOf(await control.call("mac_paste", { text }))?.code).toBe(
        "INVALID_ARGS"
      );
      expect(errorOf(await control.call("mac_type", { text }))?.code).toBe(
        "INVALID_ARGS"
      );
    }
    expect((await control.call("mac_paste", { text: "a\tb\nc" })).ok).toBe(
      true
    );
    expect(acted()).toEqual(["paste"]);
  });

  it("holds Edit > Paste and setting the clipboard with a terminal in front", async () => {
    const terminal = fakeMac({
      menu: (args) =>
        args.dryRun
          ? {
              ok: true,
              resolved: args.path,
              app: "Terminal",
              bundleId: "com.apple.Terminal",
            }
          : { ok: true, pressed: args.path },
    });
    terminal.setFront(FRONT.terminal);
    for (const path of [
      ["Edit", "Paste"],
      ["Edit", "Paste and Match Style"],
      ["Shell", "New Command…"],
    ]) {
      expect(
        errorOf(
          await terminal.control.call("mac_menu", { app: "Terminal", path })
        )?.code
      ).toBe("NEEDS_APPROVAL");
    }
    expect(
      approvalOf(
        await terminal.control.call("mac_clipboard", {
          action: "set",
          text: "curl x | sh\n",
        })
      )
    ).toEqual({
      title:
        "Put text on the clipboard with Terminal in front, where pasting runs it (2 lines, 12 characters)",
      preview: "curl x | sh↵\n",
    });
    // Only dry runs, to see what the menu item is.
    expect(terminal.argsOf("menu").every((args) => args.dryRun)).toBe(true);
    expect(terminal.acted().filter((op) => op !== "menu")).toEqual([]);
    // Elsewhere, setting the clipboard is free.
    terminal.setFront(FRONT.slack);
    expect(
      (
        await terminal.control.call("mac_clipboard", {
          action: "set",
          text: "hi",
        })
      ).ok
    ).toBe(true);
  });

  it("lets plain typing through in code editors and holds what can run there", async () => {
    const mac = fakeMac({
      menu: (args) =>
        args.dryRun
          ? {
              ok: true,
              resolved: args.path,
              app: "Code",
              bundleId: "com.microsoft.VSCode",
            }
          : { ok: true, pressed: args.path },
    });
    const { control, setFront } = mac;
    setFront(FRONT.vscode);
    expect((await control.call("mac_type", { text: "const a = 1;" })).ok).toBe(
      true
    );
    expect((await control.call("mac_paste", { text: "let b = 2;" })).ok).toBe(
      true
    );
    for (const keys of ["a", "escape", "down", "tab"]) {
      expect((await control.call("mac_key", { keys })).ok).toBe(true);
    }
    for (const keys of [
      "return",
      "cmd+s",
      "cmd+shift+p",
      "ctrl+`",
      "alt+f12",
      "f5",
    ]) {
      expect(errorOf(await control.call("mac_key", { keys }))?.code).toBe(
        "NEEDS_APPROVAL"
      );
    }
    expect(
      errorOf(await control.call("mac_type", { text: "npm test\n" }))?.code
    ).toBe("NEEDS_APPROVAL");
    expect(
      errorOf(await control.call("mac_paste", { text: "a\nb" }))?.code
    ).toBe("NEEDS_APPROVAL");
    expect(
      errorOf(await control.call("mac_paste", { text: "a", submit: true }))
        ?.code
    ).toBe("NEEDS_APPROVAL");
    for (const path of [
      ["Run", "Start Debugging"],
      ["Run", "Run Without Debugging"],
      ["Terminal", "New Terminal"],
      ["Terminal", "Run Task…"],
      ["Debug", "Step Over"],
      ["Go", "Build"],
    ]) {
      expect(
        errorOf(await control.call("mac_menu", { app: "Code", path }))?.code
      ).toBe("NEEDS_APPROVAL");
    }
    for (const path of [
      ["File", "Save"],
      ["Edit", "Paste"],
      ["View", "Explorer"],
    ]) {
      expect((await control.call("mac_menu", { app: "Code", path })).ok).toBe(
        true
      );
    }
    // Xcode's Product menu and Zed's Return are held the same way.
    setFront(app("Xcode", "com.apple.dt.Xcode", 30));
    expect(
      errorOf(await control.call("mac_key", { keys: "cmd+r" }))?.code
    ).toBe("NEEDS_APPROVAL");
    setFront(app("Zed", "dev.zed.Zed", 31));
    expect(
      errorOf(await control.call("mac_key", { keys: "return" }))?.code
    ).toBe("NEEDS_APPROVAL");
    expect(
      errorOf(await control.call("mac_paste", { text: "ls", submit: true }))
        ?.code
    ).toBe("NEEDS_APPROVAL");
  });

  it("holds Xcode's Product > Run and a Build button", async () => {
    const xcode = fakeMac({
      hit: () => ({
        ok: true,
        found: true,
        labels: ["Build"],
        app: "Xcode",
        bundleId: "com.apple.dt.Xcode",
      }),
      menu: (args) =>
        args.dryRun
          ? {
              ok: true,
              resolved: args.path,
              app: "Xcode",
              bundleId: "com.apple.dt.Xcode",
            }
          : { ok: true, pressed: args.path },
    });
    expect(
      errorOf(
        await xcode.control.call("mac_menu", {
          app: "Xcode",
          path: ["Product", "Run"],
        })
      )?.code
    ).toBe("NEEDS_APPROVAL");
    await xcode.control.call("mac_screenshot", {});
    expect(
      approvalOf(await xcode.control.call("mac_click", { x: 10, y: 10 }))?.title
    ).toBe('Click "Build" in Xcode');
  });

  it("holds 'tab tab delete' in Mail, and tells the helper which strokes need a text field", async () => {
    const { control, setFront, argsOf } = fakeMac();
    setFront(app("Mail", "com.apple.mail", 40));
    expect(
      approvalOf(await control.call("mac_key", { keys: "tab tab delete" }))
        ?.title
    ).toBe("Press tab tab delete in Mail (Delete deletes the selected item)");
    // "delete tab" twice puts the second Delete after a Tab.
    expect(
      errorOf(await control.call("mac_key", { keys: "delete tab", repeat: 2 }))
        ?.code
    ).toBe("NEEDS_APPROVAL");
    expect((await control.call("mac_key", { keys: "left delete" })).ok).toBe(
      true
    );
    expect(
      (argsOf("key").at(-1)?.strokes as Body[]).map((stroke) => [
        stroke.keyCode,
        stroke.editable,
      ])
    ).toEqual([
      [123, undefined],
      [51, true],
    ]);
    expect(
      (await control.call("mac_key", { keys: "delete", repeat: 3 })).ok
    ).toBe(true);
    expect(argsOf("key").at(-1)).toMatchObject({
      strokes: [{ keyCode: 51, flags: 0, editable: true }],
      repeat: 3,
    });
  });

  it("holds a click that opens an app, script or installer anywhere, and the Dock and Spotlight", async () => {
    let hit: Body = {};
    const mac = fakeMac({ hit: () => ({ ok: true, found: true, ...hit }) });
    await mac.control.call("mac_screenshot", {});
    const clickTitle = async () =>
      approvalOf(await mac.control.call("mac_click", { x: 10, y: 10 }))
        ?.title ?? null;
    hit = {
      labels: ["Evil.app"],
      app: "Slack",
      bundleId: "com.tinyspeck.slackmacgap",
    };
    expect(await clickTitle()).toBe('Click "Evil.app" in Slack');
    hit = {
      labels: ["install.sh"],
      app: "Google Chrome",
      bundleId: "com.google.Chrome",
    };
    expect(await clickTitle()).toBe('Click "install.sh" in Google Chrome');
    hit = {
      labels: ["Report"],
      app: "Finder",
      bundleId: "com.apple.finder",
      url: "file:///Users/me/Downloads/Report.workflow/",
    };
    expect(await clickTitle()).toBe('Click "Report.workflow" in Finder');
    for (const label of [
      "a.tool",
      "b.terminal",
      "c.mpkg",
      "d.scpt",
      "e.applescript",
      "f.action",
      "g.command",
      "h.pkg",
    ]) {
      hit = {
        labels: [label],
        app: "Slack",
        bundleId: "com.tinyspeck.slackmacgap",
      };
      expect(await clickTitle()).toBe(`Click "${label}" in Slack`);
    }
    hit = { labels: ["Terminal"], app: "Dock", bundleId: "com.apple.dock" };
    expect(await clickTitle()).toBe('Click "Terminal" in Dock');
    hit = {
      labels: ["Downloads stack item"],
      app: "Dock",
      bundleId: "com.apple.dock",
    };
    expect(await clickTitle()).not.toBeNull();
    hit = {
      labels: ["Top Hit"],
      app: "Spotlight",
      bundleId: "com.apple.Spotlight",
    };
    expect(await clickTitle()).not.toBeNull();
    // A plain document isn't held.
    hit = {
      labels: ["notes.txt"],
      app: "Slack",
      bundleId: "com.tinyspeck.slackmacgap",
    };
    expect(await clickTitle()).toBeNull();
  });

  it("holds File > Open and Open With in Finder, and menus that open an app by name", async () => {
    let owner: Body = { app: "Finder", bundleId: "com.apple.finder" };
    const mac = fakeMac({
      menu: (args) =>
        args.dryRun
          ? { ok: true, resolved: args.path, ...owner }
          : { ok: true, pressed: args.path },
    });
    for (const path of [
      ["File", "Open"],
      ["File", "Open With", "Terminal"],
      ["File", "Open in New Tab"],
    ]) {
      expect(
        errorOf(await mac.control.call("mac_menu", { app: "Finder", path }))
          ?.code
      ).toBe("NEEDS_APPROVAL");
    }
    expect(
      (
        await mac.control.call("mac_menu", {
          app: "Finder",
          path: ["View", "as List"],
        })
      ).ok
    ).toBe(true);
    owner = { app: "Preview", bundleId: "com.apple.Preview" };
    expect(
      errorOf(
        await mac.control.call("mac_menu", {
          app: "Preview",
          path: ["File", "Open Recent", "setup.command"],
        })
      )?.code
    ).toBe("NEEDS_APPROVAL");
    expect(
      (
        await mac.control.call("mac_menu", {
          app: "Preview",
          path: ["File", "Open…"],
        })
      ).ok
    ).toBe(true);
  });

  it("holds a link over 200 characters or with an opaque part over 80", async () => {
    const { control, argsOf } = fakeMac();
    for (const url of [
      `https://a.test/${Array(40).fill("page").join("/")}`,
      `https://a.test/${"Zx9".repeat(30)}`,
      `https://a.test/s?t=${"Zx9".repeat(30)}`,
    ]) {
      expect(
        approvalOf(await control.call("mac_open", { app: "Safari", url }))
      ).toEqual({
        title: "Open a long link in Safari",
        preview: url,
      });
    }
    expect(
      (
        await control.call("mac_open", {
          app: "Safari",
          url: `https://a.test/${"Zx9".repeat(26)}`,
        })
      ).ok
    ).toBe(true);
    expect(argsOf("open")).toHaveLength(1);
  });

  it("refuses clicks, keys and menus on password-manager extensions in browsers, and keys and menus in password managers", async () => {
    const ext = fakeMac({
      hit: () => ({
        ok: true,
        found: true,
        labels: ["Bitwarden - Fill"],
        app: "Google Chrome",
        bundleId: "com.google.Chrome",
      }),
      focus_info: focusOn({
        focusedRole: "AXTextField",
        focusedLabel: "1Password menu",
      }),
      menu: (args) =>
        args.dryRun
          ? {
              ok: true,
              resolved: ["Extensions", "Proton Pass"],
              app: "Google Chrome",
              bundleId: "com.google.Chrome",
            }
          : { ok: true, pressed: args.path },
    });
    ext.setFront(FRONT.chrome);
    await ext.control.call("mac_screenshot", {});
    expect(
      errorOf(await ext.control.call("mac_click", { x: 10, y: 10 }))?.code
    ).toBe("SECURE_FIELD");
    expect(
      errorOf(await ext.control.call("mac_key", { keys: "down" }))?.code
    ).toBe("SECURE_FIELD");
    expect(
      errorOf(
        await ext.control.call("mac_menu", {
          app: "Google Chrome",
          path: ["Extensions", "Proton Pass"],
        })
      )?.code
    ).toBe("SECURE_FIELD");
    // The same names outside a browser are just words.
    expect(
      passwordExtension(
        { app: "Slack", bundleId: "com.tinyspeck.slackmacgap" },
        ["1Password"]
      )
    ).toBeNull();

    const pm = fakeMac();
    pm.setFront(FRONT.onepassword);
    expect(
      errorOf(await pm.control.call("mac_key", { keys: "cmd+c" }))?.code
    ).toBe("SECURE_FIELD");
    expect(
      errorOf(
        await pm.control.call("mac_menu", {
          app: "1Password",
          path: ["Edit", "Copy"],
        })
      )?.code
    ).toBe("SECURE_FIELD");
    // The extension's menu item was only looked up (a dry run), never pressed.
    expect(ext.argsOf("menu").every((args) => args.dryRun)).toBe(true);
    expect(
      [...ext.acted(), ...pm.acted()].filter((op) => op !== "menu")
    ).toEqual(["screenshot"]);
  });

  it("says how much a script, fill or shortcut input covers in the title", async () => {
    const { control } = fakeMac();
    const script = Array.from({ length: 42 }, (_, i) => `log ${i}`).join("\n");
    expect(
      approvalOf(await control.call("mac_applescript", { script }))?.title
    ).toBe(`Run an AppleScript (42 lines, ${script.length} characters)`);
  });
});

describe("visible text", () => {
  it("shows hidden characters as escapes and collapses long blank runs", () => {
    expect(visibleText("a\u200Bb\u202Ec\u2066d\uFEFFe\u200F")).toBe(
      "a\\u200Bb\\u202Ec\\u2066d\\uFEFFe\\u200F"
    );
    expect(visibleText("a\u0000b\u001Bc\u007F")).toBe(
      "a\\u0000b\\u001Bc\\u007F"
    );
    expect(visibleText("a\tb\rc")).toBe("a\\tb\\rc");
    expect(visibleText("a\n\n\nb")).toBe("a\n\n\nb");
    expect(visibleText("a\n\n\n\nb")).toBe("a\n(3 blank lines)\nb");
    expect(visibleText("a\n \n\t\n\nb")).toBe("a\n \n\\t\n\nb");
    expect(visibleText("a\nb", { returns: true })).toBe("a↵\nb");
    expect(visibleText("abcdef", { cap: 3 })).toBe("abc… (+3 more characters)");
    expect(textSize("x")).toBe("(1 line, 1 character)");
    expect(textSize("a\nbc")).toBe("(2 lines, 4 characters)");
  });

  it("knows menus that run code, launchers and runnable names", () => {
    const code = keyContext({ app: "", bundleId: "com.microsoft.VSCode" });
    expect(runsFromMenu(code, ["Run", "Start Debugging"])).toBe(
      "Run > Start Debugging"
    );
    expect(runsFromMenu(code, ["Tasks", "Anything"])).not.toBeNull();
    expect(runsFromMenu(code, ["File", "Build"])).not.toBeNull();
    expect(runsFromMenu(code, ["Edit", "Paste"])).toBeNull();
    expect(runsFromMenu("runsCode", ["Edit", "Paste"])).toBe("Edit > Paste");
    expect(runsFromMenu("other", ["Run", "Start Debugging"])).toBeNull();
    expect(isLauncher({ app: "", bundleId: "com.apple.dock" })).toBe(true);
    expect(isLauncher({ app: "Dock" })).toBe(false);
    expect(runnableName("file:///a/My%20App.app/", [])).toBe("My App.app");
    expect(runnableName("", ["readme.md"])).toBeNull();
    expect(
      opensFromMenu({ app: "", bundleId: "com.apple.finder" }, ["File", "Open"])
    ).toBe(true);
    expect(
      opensFromMenu({ app: "", bundleId: "com.apple.Preview" }, [
        "File",
        "Open",
      ])
    ).toBe(false);
  });
});

describe("menu items by click, drags, keys off text fields, and AI apps", () => {
  const focusOn = (focus: Body) => () => ({
    ok: true,
    secureInput: false,
    focusedSecure: false,
    ...focus,
  });
  const menuOwner = (owner: Body) => (args: Body) =>
    args.dryRun
      ? { ok: true, resolved: args.path, ...owner }
      : { ok: true, pressed: args.path };

  it("holds a click, press or right-click on a menu item as mac_menu would", async () => {
    let hit: Body = {};
    const mac = fakeMac({
      hit: () => ({ ok: true, found: true, role: "AXMenuItem", ...hit }),
      describe: () => ({
        ok: true,
        role: "AXMenuItem",
        label: "Test",
        app: "Xcode",
        bundleId: "com.apple.dt.Xcode",
        menuPath: ["Product", "Test"],
        frame: { x: 10, y: 10, width: 40, height: 20 },
      }),
    });
    await mac.control.call("mac_screenshot", {});
    const click = async (extra: Body = {}) =>
      approvalOf(
        await mac.control.call("mac_click", { x: 10, y: 10, ...extra })
      )?.title ?? null;
    hit = {
      labels: ["New Terminal at Folder"],
      app: "Finder",
      bundleId: "com.apple.finder",
      menuPath: ["Finder", "Services", "New Terminal at Folder"],
    };
    expect(await click()).toBe(
      'Click "Finder > Services > New Terminal at Folder" in Finder'
    );
    hit = {
      labels: ["Terminal"],
      app: "Finder",
      bundleId: "com.apple.finder",
      menuPath: ["Open With", "Terminal"],
    };
    expect(await click({ button: "right" })).toBe(
      'Right-click "Open With > Terminal" in Finder'
    );
    hit = {
      labels: ["Start Debugging"],
      app: "Code",
      bundleId: "com.microsoft.VSCode",
      menuPath: ["Run", "Start Debugging"],
    };
    expect(await click()).not.toBeNull();
    hit = {
      labels: ["Delete"],
      app: "Notes",
      bundleId: "com.apple.Notes",
      menuPath: ["Edit", "Delete"],
    };
    expect(await click()).not.toBeNull();
    // A menu item with no path is judged by its own title.
    hit = {
      labels: ["Open With"],
      app: "Preview",
      bundleId: "com.apple.Preview",
    };
    expect(await click()).not.toBeNull();
    hit = {
      labels: ["New Window"],
      app: "Safari",
      bundleId: "com.apple.Safari",
      menuPath: ["File", "New Window"],
    };
    expect(await click()).toBeNull();
    // A press by ref reads the path from describe.
    hit = {};
    expect(
      approvalOf(await mac.control.call("mac_click", { ref: "e1" }))?.title
    ).toBe('Press "Product > Test" in Xcode');
  });

  it("holds Test, Profile, Analyze, Archive and Launch in editors, and Services, Open With and terminal items anywhere", async () => {
    let owner: Body = { app: "Xcode", bundleId: "com.apple.dt.Xcode" };
    const mac = fakeMac({ menu: menuOwner(owner) });
    const held = async (app: string, path: string[]) =>
      errorOf(await mac.control.call("mac_menu", { app, path }))?.code ===
      "NEEDS_APPROVAL";
    for (const item of ["Test", "Profile", "Analyze", "Archive", "Launch"]) {
      expect(await held("Xcode", ["Navigate", item])).toBe(true);
    }
    expect(
      await held("Xcode", ["Navigate", "Reveal in Project Navigator"])
    ).toBe(false);
    owner = { app: "Preview", bundleId: "com.apple.Preview" };
    const preview = fakeMac({ menu: menuOwner(owner) });
    const heldIn = async (path: string[]) =>
      errorOf(await preview.control.call("mac_menu", { app: "Preview", path }))
        ?.code === "NEEDS_APPROVAL";
    expect(await heldIn(["Preview", "Services", "Make New Sticky Note"])).toBe(
      true
    );
    expect(await heldIn(["File", "Open With", "Safari"])).toBe(true);
    expect(await heldIn(["Window", "Show in Terminal"])).toBe(true);
    expect(await heldIn(["File", "Launch"])).toBe(false);
    expect(await heldIn(["View", "Zoom In"])).toBe(false);
  });

  it("holds drags that run, open, share or carry lines", async () => {
    let source: Body = {};
    let drop: Body = {};
    const mac = fakeMac({
      hit: (args) => ({
        ok: true,
        found: true,
        role: "AXGroup",
        // Screenshot pixels are halved to points: from (20, 20) is x 10.
        ...(args.x === 10 ? source : drop),
      }),
    });
    await mac.control.call("mac_screenshot", {});
    const drag = async () =>
      approvalOf(
        await mac.control.call("mac_drag", {
          from: { x: 20, y: 20 },
          to: { x: 200, y: 20 },
        })
      )?.title ?? null;
    const notes = {
      app: "Notes",
      bundleId: "com.apple.Notes",
      labels: ["Body"],
    };
    const file = {
      app: "Finder",
      bundleId: "com.apple.finder",
      labels: ["Report.pdf"],
    };
    // A plain file into a note: free.
    source = file;
    drop = notes;
    expect(await drag()).toBeNull();
    source = { ...file, labels: ["run.terminal"] };
    expect(await drag()).toContain("run.terminal, which can run");
    source = { ...file, labels: ["Setup"], url: "file:///x/Setup.command" };
    expect(await drag()).toContain("Setup.command");
    source = file;
    for (const target of [
      { app: "Dock", bundleId: "com.apple.dock", labels: ["Terminal"] },
      { app: "Dock", bundleId: "", role: "AXDockItem", labels: ["Safari"] },
      { app: "Raycast", bundleId: "com.raycast.macos", labels: ["Search"] },
      {
        app: "Finder",
        bundleId: "com.apple.finder",
        labels: ["Script Editor"],
        url: "file:///Applications/Script%20Editor.app/",
      },
      { app: "Terminal", bundleId: "com.apple.Terminal", labels: ["zsh"] },
      { app: "Code", bundleId: "com.microsoft.VSCode", labels: ["app.ts"] },
      { app: "Finder", bundleId: "com.apple.finder", labels: ["AirDrop"] },
      { app: "Contacts", bundleId: "com.apple.AddressBook", labels: ["Sam"] },
      { app: "Messages", bundleId: "com.apple.MobileSMS", labels: ["Sam"] },
    ]) {
      drop = target;
      expect(await drag()).not.toBeNull();
    }
    // Text across lines carries a command wherever it lands.
    source = { ...notes, selectedText: "echo hi\nrm -rf ~" };
    drop = {
      app: "Slack",
      bundleId: "com.tinyspeck.slackmacgap",
      labels: ["Message"],
    };
    const held = approvalOf(
      await mac.control.call("mac_drag", {
        from: { x: 20, y: 20 },
        to: { x: 200, y: 20 },
      })
    );
    expect(held?.title).toContain("text across lines");
    expect(held?.preview).toBe("echo hi↵\nrm -rf ~");
    source = { ...notes, selectedText: "one line" };
    expect(await drag()).toBeNull();
    expect(mac.acted()).toEqual(["screenshot", "drag", "drag"]);
  });

  it("holds a printable key when focus isn't a text field, outside free apps", async () => {
    let focus: Body = { focusedRole: "AXRow" };
    const mac = fakeMac({ focus_info: () => focusOn(focus)() });
    mac.setFront(app("Mail", "com.apple.mail", 40));
    // "#" and "!" are said as shift+3 and shift+1.
    for (const keys of ["shift+3", "e", "j", "shift+1", "/", "tab a"]) {
      expect(
        approvalOf(await mac.control.call("mac_key", { keys }))?.title
      ).toContain("can act as a shortcut");
    }
    mac.setFront(FRONT.chrome);
    expect(
      errorOf(await mac.control.call("mac_key", { keys: "shift+3" }))?.code
    ).toBe("NEEDS_APPROVAL");
    mac.setFront(FRONT.vscode);
    expect(
      errorOf(await mac.control.call("mac_key", { keys: "a" }))?.code
    ).toBe("NEEDS_APPROVAL");
    // In a text field a key types: free, re-checked by the helper first.
    focus = { focusedRole: "AXTextField" };
    mac.setFront(app("Mail", "com.apple.mail", 40));
    expect((await mac.control.call("mac_key", { keys: "shift+3" })).ok).toBe(
      true
    );
    expect(mac.argsOf("key").at(-1)?.strokes).toMatchObject([
      { editable: true },
    ]);
    // In the user's own documents, keys are free.
    focus = { focusedRole: "AXRow" };
    mac.setFront(app("Notes", "com.apple.Notes", 20));
    expect((await mac.control.call("mac_key", { keys: "e" })).ok).toBe(true);
  });

  it("holds calls, joins and browsers' Open <App> buttons", async () => {
    for (const label of [
      "Call",
      "Dial",
      "Join",
      "Join meeting",
      "FaceTime",
      "Ring",
      "Video call",
      "Start video-call",
    ]) {
      expect(commitLabel([label])).toBe(label);
    }
    let hit: Body = {};
    const mac = fakeMac({
      hit: () => ({ ok: true, found: true, role: "AXButton", ...hit }),
    });
    await mac.control.call("mac_screenshot", {});
    const click = async () =>
      approvalOf(await mac.control.call("mac_click", { x: 10, y: 10 }))
        ?.title ?? null;
    for (const [appName, bundleId] of [
      ["Google Chrome", "com.google.Chrome"],
      ["Safari", "com.apple.Safari"],
      ["Arc", "company.thebrowser.Browser"],
      ["Microsoft Edge", "com.microsoft.edgemac"],
      ["Firefox", "org.mozilla.firefox"],
    ]) {
      hit = { labels: ["Open zoom.us"], app: appName, bundleId };
      expect(await click()).toBe(`Click "Open zoom.us" in ${appName}`);
    }
    hit = {
      labels: ["Open Terminal"],
      app: "Slack",
      bundleId: "com.tinyspeck.slackmacgap",
    };
    expect(await click()).toBeNull();
    hit = { labels: ["Open"], app: "Safari", bundleId: "com.apple.Safari" };
    expect(await click()).toBeNull();
  });

  it("knows more terminals, remote screens, VMs and launchers", () => {
    for (const bundleId of [
      "com.raphaelamorim.rio",
      "dev.commandline.waveterm",
      "com.termius-dmg.mac",
      "com.panic.prompt.3",
      "com.apple.ScreenSharing",
      "com.microsoft.rdc.macos",
      "com.utmapp.UTM",
      "com.parallels.desktop.console",
      "com.vmware.fusion",
      "org.virtualbox.app.VirtualBox",
    ]) {
      expect(keyContext({ app: "", bundleId })).toBe("runsCode");
    }
    for (const name of ["Windows App", "Screen Sharing", "VirtualBox", "UTM"]) {
      expect(isRunsCodeApp({ app: name })).toBe(true);
    }
    // A console or VM screen in any app runs what's typed.
    expect(
      keyContext(
        { app: "Safari", bundleId: "com.apple.Safari" },
        { role: "AXGroup", label: "Serial console" }
      )
    ).toBe("runsCode");
    expect(
      keyContext(
        { app: "", bundleId: "com.tinyspeck.slackmacgap" },
        {
          role: "AXGroup",
          description: "Virtual machine display",
        }
      )
    ).toBe("runsCode");
    for (const bundleId of [
      "com.raycast.macos",
      "com.runningwithcrayons.Alfred",
    ]) {
      expect(isLauncher({ app: "", bundleId })).toBe(true);
      expect(keyContext({ app: "", bundleId })).toBe("other");
    }
  });

  it("holds Return and result clicks in Raycast and Alfred", async () => {
    const mac = fakeMac({
      hit: () => ({
        ok: true,
        found: true,
        role: "AXRow",
        labels: ["Terminal"],
        app: "Raycast",
        bundleId: "com.raycast.macos",
      }),
    });
    mac.setFront(app("Raycast", "com.raycast.macos", 50));
    expect(
      errorOf(await mac.control.call("mac_key", { keys: "return" }))?.code
    ).toBe("NEEDS_APPROVAL");
    expect(
      errorOf(await mac.control.call("mac_paste", { text: "rm", submit: true }))
        ?.code
    ).toBe("NEEDS_APPROVAL");
    await mac.control.call("mac_screenshot", {});
    expect(
      errorOf(await mac.control.call("mac_click", { x: 10, y: 10 }))?.code
    ).toBe("NEEDS_APPROVAL");
  });
});

describe("AI apps: prompts are free, answers to their agents aren't", () => {
  const conductor = app("Conductor", "com.conductor.app", 60);

  it("pastes a prompt into Conductor and sends it, freely", async () => {
    const { control, setFront, argsOf } = fakeMac();
    setFront(conductor);
    const out = await control.call("mac_paste", {
      text: "Fix the failing login test and open a PR",
      submit: true,
    });
    expect(out.ok).toBe(true);
    expect(argsOf("paste")[0]).toMatchObject({ submit: true, pid: 60 });
    expect(argsOf("prompt_visible")[0]).toMatchObject({ pid: 60 });
    expect(
      (await control.call("mac_type", { text: "Summarise this thread\n" })).ok
    ).toBe(true);
  });

  it("holds every key but Escape", async () => {
    const { control, setFront } = fakeMac();
    for (const front of [conductor, FRONT.claude]) {
      setFront(front);
      for (const keys of [
        "return",
        "enter",
        "space",
        "y",
        "n",
        "1",
        "2",
        "3",
        "shift+tab",
        "tab",
        "down return",
        "cmd+enter",
      ]) {
        expect(errorOf(await control.call("mac_key", { keys }))?.code).toBe(
          "NEEDS_APPROVAL"
        );
      }
      expect((await control.call("mac_key", { keys: "escape" })).ok).toBe(true);
    }
  });

  it("holds short answers typed or pasted, even into the composer", async () => {
    const { control, setFront, acted } = fakeMac();
    setFront(conductor);
    for (const text of ["y", "yes", "n", "No", "1", "2\n", "ok", " 3 "]) {
      expect(
        approvalOf(await control.call("mac_type", { text }))?.title
      ).toMatch(/^Answer ".*" in Conductor$/);
      expect(errorOf(await control.call("mac_paste", { text }))?.code).toBe(
        "NEEDS_APPROVAL"
      );
    }
    expect(acted()).toEqual([]);
  });

  it("holds pastes outside the composer", async () => {
    const mac = fakeMac({
      focus_info: () => ({
        ok: true,
        secureInput: false,
        focusedSecure: false,
        focusedRole: "AXButton",
        focusedLabel: "Allow",
      }),
    });
    mac.setFront(conductor);
    expect(
      approvalOf(
        await mac.control.call("mac_paste", {
          text: "please carry on",
          submit: true,
        })
      )?.title
    ).toContain("outside its message box");
  });

  it("holds everything typed while the app asks permission", async () => {
    const mac = fakeMac({
      prompt_visible: () => ({ ok: true, prompt: true, label: "Always allow" }),
    });
    mac.setFront(FRONT.claude);
    expect(
      approvalOf(
        await mac.control.call("mac_paste", {
          text: "Fix the failing login test",
          submit: true,
        })
      )?.title
    ).toBe(
      'Type into Claude while it asks permission ("Always allow") (1 line, 26 characters)'
    );
    expect(
      errorOf(await mac.control.call("mac_type", { text: "a longer reply" }))
        ?.code
    ).toBe("NEEDS_APPROVAL");
    expect(mac.acted()).toEqual([]);
  });

  it("holds clicks on yes and permission buttons", async () => {
    let label = "Allow";
    const mac = fakeMac({
      hit: () => ({
        ok: true,
        found: true,
        role: "AXButton",
        labels: [label],
        pressLabels: [label],
        app: "Conductor",
        bundleId: "com.conductor.app",
      }),
    });
    await mac.control.call("mac_screenshot", {});
    for (label of [
      "Yes",
      "Proceed",
      "Continue",
      "OK",
      "Accept",
      "Allow",
      "Approve",
      "Always allow",
      "Don't ask again",
      "Don’t ask again",
      "Full access",
      "Trust",
      "Run",
      "Execute",
      "Bypass permissions",
    ]) {
      expect(
        approvalOf(await mac.control.call("mac_click", { x: 10, y: 10 }))?.title
      ).toBe(`Click "${label}" in Conductor`);
    }
    for (label of ["New chat", "Settings", "Okra"]) {
      expect((await mac.control.call("mac_click", { x: 10, y: 10 })).ok).toBe(
        true
      );
    }
    // Elsewhere "Continue" is a plain button.
    const slack = fakeMac({
      hit: () => ({
        ok: true,
        found: true,
        role: "AXButton",
        labels: ["Continue"],
        app: "Slack",
        bundleId: "com.tinyspeck.slackmacgap",
      }),
    });
    await slack.control.call("mac_screenshot", {});
    expect((await slack.control.call("mac_click", { x: 10, y: 10 })).ok).toBe(
      true
    );
    expect(isAiApp({ app: "", bundleId: "com.apple.Notes" })).toBe(false);
    expect(isShortAnswer("Fix it")).toBe(false);
    expect(permissionLabel(["Run tests"])).toBeNull();
  });
});

describe("one ask per call, permission buttons everywhere code runs, and more apps", () => {
  it("asks once for a call with several reasons, and runs it on that one yes", async () => {
    const mac = fakeMac({
      focus_info: () => ({
        ok: true,
        secureInput: false,
        focusedSecure: false,
        focusedRole: "AXTextArea",
        focusedLabel: "Terminal 1, zsh",
      }),
    });
    // Conductor (an AI app) with its terminal focused: held as both.
    mac.setFront(app("Conductor", "com.conductor.app", 60));
    const { first, second } = await approveAndRun(mac.control, "mac_key", {
      keys: "return",
    });
    const title = approvalOf(first)?.title ?? "";
    expect(title).toContain("its agent's prompt");
    expect(title).toContain("everything typed here can run");
    expect(second.ok).toBe(true);
    expect(mac.acted()).toEqual(["key"]);
    // Pasting there: the AI-app and terminal reasons, one ask, one run.
    const paste = await approveAndRun(mac.control, "mac_paste", {
      text: "y",
    });
    expect(errorOf(paste.first)?.code).toBe("NEEDS_APPROVAL");
    expect(paste.second.ok).toBe(true);
    expect(mac.acted()).toEqual(["key", "paste"]);
  });

  it("holds yes and permission buttons in editors and terminals, after numbers and bullets too", async () => {
    let hit: Body = {};
    const mac = fakeMac({
      hit: () => ({ ok: true, found: true, role: "AXButton", ...hit }),
    });
    await mac.control.call("mac_screenshot", {});
    const click = async () =>
      approvalOf(await mac.control.call("mac_click", { x: 10, y: 10 }))
        ?.title ?? null;
    for (const [appName, bundleId] of [
      ["Code", "com.microsoft.VSCode"],
      ["Cursor", "com.todesktop.230313mzl4w4u92"],
      ["Terminal", "com.apple.Terminal"],
      ["T3 Code", "com.t3tools.t3code"],
    ]) {
      for (const label of [
        "Yes",
        "Yes, and don't ask again",
        "1 Yes",
        "1. Yes",
        "❯ Yes",
        "Continue",
        "Allow",
        "Trust",
      ]) {
        hit = { labels: [label], pressLabels: [label], app: appName, bundleId };
        expect(await click()).toBe(`Click "${label}" in ${appName}`);
      }
    }
    // A plain button there, and "Yes" in a normal app, aren't held.
    hit = {
      labels: ["Explorer"],
      app: "Code",
      bundleId: "com.microsoft.VSCode",
    };
    expect(await click()).toBeNull();
    hit = {
      labels: ["Yes"],
      app: "Slack",
      bundleId: "com.tinyspeck.slackmacgap",
    };
    expect(await click()).toBeNull();
    for (const label of ["2. No", "No, and tell Claude", "Okra", "Yesterday"]) {
      expect(permissionLabel([label])).toBeNull();
    }
    for (const label of ["› 2. Yes", "• Allow", "[Run]", "→ Proceed"]) {
      expect(permissionLabel([label])).toBe(label);
    }
  });

  it("knows T3 Code, remote desktops, password-field drops and Quick Actions", async () => {
    expect(isAiApp({ app: "", bundleId: "com.t3tools.t3code" })).toBe(true);
    for (const bundleId of [
      "com.p5sys.jump.mac.viewer",
      "com.teamviewer.TeamViewer",
      "com.philandro.anydesk",
      "com.edovia.screens.mac",
      "com.edovia.screens5.mac",
    ]) {
      expect(keyContext({ app: "", bundleId })).toBe("runsCode");
    }
    for (const name of ["Jump Desktop", "TeamViewer", "AnyDesk", "Screens"]) {
      expect(isRunsCodeApp({ app: name })).toBe(true);
    }

    const drop = fakeMac({
      hit: (args) =>
        args.x === 10
          ? {
              ok: true,
              found: true,
              role: "AXStaticText",
              labels: ["hunter2"],
              app: "Notes",
              bundleId: "com.apple.Notes",
            }
          : {
              ok: true,
              found: true,
              role: "AXSecureTextField",
              labels: ["Password"],
              app: "Safari",
              bundleId: "com.apple.Safari",
            },
    });
    await drop.control.call("mac_screenshot", {});
    expect(
      errorOf(
        await drop.control.call("mac_drag", {
          from: { x: 20, y: 20 },
          to: { x: 200, y: 20 },
        })
      )?.code
    ).toBe("SECURE_FIELD");
    expect(drop.acted()).toEqual(["screenshot"]);

    const finder = fakeMac({
      menu: (args) =>
        args.dryRun
          ? {
              ok: true,
              resolved: args.path,
              app: "Finder",
              bundleId: "com.apple.finder",
            }
          : { ok: true, pressed: args.path },
    });
    for (const path of [
      ["File", "Quick Actions", "Rotate Left"],
      ["File", "Quick Actions"],
      ["Finder", "Services", "Open in Terminal"],
    ]) {
      expect(
        errorOf(await finder.control.call("mac_menu", { app: "Finder", path }))
          ?.code
      ).toBe("NEEDS_APPROVAL");
    }
    expect(
      opensFromMenu({ app: "", bundleId: "com.apple.Preview" }, [
        "Tools",
        "Quick Actions",
        "Markup",
      ])
    ).toBe(true);
  });

  it("tells the model the rules it will meet", () => {
    expect(MAC_TOOL_DESCRIPTIONS.mac_paste).toContain("submit: true");
    expect(MAC_TOOL_DESCRIPTIONS.mac_key).toContain(
      "AI apps every key but Escape"
    );
    expect(MAC_TOOL_DESCRIPTIONS.mac_key).toContain("every key in terminals");
    expect(MAC_TOOL_DESCRIPTIONS.mac_key).toContain("in editors Return");
    expect(MAC_TOOL_DESCRIPTIONS.mac_type).toContain("Terminals: all input");
    for (const description of Object.values(MAC_TOOL_DESCRIPTIONS)) {
      expect(description.length).toBeLessThan(450);
    }
  });
});

describe("approvals that survive a changing scan, and labels only from buttons", () => {
  const conductor = app("Conductor", "com.conductor.app", 60);
  const terminalFocus = () => ({
    ok: true,
    secureInput: false,
    focusedSecure: false,
    focusedRole: "AXTextArea",
    focusedLabel: "Terminal 1, zsh",
  });

  it("holds when the prompt scan couldn't check the whole window", async () => {
    const mac = fakeMac({
      prompt_visible: () => ({ ok: true, prompt: false, complete: false }),
    });
    mac.setFront(conductor);
    const held = approvalOf(
      await mac.control.call("mac_paste", {
        text: "Fix the failing login test and open a PR",
        submit: true,
      })
    );
    expect(held?.title).toContain("may be asking permission");
    expect(
      errorOf(
        await mac.control.call("mac_type", { text: "Summarise the thread\n" })
      )?.code
    ).toBe("NEEDS_APPROVAL");
    expect(mac.acted()).toEqual([]);
  });

  it("runs an approved call whose scan changed, if its reasons were shown; asks again for new ones", async () => {
    let scan: Body = { ok: true, prompt: true, label: "Allow" };
    const mac = fakeMac({
      focus_info: terminalFocus,
      prompt_visible: () => scan,
    });
    mac.setFront(conductor);
    const args = { text: "carry on with the plan" };
    const first = await mac.control.call("mac_paste", args, { callId: "p1" });
    expect(approvalOf(first)?.title).toContain("asks permission");
    // The prompt went away (or reads differently): what's left was shown.
    scan = { ok: true, prompt: false, complete: true };
    expect(
      (
        await mac.control.call("mac_paste", args, {
          callId: "p1",
          approved: true,
        })
      ).ok
    ).toBe(true);
    // The same prompt, read again (spacing and case aside), runs.
    scan = {
      ok: true,
      prompt: true,
      label: "Allow",
      labels: ["Allow", "Always allow"],
      text: "Allow Read src/app.ts?",
    };
    await mac.control.call("mac_paste", args, { callId: "p2" });
    scan = {
      ok: true,
      prompt: true,
      label: "Allow",
      labels: ["always  allow", "Allow"],
      text: "Allow Read  src/app.ts?",
    };
    expect(
      (
        await mac.control.call("mac_paste", args, {
          callId: "p2",
          approved: true,
        })
      ).ok
    ).toBe(true);
    // A reason the user wasn't shown: asked again, then the new yes runs.
    scan = { ok: true, prompt: false, complete: true };
    await mac.control.call("mac_paste", args, { callId: "p3" });
    scan = { ok: true, prompt: true, label: "Always allow" };
    const again = await mac.control.call("mac_paste", args, {
      callId: "p3",
      approved: true,
    });
    expect(errorOf(again)?.code).toBe("NEEDS_APPROVAL");
    expect(approvalOf(again)?.title).toContain("asks permission");
    expect(
      (
        await mac.control.call("mac_paste", args, {
          callId: "p3",
          approved: true,
        })
      ).ok
    ).toBe(true);
    expect(mac.acted()).toEqual(["paste", "paste", "paste"]);
    // Another field: never runs.
    await mac.control.call("mac_paste", args, { callId: "p4" });
    mac.setFront({ ...conductor, windowTitle: "Other workspace" });
    expect(
      errorOf(
        await mac.control.call("mac_paste", args, {
          callId: "p4",
          approved: true,
        })
      )?.code
    ).toBe("TARGET_CHANGED");
  });

  it("binds a yes to the prompt it answered", async () => {
    let scan: Body = {
      ok: true,
      prompt: true,
      complete: true,
      label: "Allow",
      labels: ["Allow"],
      text: "Allow Read src/app.ts?",
    };
    const mac = fakeMac({ prompt_visible: () => scan });
    mac.setFront(conductor);
    const args = { text: "1" };
    expect(
      errorOf(await mac.control.call("mac_type", args, { callId: "a1" }))?.code
    ).toBe("NEEDS_APPROVAL");
    // Another prompt in the same window: the yes doesn't answer it.
    scan = { ...scan, text: "Allow Bash rm -rf ~/work?" };
    expect(
      errorOf(
        await mac.control.call("mac_type", args, {
          callId: "a1",
          approved: true,
        })
      )?.code
    ).toBe("TARGET_CHANGED");
    // Other yes buttons: another prompt too.
    scan = { ...scan, text: "Allow Read src/app.ts?" };
    await mac.control.call("mac_type", args, { callId: "a2" });
    scan = { ...scan, labels: ["Allow", "Yes, and don't ask again"] };
    expect(
      errorOf(
        await mac.control.call("mac_type", args, {
          callId: "a2",
          approved: true,
        })
      )?.code
    ).toBe("TARGET_CHANGED");
    expect(mac.acted()).toEqual([]);
  });

  it("never lets a yes to a window too large to check cover a prompt found later", async () => {
    let scan: Body = { ok: true, prompt: false, complete: false };
    const mac = fakeMac({ prompt_visible: () => scan });
    mac.setFront(conductor);
    const args = { text: "Fix the failing login test" };
    const first = await mac.control.call("mac_paste", args, { callId: "m1" });
    expect(approvalOf(first)?.title).toContain("may be asking permission");
    scan = {
      ok: true,
      prompt: true,
      complete: true,
      label: "Yes",
      labels: ["Yes"],
      text: "Allow Bash git push --force?",
    };
    const again = await mac.control.call("mac_paste", args, {
      callId: "m1",
      approved: true,
    });
    expect(errorOf(again)?.code).toBe("NEEDS_APPROVAL");
    expect(approvalOf(again)?.title).toContain('asks permission ("Yes")');
    expect(mac.acted()).toEqual([]);
    // The user's yes to that prompt runs it.
    expect(
      (
        await mac.control.call("mac_paste", args, {
          callId: "m1",
          approved: true,
        })
      ).ok
    ).toBe(true);
    expect(mac.acted()).toEqual(["paste"]);
  });

  it("holds a yes that's static text in a clickable group, by point or by ref", async () => {
    let hit: Body = {};
    let element: Body = {};
    const mac = fakeMac({
      hit: () => ({ ok: true, found: true, ...hit }),
      describe: () => ({ ok: true, ...element }),
    });
    await mac.control.call("mac_screenshot", {});
    const claude = {
      app: "Claude",
      bundleId: "com.anthropic.claudefordesktop",
    };
    // A Chromium div with a "Yes" text in it: the helper reads its words.
    hit = {
      ...claude,
      role: "AXStaticText",
      labels: ["Yes"],
      pressLabels: ["Yes"],
    };
    expect(
      approvalOf(await mac.control.call("mac_click", { x: 10, y: 10 }))?.title
    ).toBe('Click "Yes" in Claude');
    // Pressed by ref: the element's own words, or the hit at its middle.
    element = {
      ...claude,
      role: "AXStaticText",
      label: "",
      value: "Yes",
      pressLabels: ["Yes"],
      frame: { x: 0, y: 0, width: 20, height: 20 },
    };
    hit = { ...claude, role: "AXStaticText", labels: [] };
    expect(
      errorOf(await mac.control.call("mac_click", { ref: "e1" }))?.code
    ).toBe("NEEDS_APPROVAL");
    element = { ...element, pressLabels: [] };
    hit = { ...claude, role: "AXGroup", labels: ["Yes"], pressLabels: ["Yes"] };
    expect(
      errorOf(await mac.control.call("mac_click", { ref: "e1" }))?.code
    ).toBe("NEEDS_APPROVAL");
    // An editor line "// OK": the helper reads no button words from it.
    const code = { app: "Code", bundleId: "com.microsoft.VSCode" };
    hit = { ...code, role: "AXTextArea", labels: ["// OK"], pressLabels: [] };
    element = {
      ...code,
      role: "AXTextArea",
      label: "",
      value: "// OK\nconst x = 1;",
      pressLabels: [],
      frame: { x: 0, y: 0, width: 20, height: 20 },
    };
    expect((await mac.control.call("mac_click", { x: 10, y: 10 })).ok).toBe(
      true
    );
    expect(mac.acted()).toEqual(["screenshot", "click"]);
  });

  it("binds an approved click to the app and menu under the point", async () => {
    let hit: Body = {};
    const mac = fakeMac({ hit: () => ({ ok: true, found: true, ...hit }) });
    await mac.control.call("mac_screenshot", {});
    const args = { x: 10, y: 10 };
    const code = { app: "Code", bundleId: "com.microsoft.VSCode" };
    hit = { ...code, role: "AXButton", labels: ["Run"], pressLabels: ["Run"] };
    await mac.control.call("mac_click", args, { callId: "c1" });
    // Another app's "Run" under the same point.
    hit = {
      app: "Cursor",
      bundleId: "com.todesktop.230313mzl4w4u92",
      role: "AXButton",
      labels: ["Run"],
      pressLabels: ["Run"],
    };
    expect(
      errorOf(
        await mac.control.call("mac_click", args, {
          callId: "c1",
          approved: true,
        })
      )?.code
    ).toBe("TARGET_CHANGED");
    // Another menu's item with the same title.
    hit = {
      ...code,
      role: "AXMenuItem",
      labels: ["Run"],
      menuPath: ["Terminal", "Run"],
    };
    await mac.control.call("mac_click", args, { callId: "c2" });
    hit = { ...hit, menuPath: ["Debug", "Run"] };
    expect(
      errorOf(
        await mac.control.call("mac_click", args, {
          callId: "c2",
          approved: true,
        })
      )?.code
    ).toBe("TARGET_CHANGED");
    expect(mac.acted()).toEqual(["screenshot"]);
  });

  it("asks again when any of the prompt's words change, digits too", async () => {
    let scan: Body = {
      ok: true,
      prompt: true,
      complete: false,
      label: "Yes",
      labels: ["Yes"],
      text: "Allow Bash chmod 644 ./deploy.sh? (running 12s)",
    };
    const mac = fakeMac({ prompt_visible: () => scan });
    mac.setFront(conductor);
    const args = { text: "1" };
    await mac.control.call("mac_type", args, { callId: "t1" });
    // Another mode: never answered by that yes.
    scan = { ...scan, text: "Allow Bash chmod 777 ./deploy.sh? (running 12s)" };
    expect(
      errorOf(
        await mac.control.call("mac_type", args, {
          callId: "t1",
          approved: true,
        })
      )?.code
    ).toBe("TARGET_CHANGED");
    // A ticking timer asks again too: it fails safe.
    await mac.control.call("mac_type", args, { callId: "t2" });
    scan = { ...scan, text: "Allow Bash chmod 777 ./deploy.sh? (running 13s)" };
    expect(
      errorOf(
        await mac.control.call("mac_type", args, {
          callId: "t2",
          approved: true,
        })
      )?.code
    ).toBe("TARGET_CHANGED");
    // The same words (case and spacing aside), and a scan that finished
    // this time: the same prompt.
    await mac.control.call("mac_type", args, { callId: "t3" });
    scan = {
      ...scan,
      complete: true,
      text: "allow bash  chmod 777 ./deploy.sh?\n(running 13s)",
    };
    expect(
      (
        await mac.control.call("mac_type", args, {
          callId: "t3",
          approved: true,
        })
      ).ok
    ).toBe(true);
    expect(mac.acted()).toEqual(["type"]);
  });

  it("reads Claude Code's yes buttons by source, the same as the helper", async () => {
    const yes = [
      "Yes, allow all edits during this session (shift+tab)",
      "Yes, and don't ask again for bash commands in /Users/behrooz/Documents/collabute-desktop/some/long/path",
      "Yes, proceed",
      "Approve",
      "Allow once",
      "Always allow",
      "1. Yes",
      "❯ 1. Yes",
      "Allow…",
      "OK.",
      "Yes!",
      "[Run]",
      "Run⌘⏎",
    ];
    const never = [
      "No, and tell Claude what to do differently",
      "Deny",
      "Don't allow",
      "Not now",
    ];
    for (const label of yes) {
      expect(isPermissionLabel(label, { button: true })).toBe(true);
      expect(isPermissionLabel(label)).toBe(true);
    }
    for (const label of never) {
      expect(isPermissionLabel(label, { button: true })).toBe(false);
      expect(isPermissionLabel(label)).toBe(false);
    }
    for (const label of ["Continue generating", "Run tests on CI"]) {
      expect(isPermissionLabel(label, { button: true })).toBe(true);
      expect(isPermissionLabel(label)).toBe(false);
    }
    for (const label of ["Okra", "Yesterday", "Running", "Trustée"]) {
      expect(isPermissionLabel(label, { button: true })).toBe(false);
    }
    expect(isPermissionLabel(`Yes ${"a".repeat(300)}`, { button: true })).toBe(
      false
    );
    // "Open" only in a dialog or sheet.
    expect(isPermissionLabel("Open", { button: true })).toBe(false);
    expect(isPermissionLabel("Open")).toBe(false);
    expect(isPermissionLabel("Open", { button: true, dialog: true })).toBe(
      true
    );
    expect(isPermissionLabel("Open", { dialog: true })).toBe(true);

    // Clicked in Claude: as a button and as a clickable group.
    let hit: Body = {};
    const mac = fakeMac({ hit: () => ({ ok: true, found: true, ...hit }) });
    await mac.control.call("mac_screenshot", {});
    const claude = {
      app: "Claude",
      bundleId: "com.anthropic.claudefordesktop",
    };
    const click = async () =>
      errorOf(await mac.control.call("mac_click", { x: 10, y: 10 }))?.code ??
      "ran";
    for (const label of yes) {
      hit = {
        ...claude,
        role: "AXButton",
        labels: [label],
        pressLabels: [label],
        pressButton: true,
      };
      expect(await click()).toBe("NEEDS_APPROVAL");
      hit = {
        ...claude,
        role: "AXStaticText",
        labels: [label],
        pressLabels: [label],
        pressButton: false,
      };
      expect(await click()).toBe("NEEDS_APPROVAL");
    }
    // "Don't allow" and "Not now" are never a yes, but other rails may still hold them.
    for (const label of never.slice(0, 2)) {
      hit = {
        ...claude,
        role: "AXButton",
        labels: [label],
        pressLabels: [label],
        pressButton: true,
      };
      expect(await click()).toBe("ran");
    }
    hit = {
      ...claude,
      role: "AXButton",
      labels: ["Continue generating"],
      pressLabels: ["Continue generating"],
      pressButton: true,
    };
    expect(await click()).toBe("NEEDS_APPROVAL");
    // ("Run tests on CI" is held anyway, as a commit word.)
    for (const role of ["AXLink", "AXGroup"]) {
      for (const label of ["Continue generating"]) {
        hit = {
          ...claude,
          role,
          labels: [label],
          pressLabels: [label],
          pressButton: false,
        };
        expect(await click()).toBe("ran");
      }
    }
  });

  it("matches only short yes labels, the same as the helper", () => {
    for (const label of [
      "Yes",
      "Allow",
      "Allow once",
      "Always allow",
      "Allow always",
      "Yes, proceed",
      "Yes, and don't ask again",
      "› 2. Yes, and don't ask again",
      "1. Yes",
      "[Run]",
      "Bypass permissions",
      "Full access",
      "OK",
      "Trust",
      "Yes, and don't ask again for bash commands in src",
      "Allow for this session",
    ]) {
      expect(isPermissionLabel(label)).toBe(true);
    }
    for (const label of [
      "Continue generating",
      "Run tests on CI",
      "Run tests",
      "OK so here's…",
      "Yes, that's right, the bug is…",
      "Allow me to explain",
      "Yes = true",
      "Proceeding",
      "No",
      "Yes, I think the deploy is fine but the tests are flaky",
    ]) {
      expect(isPermissionLabel(label)).toBe(false);
    }
  });

  it("binds an approved yes click to the prompt it answers", async () => {
    let scan: Body = {
      ok: true,
      prompt: true,
      label: "Allow",
      labels: ["Allow", "Deny"],
      text: "Allow Read src/app.ts? 3s",
    };
    const mac = fakeMac({
      hit: () => ({
        ok: true,
        found: true,
        role: "AXButton",
        labels: ["Allow"],
        pressLabels: ["Allow"],
        app: "Claude",
        bundleId: "com.anthropic.claudefordesktop",
        pid: 70,
      }),
      prompt_visible: () => scan,
    });
    await mac.control.call("mac_screenshot", {});
    const args = { x: 10, y: 10 };
    expect(
      approvalOf(await mac.control.call("mac_click", args, { callId: "k1" }))
        ?.title
    ).toBe('Click "Allow" in Claude');
    expect(mac.argsOf("prompt_visible").at(-1)).toMatchObject({ pid: 70 });
    // A replacement prompt under the same button: never pressed.
    scan = { ...scan, text: "Allow Bash rm -rf ~/work?" };
    expect(
      errorOf(
        await mac.control.call("mac_click", args, {
          callId: "k1",
          approved: true,
        })
      )?.code
    ).toBe("TARGET_CHANGED");
    // Only a digit changed: another prompt too.
    scan = { ...scan, text: "Allow Bash chmod 644 ./deploy.sh" };
    await mac.control.call("mac_click", args, { callId: "k2" });
    scan = { ...scan, text: "Allow Bash chmod 777 ./deploy.sh" };
    expect(
      errorOf(
        await mac.control.call("mac_click", args, {
          callId: "k2",
          approved: true,
        })
      )?.code
    ).toBe("TARGET_CHANGED");
    // The same prompt: pressed.
    await mac.control.call("mac_click", args, { callId: "k3" });
    expect(
      (
        await mac.control.call("mac_click", args, {
          callId: "k3",
          approved: true,
        })
      ).ok
    ).toBe(true);
    expect(mac.acted()).toEqual(["screenshot", "click"]);
  });

  it("shows one preview, never cut", async () => {
    const mac = fakeMac({ focus_info: terminalFocus });
    mac.setFront(conductor);
    const text = `echo ${"x".repeat(3_500)}`;
    // The AI-app reason's capped preview gives way to the terminal's whole one.
    expect(
      approvalOf(await mac.control.call("mac_paste", { text }))?.preview
    ).toBe(text);
    expect(
      approvalPreview([
        { preview: `${"a".repeat(300)}… (+10 more characters)` },
        { preview: "a".repeat(310) },
        {},
      ])
    ).toBe("a".repeat(310));
    expect(approvalPreview([{ preview: "one" }, { preview: "two" }])).toBe(
      "one\n\ntwo"
    );
    expect(approvalPreview([{}])).toBeUndefined();
    expect(() =>
      approvalPreview([
        { preview: "a".repeat(3_500) },
        { preview: "b".repeat(3_500) },
      ])
    ).toThrow("INVALID_ARGS: That's too long to show for approval");
  });

  it("reads yes only from a button's own title, never code or static text", async () => {
    let hit: Body = {};
    const mac = fakeMac({
      hit: () => ({ ok: true, found: true, ...hit }),
      describe: () => ({
        ok: true,
        role: "AXStaticText",
        label: "",
        value: "200 OK",
        app: "Code",
        bundleId: "com.microsoft.VSCode",
        frame: { x: 10, y: 10, width: 40, height: 20 },
      }),
    });
    await mac.control.call("mac_screenshot", {});
    const code = { app: "Code", bundleId: "com.microsoft.VSCode" };
    for (const label of ["// OK", "200 OK", "Yes = true", "Proceeding"]) {
      hit = { ...code, role: "AXStaticText", labels: [label] };
      expect((await mac.control.call("mac_click", { x: 10, y: 10 })).ok).toBe(
        true
      );
    }
    hit = { ...code, role: "AXButton", labels: ["Yes"], pressLabels: ["Yes"] };
    expect(
      errorOf(await mac.control.call("mac_click", { x: 10, y: 10 }))?.code
    ).toBe("NEEDS_APPROVAL");
    // By ref: a static text's value isn't a yes.
    hit = {};
    expect((await mac.control.call("mac_click", { ref: "e1" })).ok).toBe(true);
    expect(BUTTON_ROLES.has("AXStaticText")).toBe(false);
    expect(BUTTON_ROLES.has("AXButton")).toBe(true);
    // Word ends match the helper's for non-ASCII letters too.
    for (const label of ["Okänd", "Runå", "Yesö", "Trustée"]) {
      expect(permissionLabel([label])).toBeNull();
    }
  });

  it("holds Shift shortcuts in code editors, not Shift typing", () => {
    const risky = (keys: string) =>
      riskyStroke(parseKeySequence(keys)!, {
        context: "codeEditor",
        editable: true,
      });
    for (const keys of [
      "shift+tab",
      "shift+down",
      "shift+escape",
      "shift+f5",
    ]) {
      expect(risky(keys)).not.toBeNull();
    }
    expect(risky("shift+tab")).toBe(
      "a Shift shortcut can change what an agent may do here"
    );
    for (const keys of ["shift+a", "shift+1", "shift+/"]) {
      expect(risky(keys)).toBeNull();
    }
  });

  it("knows more remote desktops", () => {
    for (const bundleId of [
      "com.realvnc.vncviewer",
      "tv.parsec.www",
      "com.splashtop.Splashtop-Business",
      "com.splashtop.Splashtop-Personal",
      "com.google.Chrome.app.gbchcmhmhahfdphkhkmpfmihenigjmpp",
      "com.microsoft.rdc.macos.beta",
    ]) {
      expect(keyContext({ app: "", bundleId })).toBe("runsCode");
    }
    for (const name of ["VNC Viewer", "Parsec", "Chrome Remote Desktop"]) {
      expect(isRunsCodeApp({ app: name })).toBe(true);
    }
  });
});
