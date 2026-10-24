import {
  parseFlowChromeStatus,
  type FlowChromeConnectResult,
  type FlowChromeStatus,
} from "../../../shared/flow-chrome";

export interface FlowChromeHooks {
  /** Authenticated API call; resolves the parsed JSON body or throws. */
  request: (method: "GET" | "POST", path: string) => Promise<unknown>;
  /** Opens a URL in Google Chrome (the user's browser, not the default one); no URL just opens Chrome. */
  openInChrome: (url?: string) => Promise<void>;
  onStatus?: (status: FlowChromeStatus) => void;
  /**
   * Dev builds before the Store listing: shows the built extension folder so
   * it can be loaded unpacked. Resolves false when there's none.
   */
  showUnpackedExtension?: () => Promise<boolean>;
  sleep?: (ms: number) => Promise<void>;
}

const POLL_MS = 2_000;
/** Installing from the Store and pressing two buttons takes a minute or two. */
const CONNECT_TIMEOUT_MS = 5 * 60_000;
const STATUS_PATH = "/api/browser-companion";
const PRESENCE_PATH = "/api/chat/browser-status";
/** A paired extension in a Chrome that was closed comes back within this. */
const RELAUNCH_WAIT_MS = 20_000;
const PAIRING_PATH = "/api/browser-companion/agent/pairings";

interface Pairing {
  code: string;
  extensionId: string | null;
  installUrl: string | null;
}

/**
 * Connect Chrome: gets Flow in Chrome installed and paired with as few clicks
 * as possible.
 *
 * - Installed before (the Store listing's extension): open its pair page with
 *   a fresh code. One click: "Let Flow work on websites".
 * - Not installed: open its Chrome Web Store page. After "Add to Chrome", the
 *   extension opens `collabute://flow-chrome/installed?ext=<id>`; the desktop
 *   answers by opening its pair page with the code (installedFrom).
 *
 * Done once the API reports it connected.
 */
export class FlowChromeService {
  private connecting: Promise<FlowChromeConnectResult> | null = null;
  private pairing: Pairing | null = null;

  constructor(private readonly hooks: FlowChromeHooks) {}

  async status(): Promise<FlowChromeStatus> {
    const [companion, presence] = await Promise.all([
      this.hooks.request("GET", STATUS_PATH),
      this.hooks.request("GET", PRESENCE_PATH).catch(() => null),
    ]);
    const status = parseFlowChromeStatus(companion, presence);
    this.hooks.onStatus?.(status);
    return status;
  }

  /** The whole Connect Chrome flow; a second call joins the one running. */
  connect(): Promise<FlowChromeConnectResult> {
    this.connecting ??= this.runConnect().finally(() => {
      this.connecting = null;
      this.pairing = null;
    });
    return this.connecting;
  }

  /**
   * The extension was just installed and asked to be paired. Works with or
   * without a Connect Chrome running (the user may have installed it from the
   * Store on their own).
   */
  async installedFrom(extensionId: string): Promise<void> {
    const pairing = this.pairing ?? (await this.createPairing());
    await this.hooks.openInChrome(pairPageUrl(extensionId, pairing.code));
    // Installed from the Store on its own: track the pairing like a connect.
    this.connecting ??= this.waitFor((status) => status.connected, CONNECT_TIMEOUT_MS)
      .then((paired): FlowChromeConnectResult =>
        paired
          ? { status: "connected" }
          : { status: "failed", error: "Chrome didn't connect in time. Try again." }
      )
      .finally(() => {
        this.connecting = null;
        this.pairing = null;
      });
  }

  private async runConnect(): Promise<FlowChromeConnectResult> {
    try {
      const before = await this.status();
      if (before.connected && before.online) return { status: "connected" };
      if (before.connected) {
        // Paired, but Chrome is closed (or the extension is asleep): opening
        // Chrome brings it back without pairing again.
        await this.hooks.openInChrome();
        const back = await this.waitFor((status) => status.online, RELAUNCH_WAIT_MS);
        if (back) return { status: "connected" };
      }

      const pairing = await this.createPairing();
      if (before.connected && pairing.extensionId) {
        // Installed and paired before: just pair again.
        await this.hooks.openInChrome(pairPageUrl(pairing.extensionId, pairing.code));
      } else if (pairing.installUrl) {
        await this.hooks.openInChrome(pairing.installUrl);
      } else if (await this.hooks.showUnpackedExtension?.()) {
        // Loading it unpacked fires the same "installed" link as the Store.
        return {
          status: "failed",
          error:
            "Flow in Chrome isn't in the Chrome Web Store yet. In Chrome, open chrome://extensions, turn on Developer mode, press Load unpacked and pick the folder that just opened. It connects by itself.",
        };
      } else {
        return {
          status: "failed",
          error: "Flow in Chrome isn't in the Chrome Web Store yet.",
        };
      }
      const paired = await this.waitFor((status) => status.connected, CONNECT_TIMEOUT_MS);
      return paired
        ? { status: "connected" }
        : { status: "failed", error: "Chrome didn't connect in time. Try again." };
    } catch (error) {
      console.warn("[FlowChrome] connect failed", error);
      return { status: "failed", error: "Couldn't connect Chrome. Try again." };
    }
  }

  private async createPairing(): Promise<Pairing> {
    const body = (await this.hooks.request("POST", PAIRING_PATH)) as Record<string, unknown>;
    if (typeof body?.code !== "string") throw new Error("No pairing code");
    this.pairing = {
      code: body.code,
      extensionId: typeof body.extensionId === "string" ? body.extensionId : null,
      installUrl: typeof body.installUrl === "string" ? body.installUrl : null,
    };
    return this.pairing;
  }

  /** Polls the status until `done` holds or time runs out. */
  private async waitFor(done: (status: FlowChromeStatus) => boolean, timeoutMs: number): Promise<boolean> {
    const sleep = this.hooks.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      await sleep(POLL_MS);
      const status = await this.status().catch(() => null);
      if (status && done(status)) return true;
    }
    return false;
  }
}

function pairPageUrl(extensionId: string, code: string): string {
  return `chrome-extension://${extensionId}/pair.html?code=${encodeURIComponent(code)}`;
}
