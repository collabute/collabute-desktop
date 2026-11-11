import {
  BrowserWindow,
  WebContentsView,
  session,
  type BrowserWindowConstructorOptions,
} from "electron";

/** How a stream window was left: Done pressed, or closed / cancelled. */
export type StreamWindowOutcome = "done" | "closed";

export interface StreamWindowOptions {
  /** boat's desktop stream URL (secret; carries its token in the fragment). */
  url: string;
  title: string;
  /** One line above the stream. */
  hint: string;
  /** Connect sites shows Cancel + Done; watching shows only Close. */
  mode: "connect" | "watch";
}

/** Where the bar's buttons point; never actually loaded. */
const ACTION_URL = "collabute-stream://";
/** Height of the bar above the stream. */
const BAR_HEIGHT = 46;
const PARTITION = "cloud-browser";
/** All the stream page needs; anything else it asks for is refused. */
const STREAM_PERMISSIONS = new Set(["fullscreen", "clipboard-read", "clipboard-sanitized-write"]);
let sessionLocked = false;

/** The stream's session grants only STREAM_PERMISSIONS (set up once). */
function lockStreamSession(): void {
  if (sessionLocked) return;
  sessionLocked = true;
  const streamSession = session.fromPartition(PARTITION);
  streamSession.setPermissionRequestHandler((_contents, permission, callback) =>
    callback(STREAM_PERMISSIONS.has(permission))
  );
  streamSession.setPermissionCheckHandler((_contents, permission) =>
    STREAM_PERMISSIONS.has(permission)
  );
}

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

/**
 * The bar above the stream: the hint and its buttons. Buttons navigate to
 * ACTION_URL, which the main process catches and cancels, so the page needs
 * no preload or IPC.
 */
export function streamWindowHtml(
  options: StreamWindowOptions,
  platform: NodeJS.Platform = process.platform
): string {
  // On the Mac the bar sits beside the inset traffic lights; elsewhere the
  // window has the system's title bar above it.
  const barStart = platform === "darwin" ? 84 : 12;
  const buttons =
    options.mode === "connect"
      ? `<a class="btn" href="${ACTION_URL}closed">Cancel</a><a class="btn primary" href="${ACTION_URL}done">Done</a>`
      : `<a class="btn" href="${ACTION_URL}closed">Close</a>`;
  return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${escapeHtml(options.title)}</title>
<style>
html,body{margin:0;height:100%;overflow:hidden;background:#0d0d0f;color:#ececf1;font:13px -apple-system,BlinkMacSystemFont,sans-serif}
header{height:${BAR_HEIGHT}px;box-sizing:border-box;display:flex;align-items:center;gap:10px;padding:0 12px 0 ${barStart}px;-webkit-app-region:drag;border-bottom:1px solid #222}
.hint{flex:1;opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.btn{-webkit-app-region:no-drag;text-decoration:none;color:#ececf1;background:#26262b;border-radius:7px;padding:6px 14px;font-weight:600}
.btn.primary{background:#ececf1;color:#0d0d0f}
</style></head><body>
<header><span class="hint">${escapeHtml(options.hint)}</span>${buttons}</header>
</body></html>`;
}

/**
 * The Mac hides the title bar behind inset traffic lights. Elsewhere that
 * style would leave a frameless window with no window buttons, so it keeps
 * the system's title bar.
 */
export function streamWindowChrome(
  platform: NodeJS.Platform
): Pick<BrowserWindowConstructorOptions, "titleBarStyle"> {
  return platform === "darwin" ? { titleBarStyle: "hiddenInset" } : {};
}

/**
 * Opens boat's desktop stream in its own window: the bar as the window's
 * page and the stream in a view below it. (In an iframe under a `data:` page
 * the stream never connects.) Resolves when the user presses Done or closes
 * the window. `close()` shuts it from outside.
 */
export function openStreamWindow(options: StreamWindowOptions): {
  outcome: Promise<StreamWindowOutcome>;
  close: () => void;
} {
  const window = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 800,
    minHeight: 520,
    title: options.title,
    ...streamWindowChrome(process.platform),
    backgroundColor: "#0d0d0f",
    show: false,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));

  lockStreamSession();
  const stream = new WebContentsView({
    webPreferences: {
      // A session of its own: nothing from the app's session reaches the stream.
      partition: PARTITION,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  stream.setBackgroundColor("#000000");
  window.contentView.addChildView(stream);
  const layout = () => {
    const [width, height] = window.getContentSize();
    stream.setBounds({ x: 0, y: BAR_HEIGHT, width, height: Math.max(0, height - BAR_HEIGHT) });
  };
  layout();
  window.on("resize", layout);
  // The stream has no business opening windows or other sites.
  stream.webContents.setWindowOpenHandler(() => ({ action: "deny" }));

  let settle: (outcome: StreamWindowOutcome) => void = () => undefined;
  const outcome = new Promise<StreamWindowOutcome>((resolve) => {
    settle = (value) => {
      settle = () => undefined;
      resolve(value);
    };
  });
  window.webContents.on("will-navigate", (event, url) => {
    // The page itself never navigates; only its buttons do.
    event.preventDefault();
    if (!url.startsWith(ACTION_URL)) return;
    if (url === `${ACTION_URL}done`) settle("done");
    window.close();
  });
  window.on("closed", () => {
    if (!stream.webContents.isDestroyed()) stream.webContents.close();
    settle("closed");
  });
  window.once("ready-to-show", () => window.show());
  void window.loadURL(
    `data:text/html;charset=utf-8,${encodeURIComponent(streamWindowHtml(options))}`
  );
  void stream.webContents.loadURL(options.url);

  return {
    outcome,
    close: () => {
      if (!window.isDestroyed()) window.close();
    },
  };
}
