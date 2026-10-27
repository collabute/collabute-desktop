import {
  parseCloudBrowserStatus,
  publicCloudBrowserStatus,
  type CloudBrowserConnectResult,
  type CloudBrowserStatus,
} from "../../../shared/cloud-browser";
import type { StreamWindowOptions, StreamWindowOutcome } from "./stream-window";

export interface CloudBrowserHooks {
  /** Authenticated API call; resolves the parsed JSON body or throws. */
  request: (method: "GET" | "POST" | "DELETE", path: string) => Promise<unknown>;
  openWindow: (options: StreamWindowOptions) => {
    outcome: Promise<StreamWindowOutcome>;
    close: () => void;
  };
  /** Status changes, for Settings (never carries the stream URL). */
  onStatus: (status: CloudBrowserStatus) => void;
  sleep?: (ms: number) => Promise<void>;
}

const POLL_MS = 1_500;
/** A VM from a snapshot is up in seconds; the first base image build takes ~30s. */
const OPEN_TIMEOUT_MS = 3 * 60_000;
const SAVE_TIMEOUT_MS = 6 * 60_000;

/**
 * Connect sites and Watch on the desktop: asks the API for a cloud browser
 * session, shows its stream in a window, and saves or cancels it.
 */
export class CloudBrowserService {
  private connecting: Promise<CloudBrowserConnectResult> | null = null;
  private closeOpenWindow: (() => void) | null = null;
  /** Forget ran while a connect was open; that connect ends quietly. */
  private forgotten = false;

  constructor(private readonly hooks: CloudBrowserHooks) {}

  async status(): Promise<CloudBrowserStatus> {
    const status = parseCloudBrowserStatus(
      await this.hooks.request("GET", "/api/agent-sandbox")
    );
    return publicCloudBrowserStatus(status);
  }

  /** The whole Connect sites flow; a second call joins the one running. */
  connect(): Promise<CloudBrowserConnectResult> {
    this.connecting ??= this.runConnect().finally(() => {
      this.connecting = null;
      this.forgotten = false;
    });
    return this.connecting;
  }

  async forget(): Promise<CloudBrowserStatus> {
    if (this.connecting) this.forgotten = true;
    this.closeOpenWindow?.();
    const status = parseCloudBrowserStatus(
      await this.hooks.request("DELETE", "/api/agent-sandbox")
    );
    this.publish(status);
    return publicCloudBrowserStatus(status);
  }

  /** Shows a running job's browser. False when it has none (any more). */
  async watch(jobId: string, title: string): Promise<boolean> {
    const body = (await this.hooks
      .request("GET", `/api/agent-jobs/${encodeURIComponent(jobId)}/watch`)
      .catch(() => null)) as { url?: unknown } | null;
    const url = typeof body?.url === "string" ? body.url : null;
    if (!url || !/^https:\/\//.test(url)) return false;
    this.hooks.openWindow({
      url,
      title: `Flow: ${title}`,
      hint: `Watching Flow work on "${title}". It keeps going when you close this.`,
      mode: "watch",
    });
    return true;
  }

  private async runConnect(): Promise<CloudBrowserConnectResult> {
    try {
      let status = parseCloudBrowserStatus(
        await this.hooks.request("POST", "/api/agent-sandbox/connect")
      );
      this.publish(status);
      if (!status.available) {
        return { status: "failed", error: "The cloud browser isn't available yet." };
      }
      status = await this.waitFor(
        status,
        (s) => s.state === "open" && Boolean(s.desktopUrl),
        OPEN_TIMEOUT_MS
      );
      if (status.state !== "open" || !status.desktopUrl) {
        // Still starting when we gave up: don't leave the VM running.
        if (status.state === "starting" || status.state === "open") {
          await this.cancelSession();
        }
        return {
          status: "failed",
          error: status.error ?? "The cloud browser didn't start. Try again.",
        };
      }

      const window = this.hooks.openWindow({
        url: status.desktopUrl,
        title: "Connect sites",
        hint: "Sign in to the sites Flow should use for you, then press Done.",
        mode: "connect",
      });
      this.closeOpenWindow = window.close;
      const outcome = await window.outcome;
      this.closeOpenWindow = null;

      if (outcome !== "done") {
        // Forget already ended the session on the server.
        if (!this.forgotten) await this.cancelSession();
        return { status: "cancelled" };
      }

      status = parseCloudBrowserStatus(
        await this.hooks.request("POST", "/api/agent-sandbox/connect/finish")
      );
      this.publish(status);
      status = await this.waitFor(
        status,
        (s) => s.state !== "saving",
        SAVE_TIMEOUT_MS
      );
      return status.state === "ready" && !status.error
        ? { status: "connected" }
        : {
            status: "failed",
            error: status.error ?? "Couldn't save your sign-ins. Try again.",
          };
    } catch (error) {
      console.warn("[CloudBrowser] connect failed", error);
      return {
        status: "failed",
        error: "Couldn't reach the cloud browser. Try again.",
      };
    }
  }

  private async cancelSession(): Promise<void> {
    const status = await this.hooks
      .request("POST", "/api/agent-sandbox/connect/cancel")
      .catch(() => null);
    if (status) this.publish(parseCloudBrowserStatus(status));
  }

  /** Polls the status until `done` holds, it settles elsewhere, or time runs out. */
  private async waitFor(
    first: CloudBrowserStatus,
    done: (status: CloudBrowserStatus) => boolean,
    timeoutMs: number
  ): Promise<CloudBrowserStatus> {
    const sleep =
      this.hooks.sleep ??
      ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
    const deadline = Date.now() + timeoutMs;
    let status = first;
    while (!done(status)) {
      // Not in a session any more: it failed or was cancelled elsewhere.
      if (status.state !== "starting" && status.state !== "saving" && status.state !== "open") {
        return status;
      }
      if (Date.now() > deadline) return status;
      await sleep(POLL_MS);
      status = parseCloudBrowserStatus(
        await this.hooks.request("GET", "/api/agent-sandbox")
      );
      this.publish(status);
    }
    return status;
  }

  private publish(status: CloudBrowserStatus): void {
    this.hooks.onStatus(publicCloudBrowserStatus(status));
  }
}
