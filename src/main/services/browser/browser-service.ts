import {
  app,
  BrowserWindow,
  session as electronSession,
  shell,
  WebContentsView,
  type Session,
  type WebContents,
  type HandlerDetails,
  type WindowOpenHandlerResponse,
} from "electron";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { IPC_CHANNELS } from "../../../shared/types";
import type {
  BrowserState,
  BrowserTabState,
  BrowserViewBounds,
  FillReviewRequest,
} from "../../../shared/types/browser";
import { CdpAgentPage, type AgentPage } from "./agent-page";
import {
  chromeUserAgent,
  classifyNavigation,
  isOAuthPopupUrl,
  isPrivateNetworkUrl,
  normalizeAddress,
  originOf,
} from "./navigation-policy";

export const BROWSER_PARTITION = "persist:collabute-browser";

const BROADCAST_DEBOUNCE_MS = 50;
// A top-level navigation counts as the user's own only if it came from the
// browser chrome (address bar, back/forward/reload, new tab) or started within
// this long after their own click or keypress in the tab, with the agent idle.
const USER_INPUT_NAV_MS = 1_000;
const DEFAULT_BOUNDS: BrowserViewBounds = { x: 0, y: 0, width: 1024, height: 768 };

const ALLOWED_PERMISSIONS = new Set(["clipboard-sanitized-write", "fullscreen"]);

interface Tab {
  id: string;
  view: WebContentsView;
  page: CdpAgentPage | null;
  // Set by our IPC (address bar etc.); claimed by the next navigation start.
  chromeNavigationPending: boolean;
  lastUserInputAt: number;
  // Whether the navigation in progress / last committed was the user's own.
  userNavigation: boolean;
  agentDrivenUntil: number;
  // A private-network navigation blocked while the agent drove the tab.
  blockedAgentUrl: string | null;
}

/**
 * Tabs for the chat agent's built-in browser. Each tab is a WebContentsView
 * attached to the main window, all in one persistent session so sign-ins
 * survive restarts. Only the active tab's view is attached. Views survive the
 * main window hiding to the tray and are destroyed when it closes.
 */
export class BrowserService {
  private window: BrowserWindow | null = null;
  private browserSession: Session | null = null;
  private readonly tabs = new Map<string, Tab>();
  private activeTabId: string | null = null;
  private attachedView: WebContentsView | null = null;
  private bounds: BrowserViewBounds | null = null;
  private lastBounds: BrowserViewBounds | null = null;
  private agent: BrowserState["agent"] = { active: false, tabId: null, action: null };
  private broadcastTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly visibilityWaiters = new Set<() => void>();
  private readonly userOrigins = new Set<string>();
  private readonly conversationOrigins = new Map<string, Set<string>>();
  private readonly userStepTabs = new Set<string>();

  /** Called by main/index.ts for each main window it creates. Cheap: nothing is built until first use. */
  setMainWindow(window: BrowserWindow): void {
    this.window = window;
    window.once("closed", () => {
      if (this.window === window) this.destroyAll();
    });
    window.on("resize", () => {
      if (this.window === window && this.bounds) this.applyBounds();
    });
  }

  hasWindow(): boolean {
    return Boolean(this.window && !this.window.isDestroyed());
  }

  // ── session ────────────────────────────────────────────────────────────

  private getSession(): Session {
    if (this.browserSession) return this.browserSession;
    const ses = electronSession.fromPartition(BROWSER_PARTITION);
    const userAgent = chromeUserAgent(process.versions.chrome ?? "", process.platform);
    ses.setUserAgent(userAgent);

    ses.setPermissionRequestHandler((_wc, permission, callback, details) => {
      if (permission === "openExternal") {
        const url = (details as { externalURL?: string }).externalURL ?? "";
        callback(classifyNavigation(url) === "external");
        return;
      }
      callback(ALLOWED_PERMISSIONS.has(permission));
    });
    ses.setPermissionCheckHandler((_wc, permission) => ALLOWED_PERMISSIONS.has(permission));
    ses.setDevicePermissionHandler(() => false);
    ses.on("select-hid-device", (event, _details, callback) => {
      event.preventDefault();
      callback(null);
    });
    ses.on("select-serial-port", (event, _ports, _wc, callback) => {
      event.preventDefault();
      callback("");
    });
    ses.on("select-usb-device", (event, _details, callback) => {
      event.preventDefault();
      callback();
    });

    // Client hints otherwise advertise a bare Chromium build; match the UA.
    const major = (process.versions.chrome ?? "").split(".")[0];
    ses.webRequest.onBeforeSendHeaders((details, callback) => {
      const headers = details.requestHeaders;
      if (major && headers["sec-ch-ua"] !== undefined) {
        headers["sec-ch-ua"] =
          `"Chromium";v="${major}", "Google Chrome";v="${major}", "Not?A_Brand";v="99"`;
      }
      callback({ requestHeaders: headers });
    });

    ses.on("will-download", (_event, item) => {
      item.setSavePath(uniqueDownloadPath(item.getFilename()));
    });

    this.browserSession = ses;
    return ses;
  }

  // ── tabs ───────────────────────────────────────────────────────────────

  createTab(url?: string, options: { userInitiated?: boolean; activate?: boolean } = {}): string {
    if (!this.hasWindow()) throw new Error("The main window is not available.");
    const view = new WebContentsView({
      webPreferences: {
        session: this.getSession(),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
        spellcheck: true,
        // The agent keeps working while the window is hidden in the tray or
        // covered; throttled timers would stall page scripts mid-fill.
        backgroundThrottling: false,
      },
    });
    view.setBackgroundColor("#ffffff");
    view.setBounds(this.lastBounds ?? DEFAULT_BOUNDS);
    const tab: Tab = {
      id: randomUUID(),
      view,
      page: null,
      chromeNavigationPending: false,
      lastUserInputAt: 0,
      userNavigation: false,
      agentDrivenUntil: 0,
      blockedAgentUrl: null,
    };
    this.tabs.set(tab.id, tab);
    this.wireTab(tab);
    if (options.activate !== false || !this.activeTabId) this.activateTab(tab.id);

    const target = url ? normalizeAddress(url) : null;
    if (target && target !== "about:blank") {
      if (options.userInitiated) tab.chromeNavigationPending = true;
      void view.webContents.loadURL(target).catch(() => undefined);
    }
    this.scheduleBroadcast();
    return tab.id;
  }

  closeTab(tabId: string): void {
    const tab = this.tabs.get(tabId);
    if (!tab) return;
    const ids = [...this.tabs.keys()];
    const index = ids.indexOf(tabId);
    this.disposeTab(tab);
    if (this.activeTabId === tabId) {
      this.activeTabId = null;
      const remaining = [...this.tabs.keys()];
      const next = remaining[Math.min(index, remaining.length - 1)];
      if (next) this.activateTab(next);
    }
    this.scheduleBroadcast();
  }

  activateTab(tabId: string): void {
    const tab = this.tabs.get(tabId);
    if (!tab) throw new Error("Tab not found.");
    this.activeTabId = tabId;
    this.syncAttachedView();
    this.scheduleBroadcast();
  }

  getTab(tabId?: string | null): { id: string; webContents: WebContents } | null {
    const id = tabId ?? this.activeTabId;
    const tab = id ? this.tabs.get(id) : undefined;
    if (!tab || tab.view.webContents.isDestroyed()) return null;
    return { id: tab.id, webContents: tab.view.webContents };
  }

  getAgentPage(tabId: string): AgentPage | null {
    const tab = this.tabs.get(tabId);
    if (!tab || tab.view.webContents.isDestroyed()) return null;
    tab.page ??= new CdpAgentPage(tab.view.webContents);
    return tab.page;
  }

  /** Address bar: normalizes the input and marks the navigation as the user's own. */
  navigate(input: string, tabId?: string): void {
    const url = normalizeAddress(input);
    if (!url) throw new Error("Only web addresses can be opened here.");
    const tab = tabId ? this.tabs.get(tabId) : this.activeTab();
    if (!tab) {
      this.createTab(url, { userInitiated: true });
      return;
    }
    tab.chromeNavigationPending = true;
    tab.agentDrivenUntil = 0;
    void tab.view.webContents.loadURL(url).catch(() => undefined);
  }

  back(tabId?: string): void {
    const tab = tabId ? this.tabs.get(tabId) : this.activeTab();
    if (!tab || !tab.view.webContents.navigationHistory.canGoBack()) return;
    tab.chromeNavigationPending = true;
    tab.agentDrivenUntil = 0;
    tab.view.webContents.navigationHistory.goBack();
  }

  forward(tabId?: string): void {
    const tab = tabId ? this.tabs.get(tabId) : this.activeTab();
    if (!tab || !tab.view.webContents.navigationHistory.canGoForward()) return;
    tab.chromeNavigationPending = true;
    tab.agentDrivenUntil = 0;
    tab.view.webContents.navigationHistory.goForward();
  }

  reload(tabId?: string): void {
    const tab = tabId ? this.tabs.get(tabId) : this.activeTab();
    if (!tab) return;
    tab.chromeNavigationPending = true;
    tab.agentDrivenUntil = 0;
    tab.view.webContents.reload();
  }

  /**
   * Agent-driven navigations never add the origin to the user-approved set.
   * Sets (not extends) the window, so callers shorten it to a short tail when
   * their action finishes.
   */
  markAgentDriving(tabId: string, ms: number): void {
    const tab = this.tabs.get(tabId);
    if (tab) tab.agentDrivenUntil = Date.now() + ms;
  }

  /**
   * Hands a tab to the user for a step only they can do. Their navigations
   * count as their own and aren't subject to the agent's network limits.
   */
  setUserStep(tabId: string, active: boolean): void {
    const tab = this.tabs.get(tabId);
    if (active) {
      this.userStepTabs.add(tabId);
      if (tab) tab.agentDrivenUntil = 0;
    } else {
      this.userStepTabs.delete(tabId);
    }
  }

  /** Keyboard focus to the page so the user can type right away. */
  focusTab(tabId: string): void {
    const tab = this.tabs.get(tabId);
    if (tab && !tab.view.webContents.isDestroyed()) tab.view.webContents.focus();
  }

  /** When the user last clicked or typed in the tab (0 if never). */
  lastUserInputAt(tabId: string): number {
    return this.tabs.get(tabId)?.lastUserInputAt ?? 0;
  }

  isLoading(tabId: string): boolean {
    const tab = this.tabs.get(tabId);
    return Boolean(tab && !tab.view.webContents.isDestroyed() && tab.view.webContents.isLoading());
  }

  /** Calls `onChange` when the tab finishes loading or changes URL in-page. */
  watchPageChanges(tabId: string, onChange: () => void): () => void {
    const tab = this.tabs.get(tabId);
    if (!tab || tab.view.webContents.isDestroyed()) return () => undefined;
    const wc = tab.view.webContents;
    wc.on("did-stop-loading", onChange);
    wc.on("did-navigate-in-page", onChange);
    return () => {
      if (wc.isDestroyed()) return;
      wc.removeListener("did-stop-loading", onChange);
      wc.removeListener("did-navigate-in-page", onChange);
    };
  }

  /** Returns and clears a private-network navigation blocked during agent activity. */
  takeBlockedAgentNavigation(tabId: string): string | null {
    const tab = this.tabs.get(tabId);
    if (!tab) return null;
    const blocked = tab.blockedAgentUrl;
    tab.blockedAgentUrl = null;
    return blocked;
  }

  /**
   * Waits for a navigation the agent may have triggered: up to `startMs` for
   * one to begin, then up to `maxMs` overall for loading to stop.
   */
  /** Whether the tab is loading a page (a click that navigated). */
  isTabLoading(tabId: string): boolean {
    const wc = this.tabs.get(tabId)?.view.webContents;
    return Boolean(wc && !wc.isDestroyed() && wc.isLoading());
  }

  async waitForSettle(tabId: string, startMs: number, maxMs: number): Promise<void> {
    const tab = this.tabs.get(tabId);
    if (!tab) return;
    const wc = tab.view.webContents;
    const startUrl = wc.getURL();
    const deadline = Date.now() + maxMs;
    const startDeadline = Date.now() + startMs;
    while (Date.now() < startDeadline && !wc.isDestroyed()) {
      if (wc.isLoading() || wc.getURL() !== startUrl) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    while (Date.now() < deadline && !wc.isDestroyed() && wc.isLoading()) {
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
  }

  private activeTab(): Tab | undefined {
    return this.activeTabId ? this.tabs.get(this.activeTabId) : undefined;
  }

  private wireTab(tab: Tab): void {
    const wc = tab.view.webContents;
    const refresh = () => this.scheduleBroadcast();

    wc.setWindowOpenHandler((details) => this.handleWindowOpen(tab, details));
    wc.on("did-create-window", (child, details) => {
      this.wirePopup(child, details.url);
    });

    wc.on("will-navigate", (event) => {
      // Fires before did-start-navigation, so judge this navigation directly.
      this.enforceNavigation(tab, event.url, this.isUserNavigationStart(tab), () =>
        event.preventDefault()
      );
    });
    wc.on("will-redirect", (event) => {
      if (event.isMainFrame) {
        this.enforceNavigation(tab, event.url, tab.userNavigation, () => event.preventDefault());
      }
    });

    wc.on("input-event", (_event, input) => {
      if (
        (input.type === "mouseDown" || input.type === "keyDown" || input.type === "rawKeyDown") &&
        !this.isAgentDriving(tab)
      ) {
        tab.lastUserInputAt = Date.now();
      }
    });

    // Decide once, when a top-level navigation starts, whether it is the
    // user's own; redirects inherit that, later page-initiated
    // navigations (JS redirects, meta refresh) don't.
    wc.on("did-start-navigation", (event) => {
      if (!event.isMainFrame || event.isSameDocument) return;
      tab.userNavigation = this.isUserNavigationStart(tab);
      tab.chromeNavigationPending = false;
    });

    wc.on("did-navigate", (_event, url) => {
      if (tab.userNavigation && !this.isAgentDriving(tab)) {
        const origin = originOf(url);
        if (origin) this.userOrigins.add(origin);
      }
      refresh();
    });
    wc.on("did-navigate-in-page", refresh);
    wc.on("did-start-loading", refresh);
    wc.on("did-stop-loading", refresh);
    wc.on("page-title-updated", refresh);
    wc.on("did-fail-load", refresh);
    wc.on("render-process-gone", refresh);
    wc.on("destroyed", () => {
      if (this.tabs.get(tab.id) === tab) {
        this.tabs.delete(tab.id);
        if (this.activeTabId === tab.id) this.activeTabId = null;
        if (this.attachedView === tab.view) this.attachedView = null;
        this.scheduleBroadcast();
      }
    });
  }

  private isAgentDriving(tab: Tab): boolean {
    // While the agent waits for the user (sign-in, captcha), the tab is theirs.
    if (this.userStepTabs.has(tab.id)) return false;
    return (this.agent.active && this.agent.tabId === tab.id) || Date.now() < tab.agentDrivenUntil;
  }

  private isUserNavigationStart(tab: Tab): boolean {
    // During a user step (sign-in etc.) every navigation in the tab is theirs.
    if (this.userStepTabs.has(tab.id)) return true;
    if (this.isAgentDriving(tab)) return false;
    return tab.chromeNavigationPending || Date.now() - tab.lastUserInputAt <= USER_INPUT_NAV_MS;
  }

  private enforceNavigation(
    tab: Tab,
    url: string,
    byUser: boolean,
    prevent: () => void
  ): void {
    const decision = classifyNavigation(url);
    if (decision === "allow") {
      // The agent never reaches into localhost or private networks, even
      // through a page redirect. Staying on the private site the user opened
      // is fine, and the user's own navigations aren't restricted.
      if (
        !byUser &&
        this.isAgentDriving(tab) &&
        isPrivateNetworkUrl(url) &&
        originOf(url) !== originOf(tab.view.webContents.getURL())
      ) {
        tab.blockedAgentUrl = url;
        prevent();
      }
      return;
    }
    prevent();
    if (decision === "external") void shell.openExternal(url);
  }

  // Popups open as tabs; sign-in popups that need window.opener stay real
  // child windows in the same session.
  private handleWindowOpen(tab: Tab, details: HandlerDetails): WindowOpenHandlerResponse {
    const { url } = details;
    if (url === "about:blank" || isOAuthPopupUrl(url)) {
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          width: 520,
          height: 720,
          parent: this.window ?? undefined,
          autoHideMenuBar: true,
          webPreferences: {
            session: this.getSession(),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
          },
        },
      };
    }
    const decision = classifyNavigation(url);
    if (decision === "allow") {
      // Only a popup right after the user's own click or keypress is theirs.
      const userInitiated =
        !this.isAgentDriving(tab) && Date.now() - tab.lastUserInputAt <= USER_INPUT_NAV_MS;
      if (
        !userInitiated &&
        this.isAgentDriving(tab) &&
        isPrivateNetworkUrl(url) &&
        originOf(url) !== originOf(tab.view.webContents.getURL())
      ) {
        tab.blockedAgentUrl = url;
        return { action: "deny" };
      }
      const id = this.createTab(undefined, { activate: true });
      const opened = this.tabs.get(id);
      if (opened) {
        if (userInitiated) opened.chromeNavigationPending = true;
        else if (this.isAgentDriving(tab)) opened.agentDrivenUntil = Date.now() + 10_000;
        void opened.view.webContents.loadURL(url).catch(() => undefined);
      }
    } else if (decision === "external") {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  }

  private wirePopup(child: BrowserWindow, initialUrl: string): void {
    const wc = child.webContents;
    let oauth = isOAuthPopupUrl(initialUrl);
    wc.setWindowOpenHandler(({ url }) => {
      if (classifyNavigation(url) === "allow") this.createTab(url);
      return { action: "deny" };
    });
    wc.on("will-navigate", (event) => {
      const decision = classifyNavigation(event.url);
      if (decision !== "allow") {
        event.preventDefault();
        if (decision === "external") void shell.openExternal(event.url);
        return;
      }
      // A blank popup that turns out not to be a sign-in flow becomes a tab.
      if (!oauth) {
        if (isOAuthPopupUrl(event.url)) {
          oauth = true;
          return;
        }
        event.preventDefault();
        this.createTab(event.url);
        child.close();
      }
    });
  }

  // ── view placement ─────────────────────────────────────────────────────

  /** Window-relative page-area bounds from the renderer; null hides the view. */
  setBounds(bounds: BrowserViewBounds | null): void {
    if (bounds) {
      // The renderer measures CSS px; views are placed in DIPs. They differ
      // when the app UI is zoomed (Cmd +/-).
      const zoom =
        this.window && !this.window.isDestroyed() ? this.window.webContents.getZoomFactor() || 1 : 1;
      const next = {
        x: Math.round(bounds.x * zoom),
        y: Math.round(bounds.y * zoom),
        width: Math.max(0, Math.round(bounds.width * zoom)),
        height: Math.max(0, Math.round(bounds.height * zoom)),
      };
      this.bounds = next;
      this.lastBounds = next;
    } else {
      this.bounds = null;
    }
    this.applyBounds();
    this.syncAttachedView();
    if (this.isPaneVisible()) {
      for (const resolve of this.visibilityWaiters) resolve();
      this.visibilityWaiters.clear();
    }
  }

  private applyBounds(): void {
    if (!this.lastBounds) return;
    let bounds = this.lastBounds;
    if (this.window && !this.window.isDestroyed()) {
      const [width, height] = this.window.getContentSize();
      bounds = {
        x: bounds.x,
        y: bounds.y,
        width: Math.max(0, Math.min(bounds.width, width - bounds.x)),
        height: Math.max(0, Math.min(bounds.height, height - bounds.y)),
      };
    }
    // Hidden tabs keep the same size so their layout is ready when shown.
    for (const tab of this.tabs.values()) tab.view.setBounds(bounds);
  }

  private syncAttachedView(): void {
    if (!this.window || this.window.isDestroyed()) return;
    const tab = this.activeTab();
    const wanted = this.bounds && tab ? tab.view : null;
    if (this.attachedView === wanted) return;
    if (this.attachedView) {
      try {
        this.window.contentView.removeChildView(this.attachedView);
      } catch {
        /* view already gone */
      }
    }
    if (wanted) this.window.contentView.addChildView(wanted);
    this.attachedView = wanted;
  }

  isPaneVisible(): boolean {
    return Boolean(this.bounds && this.attachedView);
  }

  /** Asks the renderer to open the pane and waits up to `timeoutMs` for bounds. */
  async ensureVisible(timeoutMs: number): Promise<boolean> {
    if (this.isPaneVisible()) return true;
    this.send(IPC_CHANNELS.BROWSER_REVEAL_REQUEST);
    return new Promise<boolean>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        resolve(true);
      };
      const timer = setTimeout(() => {
        this.visibilityWaiters.delete(done);
        resolve(this.isPaneVisible());
      }, timeoutMs);
      this.visibilityWaiters.add(done);
    });
  }

  // ── agent state, origins, renderer events ──────────────────────────────

  setAgentState(agent: BrowserState["agent"]): void {
    this.agent = agent;
    this.scheduleBroadcast();
  }

  /** Writes are allowed on origins the user opened or approved in this conversation. */
  isWriteAllowed(conversationId: string, origin: string | null): boolean {
    if (!origin) return false;
    return this.userOrigins.has(origin) || Boolean(this.conversationOrigins.get(conversationId)?.has(origin));
  }

  approveOrigin(conversationId: string, origin: string | null): void {
    if (!origin) return;
    let set = this.conversationOrigins.get(conversationId);
    if (!set) {
      set = new Set();
      this.conversationOrigins.set(conversationId, set);
    }
    set.add(origin);
  }

  sendFillReview(request: FillReviewRequest): boolean {
    return this.send(IPC_CHANNELS.BROWSER_FILL_REVIEW, request);
  }

  sendFillReviewEnded(reviewId: string): void {
    this.send(IPC_CHANNELS.BROWSER_FILL_REVIEW_ENDED, reviewId);
  }

  getState(): BrowserState {
    const tabs: BrowserTabState[] = [];
    for (const tab of this.tabs.values()) {
      const wc = tab.view.webContents;
      if (wc.isDestroyed()) continue;
      const url = wc.getURL();
      tabs.push({
        tabId: tab.id,
        url: url === "about:blank" ? "" : url,
        title: wc.getTitle() || "",
        loading: wc.isLoading(),
        canGoBack: wc.navigationHistory.canGoBack(),
        canGoForward: wc.navigationHistory.canGoForward(),
      });
    }
    return { tabs, activeTabId: this.activeTabId, agent: { ...this.agent } };
  }

  private send(channel: string, payload?: unknown): boolean {
    const window = this.window;
    if (!window || window.isDestroyed() || window.webContents.isDestroyed()) return false;
    window.webContents.send(channel, payload);
    return true;
  }

  private scheduleBroadcast(): void {
    if (this.broadcastTimer) return;
    this.broadcastTimer = setTimeout(() => {
      this.broadcastTimer = null;
      this.send(IPC_CHANNELS.BROWSER_STATE, this.getState());
    }, BROADCAST_DEBOUNCE_MS);
  }

  private disposeTab(tab: Tab): void {
    this.tabs.delete(tab.id);
    if (this.attachedView === tab.view) {
      if (this.window && !this.window.isDestroyed()) {
        try {
          this.window.contentView.removeChildView(tab.view);
        } catch {
          /* already removed */
        }
      }
      this.attachedView = null;
    }
    tab.page?.dispose();
    if (!tab.view.webContents.isDestroyed()) tab.view.webContents.close();
  }

  private destroyAll(): void {
    for (const tab of [...this.tabs.values()]) this.disposeTab(tab);
    this.activeTabId = null;
    this.attachedView = null;
    this.bounds = null;
    this.window = null;
    for (const resolve of this.visibilityWaiters) resolve();
    this.visibilityWaiters.clear();
    if (this.broadcastTimer) {
      clearTimeout(this.broadcastTimer);
      this.broadcastTimer = null;
    }
  }
}

function uniqueDownloadPath(filename: string): string {
  const dir = app.getPath("downloads");
  const safe = path.basename(filename || "download");
  const ext = path.extname(safe);
  const stem = safe.slice(0, safe.length - ext.length) || "download";
  let candidate = path.join(dir, safe);
  for (let n = 1; fs.existsSync(candidate) && n < 1000; n += 1) {
    candidate = path.join(dir, `${stem} (${n})${ext}`);
  }
  return candidate;
}

export const browserService = new BrowserService();
