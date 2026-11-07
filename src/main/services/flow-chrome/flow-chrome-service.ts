import {
  parseFlowChromeStatus,
  type FlowChromeConnectResult,
  type FlowChromeStatus,
} from "../../../shared/flow-chrome";

export interface FlowChromeHooks {
  /** Authenticated API call; resolves the parsed JSON body or throws. */
  request: (method: "GET" | "POST", path: string, body?: unknown) => Promise<unknown>;
  /** Opens a URL in the user's browser; no URL just brings the browser up. */
  openInBrowser: (url?: string) => Promise<void>;
  onStatus?: (status: FlowChromeStatus) => void;
  /**
   * Dev builds before the Store listing: shows the built extension folder so
   * it can be loaded unpacked. Resolves false when there's none.
   */
  showUnpackedExtension?: () => Promise<boolean>;
  /**
   * The ID of the extension the user actually has, as it reported itself in
   * its `installed` link (a Store install, an unpacked build, any Chromium
   * browser). Kept across launches.
   */
  extensionId?: {
    get: () => string | null;
    set: (id: string | null) => void;
  };
  /**
   * A pairing link arrived while the user wasn't connecting from the app
   * (any web page can open a collabute:// link): ask before pairing. No hook
   * means no.
   */
  confirmPairing?: () => Promise<boolean>;
  sleep?: (ms: number) => Promise<void>;
}

const POLL_MS = 2_000;
/** Installing from the Store and pressing two buttons takes a minute or two. */
const CONNECT_TIMEOUT_MS = 5 * 60_000;
const STATUS_PATH = "/api/browser-companion";
const PRESENCE_PATH = "/api/chat/browser-status";
/**
 * A paired extension comes back within this once its browser runs: at
 * startup at once, otherwise on its 30s keepalive alarm.
 */
const RECONNECT_WAIT_MS = 45_000;
const PAIRING_PATH = "/api/browser-companion/agent/pairings";
/**
 * Just paired, the browser's live connection shows up in presence a moment
 * after the API says paired. Polls to wait for it (about 16s) before calling
 * the connect done.
 */
export const SETTLE_POLLS = 8;
/** Still not online after that: look again once its keepalive has had a go. */
const LATE_CHECKS_MS = [30_000, 30_000];

export const PAIRED_BUT_OFFLINE_ERROR =
  "Flow is paired, but your browser isn't answering. Open the browser Flow is in. If it still doesn't connect, click the Flow button in its toolbar and press Connect.";
export const PAIRED_BUT_GONE_ERROR =
  "Flow is paired, but your browser isn't answering. Open the browser Flow is in. If you removed Flow, add it again from the Chrome Web Store page that just opened; it connects by itself.";
export const PAIR_PAGE_TIMEOUT_ERROR =
  "Your browser didn't connect. Click the Flow button in your browser's toolbar and press Connect, or add Flow from the Chrome Web Store.";

interface Pairing {
  code: string;
  extensionId: string | null;
  installUrl: string | null;
}

/**
 * Connect Chrome: gets Flow in Chrome installed and paired with as few clicks
 * as possible.
 *
 * - Paired but offline: bring the browser up and wait for the extension to
 *   reconnect. Never pair again here: that can't fix a closed browser, and a
 *   pair page for an extension ID the browser doesn't have is blocked
 *   (ERR_BLOCKED_BY_CLIENT).
 * - Not paired, and the extension told us its ID before: open its own pair
 *   page with a fresh code. One click: "Let Flow work on websites".
 * - Otherwise: open its Chrome Web Store page. After "Add to Chrome", the
 *   extension opens `collabute://flow-chrome/installed?ext=<id>`; the desktop
 *   makes the pairing code for the nonce in that link, and the extension's
 *   own page collects it (installedFrom). Works in any Chromium browser.
 *
 * The pair page is only ever built from the ID the extension reported, never
 * from the Store listing's ID: an unpacked build, or the extension in a
 * browser other than the default one, has a different ID or isn't there.
 *
 * Done once the API reports it connected.
 */
export class FlowChromeService {
  private connecting: Promise<FlowChromeConnectResult> | null = null;
  /** The user pressed Connect in the app (not a pairing link on its own). */
  private userConnecting = false;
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
    if (!this.connecting) {
      this.userConnecting = true;
      this.connecting = this.runConnect().finally(() => {
        this.connecting = null;
        this.pairing = null;
        this.userConnecting = false;
      });
    }
    return this.connecting;
  }

  /**
   * The extension asked to be paired (just installed, or Connect in its
   * toolbar button). With a nonce its own page collects the code; without
   * (older builds) the desktop opens its pair page in the default browser.
   */
  async installedFrom(extensionId: string, nonce: string | null): Promise<void> {
    // Any web page can open this link. Without a Connect in progress, a code
    // made for its nonce would pair whoever holds the nonce: ask first.
    if (!this.userConnecting && !((await this.hooks.confirmPairing?.()) ?? false)) {
      console.warn("[FlowChrome] pairing link ignored (not confirmed)");
      return;
    }
    this.hooks.extensionId?.set(extensionId);
    if (nonce) {
      await this.createPairing(nonce);
    } else {
      const pairing = this.pairing ?? (await this.createPairing());
      await this.hooks.openInBrowser(pairPageUrl(extensionId, pairing.code));
    }
    // Installed from the Store on its own: track the pairing like a connect.
    this.connecting ??= this.waitFor((status) => status.connected, CONNECT_TIMEOUT_MS)
      .then((paired): Promise<FlowChromeConnectResult> | FlowChromeConnectResult =>
        paired
          ? this.settle(paired)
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
        // Paired, but the browser is closed (or the extension is asleep):
        // opening the browser brings it back without pairing again.
        await this.hooks.openInBrowser();
        const back = await this.waitFor((status) => status.online, RECONNECT_WAIT_MS);
        if (back) return { status: "connected" };
        // Maybe it was removed: the Store page is the way back (a new
        // install pairs itself and replaces this pairing).
        const installUrl = before.installUrl;
        if (installUrl) await this.hooks.openInBrowser(installUrl);
        return {
          status: "failed",
          error: installUrl ? PAIRED_BUT_GONE_ERROR : PAIRED_BUT_OFFLINE_ERROR,
        };
      }

      const pairing = await this.createPairing();
      const knownId = this.hooks.extensionId?.get() ?? null;
      if (knownId) {
        await this.hooks.openInBrowser(pairPageUrl(knownId, pairing.code));
        const paired = await this.waitFor((status) => status.connected, CONNECT_TIMEOUT_MS);
        if (paired) return this.settle(paired);
        // Probably removed, or in another browser: next time, the Store.
        this.hooks.extensionId?.set(null);
        return { status: "failed", error: PAIR_PAGE_TIMEOUT_ERROR };
      }
      if (pairing.installUrl) {
        await this.hooks.openInBrowser(pairing.installUrl);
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
        ? this.settle(paired)
        : { status: "failed", error: "Chrome didn't connect in time. Try again." };
    } catch (error) {
      console.warn("[FlowChrome] connect failed", error);
      return { status: "failed", error: "Couldn't connect Chrome. Try again." };
    }
  }

  private async createPairing(nonce?: string): Promise<Pairing> {
    const body = (await this.hooks.request(
      "POST",
      PAIRING_PATH,
      nonce ? { nonce } : undefined
    )) as Record<string, unknown>;
    if (typeof body?.code !== "string") throw new Error("No pairing code");
    this.pairing = {
      code: body.code,
      extensionId: typeof body.extensionId === "string" ? body.extensionId : null,
      installUrl: typeof body.installUrl === "string" ? body.installUrl : null,
    };
    return this.pairing;
  }

  /**
   * Polls the status until `done` holds or time runs out; resolves the status
   * that did it, or null.
   */
  private async waitFor(
    done: (status: FlowChromeStatus) => boolean,
    timeoutMs: number
  ): Promise<FlowChromeStatus | null> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      await this.sleep(POLL_MS);
      const status = await this.status().catch(() => null);
      if (status && done(status)) return status;
    }
    return null;
  }

  /**
   * Paired: waits a little for the browser to show as online, publishing each
   * status, so the app doesn't end on "paired but offline" (which offers
   * Reconnect). The app reads the status once per screen, so if it's still
   * not online, a couple of later checks publish it when it is. Connected
   * either way.
   */
  private async settle(status: FlowChromeStatus | null): Promise<FlowChromeConnectResult> {
    // Paired: a pairing link from now on is not part of this connect.
    this.userConnecting = false;
    this.pairing = null;
    for (let poll = 0; !status?.online && poll < SETTLE_POLLS; poll += 1) {
      await this.sleep(POLL_MS);
      status = await this.status().catch(() => null);
    }
    if (!status?.online) void this.lateChecks();
    return { status: "connected" };
  }

  private async lateChecks(): Promise<void> {
    for (const wait of LATE_CHECKS_MS) {
      await this.sleep(wait);
      const status = await this.status().catch(() => null);
      if (status?.online) return;
    }
  }

  private sleep(ms: number): Promise<void> {
    return (this.hooks.sleep ?? ((wait: number) => new Promise<void>((r) => setTimeout(r, wait))))(ms);
  }
}

function pairPageUrl(extensionId: string, code: string): string {
  return `chrome-extension://${extensionId}/pair.html?code=${encodeURIComponent(code)}`;
}
