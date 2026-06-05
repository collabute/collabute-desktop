import {
  createServer,
  type Server,
  type IncomingMessage,
  type ServerResponse,
} from "http";
import { parse as parseUrl } from "url";

interface OAuthCallbackResult {
  code: string;
  state?: string;
}

/* ─────────────────────────────────────────────────────────
 * OAUTH CALLBACK PAGES — Design tokens (matches app index.css)
 *
 * Animation storyboard:
 *    0ms   card initial: opacity 0, scale 0.96
 *  150ms   card visible: opacity 1, scale 1 (ease-out)
 * ───────────────────────────────────────────────────────── */
const OAUTH_TOKENS = {
  bg: "#121212",
  card: "#1b1c1d",
  border: "#2a2a2a",
  muted: "#1e1e1e",
  fg: "#f5f5f5",
  mutedFg: "#a3a3a3",
  hintFg: "#737373",
  success: "#22c55e",
  successBg: "rgba(34, 197, 94, 0.15)",
  successBorder: "rgba(34, 197, 94, 0.3)",
  error: "#ef4444",
  errorBg: "rgba(239, 68, 68, 0.15)",
  errorBorder: "rgba(239, 68, 68, 0.3)",
  radius: "0.5rem",
  radiusSm: "0.375rem",
  cardAppearMs: 150,
} as const;

const successPage = `
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Connected to Collabute</title>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      body {
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        background: ${OAUTH_TOKENS.bg};
        min-height: 100vh;
        display: flex;
        justify-content: center;
        align-items: center;
        color: ${OAUTH_TOKENS.fg};
        -webkit-font-smoothing: antialiased;
      }
      .page { width: 100%; max-width: 420px; padding: 1.5rem; }
      .card {
        background: ${OAUTH_TOKENS.card};
        border: 1px solid ${OAUTH_TOKENS.border};
        border-radius: ${OAUTH_TOKENS.radius};
        overflow: hidden;
        animation: cardAppear ${OAUTH_TOKENS.cardAppearMs}ms ease-out forwards;
      }
      @keyframes cardAppear {
        from { opacity: 0; transform: scale(0.96); }
        to { opacity: 1; transform: scale(1); }
      }
      @media (prefers-reduced-motion: reduce) {
        .card { animation: none; }
      }
      .card-inner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 1rem 1.25rem;
        gap: 1rem;
      }
      .card-left { display: flex; align-items: center; gap: 1rem; }
      .icon-wrap {
        width: 2.5rem; height: 2.5rem;
        border-radius: 50%;
        display: flex; align-items: center; justify-content: center;
        flex-shrink: 0;
        font-size: 1.25rem; font-weight: 500;
        background: ${OAUTH_TOKENS.successBg};
        color: ${OAUTH_TOKENS.success};
        border: 1px solid ${OAUTH_TOKENS.successBorder};
      }
      .card-text { display: flex; flex-direction: column; gap: 0.125rem; }
      .card-title { font-size: 0.875rem; font-weight: 500; color: ${OAUTH_TOKENS.fg}; }
      .card-desc { font-size: 0.75rem; color: ${OAUTH_TOKENS.mutedFg}; line-height: 1.4; }
      .status-badge {
        font-size: 0.75rem; font-weight: 500;
        padding: 0.25rem 0.5rem;
        border-radius: ${OAUTH_TOKENS.radiusSm};
        background: ${OAUTH_TOKENS.successBg};
        color: ${OAUTH_TOKENS.success};
        border: 1px solid ${OAUTH_TOKENS.successBorder};
      }
      .hint {
        font-size: 0.8125rem;
        color: ${OAUTH_TOKENS.hintFg};
        padding: 0.875rem 1rem;
        background: ${OAUTH_TOKENS.muted};
        border-top: 1px solid ${OAUTH_TOKENS.border};
      }
      .actions { display: flex; flex-direction: column; gap: 0.5rem; margin-top: 1rem; }
      .btn {
        display: inline-flex; align-items: center; justify-content: center;
        padding: 0.5rem 1rem;
        border-radius: ${OAUTH_TOKENS.radius};
        font-size: 0.875rem; font-weight: 500;
        cursor: pointer;
        transition: background 0.15s ease, color 0.15s ease;
        text-decoration: none; border: none; width: 100%;
      }
      .btn-primary { background: #ffffff; color: #121212; }
      .btn-primary:hover { background: rgba(255, 255, 255, 0.9); }
    </style>
  </head>
  <body>
    <div class="page">
      <div class="card">
        <div class="card-inner">
          <div class="card-left">
            <div class="icon-wrap">✓</div>
            <div class="card-text">
              <span class="card-title">Google</span>
              <span class="card-desc">Google Calendar connected to your account.</span>
            </div>
          </div>
          <span class="status-badge">Connected</span>
        </div>
        <div class="hint">You can close this window and return to the app.</div>
      </div>
      <div class="actions">
        <button class="btn btn-primary" onclick="window.close()">Close Window</button>
      </div>
    </div>
  </body>
</html>
`;

const errorPage = (errorMessage: string) => {
  const safeError = errorMessage
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
  return `
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Connection Failed - Collabute</title>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      body {
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        background: ${OAUTH_TOKENS.bg};
        min-height: 100vh;
        display: flex;
        justify-content: center;
        align-items: center;
        color: ${OAUTH_TOKENS.fg};
        -webkit-font-smoothing: antialiased;
      }
      .page { width: 100%; max-width: 420px; padding: 1.5rem; }
      .card {
        background: ${OAUTH_TOKENS.card};
        border: 1px solid ${OAUTH_TOKENS.border};
        border-radius: ${OAUTH_TOKENS.radius};
        overflow: hidden;
        animation: cardAppear ${OAUTH_TOKENS.cardAppearMs}ms ease-out forwards;
      }
      @keyframes cardAppear {
        from { opacity: 0; transform: scale(0.96); }
        to { opacity: 1; transform: scale(1); }
      }
      @media (prefers-reduced-motion: reduce) {
        .card { animation: none; }
      }
      .card-inner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 1rem 1.25rem;
        gap: 1rem;
      }
      .card-left { display: flex; align-items: center; gap: 1rem; }
      .icon-wrap {
        width: 2.5rem; height: 2.5rem;
        border-radius: 50%;
        display: flex; align-items: center; justify-content: center;
        flex-shrink: 0;
        font-size: 1.25rem; font-weight: 500;
        background: ${OAUTH_TOKENS.errorBg};
        color: ${OAUTH_TOKENS.error};
        border: 1px solid ${OAUTH_TOKENS.errorBorder};
      }
      .card-text { display: flex; flex-direction: column; gap: 0.125rem; }
      .card-title { font-size: 0.875rem; font-weight: 500; color: ${OAUTH_TOKENS.fg}; }
      .card-desc { font-size: 0.75rem; color: ${OAUTH_TOKENS.mutedFg}; line-height: 1.4; }
      .status-badge {
        font-size: 0.75rem; font-weight: 500;
        padding: 0.25rem 0.5rem;
        border-radius: ${OAUTH_TOKENS.radiusSm};
        background: ${OAUTH_TOKENS.errorBg};
        color: ${OAUTH_TOKENS.error};
        border: 1px solid ${OAUTH_TOKENS.errorBorder};
      }
      .hint {
        font-size: 0.8125rem;
        color: ${OAUTH_TOKENS.hintFg};
        padding: 0.875rem 1rem;
        background: ${OAUTH_TOKENS.muted};
        border-top: 1px solid ${OAUTH_TOKENS.border};
      }
      .error-detail {
        font-size: 0.75rem;
        color: #fca5a5;
        padding: 0.5rem 0.75rem;
        background: rgba(239, 68, 68, 0.1);
        border: 1px solid rgba(239, 68, 68, 0.2);
        border-radius: ${OAUTH_TOKENS.radiusSm};
        margin: 0 1rem 0.875rem;
      }
      .actions { display: flex; flex-direction: column; gap: 0.5rem; margin-top: 1rem; }
      .btn {
        display: inline-flex; align-items: center; justify-content: center;
        padding: 0.5rem 1rem;
        border-radius: ${OAUTH_TOKENS.radius};
        font-size: 0.875rem; font-weight: 500;
        cursor: pointer;
        transition: background 0.15s ease, color 0.15s ease;
        text-decoration: none; border: none; width: 100%;
      }
      .btn-primary { background: #ffffff; color: #121212; }
      .btn-primary:hover { background: rgba(255, 255, 255, 0.9); }
    </style>
  </head>
  <body>
    <div class="page">
      <div class="card">
        <div class="card-inner">
          <div class="card-left">
            <div class="icon-wrap">✕</div>
            <div class="card-text">
              <span class="card-title">Google</span>
              <span class="card-desc">We couldn't connect your account.</span>
            </div>
          </div>
          <span class="status-badge">Failed</span>
        </div>
        <div class="error-detail">${safeError}</div>
        <div class="hint">Please close this window and try again from the app.</div>
      </div>
      <div class="actions">
        <button class="btn btn-primary" onclick="window.close()">Close Window</button>
      </div>
    </div>
  </body>
</html>
`;
};

/**
 * Local HTTP server for receiving desktop OAuth callbacks (Google + Microsoft
 * calendar). Native apps cannot expose a public redirect endpoint, so both
 * providers use a loopback redirect URI (RFC 8252). The server binds to a
 * random port on 127.0.0.1 and resolves once the provider redirects back with
 * an authorization code.
 */
export class OAuthCallbackServer {
  private server: Server | null = null;
  private port: number | null = null;

  /**
   * Start the callback server on a random available port
   * @returns The redirect URI to use for OAuth
   */
  async start(): Promise<string> {
    return new Promise((resolve, reject) => {
      this.server = createServer();

      this.server.on("error", (error) => {
        console.error("[OAuthCallbackServer] Server error:", error);
        reject(error);
      });

      // Listen on port 0 to get a random available port.
      // Bind to the literal IPv4 loopback (127.0.0.1) — never the "localhost"
      // hostname — so there is no DNS resolution and no IPv4/IPv6 dual-stack
      // ambiguity (Node may resolve "localhost" to ::1 first, leaving the
      // server unreachable for browsers that pick 127.0.0.1).
      // Microsoft Entra ignores the port for loopback redirect URIs but matches
      // scheme/host/path literally, so register http://127.0.0.1/callback.
      this.server.listen(0, "127.0.0.1", () => {
        const address = this.server?.address();
        if (typeof address === "object" && address !== null) {
          this.port = address.port;
          const redirectUri = `http://127.0.0.1:${this.port}/callback`;
          console.log(`[OAuthCallbackServer] Started on ${redirectUri}`);
          resolve(redirectUri);
        } else {
          reject(new Error("Failed to get server address"));
        }
      });
    });
  }

  /**
   * Wait for the OAuth callback
   * @param timeoutMs Timeout in milliseconds (default 5 minutes)
   * @returns The authorization code and state
   */
  waitForCallback(timeoutMs = 5 * 60 * 1000): Promise<OAuthCallbackResult> {
    return new Promise((resolve, reject) => {
      if (!this.server) {
        reject(new Error("Server not started"));
        return;
      }

      const timeout = setTimeout(() => {
        this.stop();
        reject(new Error("OAuth callback timeout"));
      }, timeoutMs);

      const handleRequest = (req: IncomingMessage, res: ServerResponse) => {
        const parsedUrl = parseUrl(req.url ?? "", true);

        if (parsedUrl.pathname === "/callback") {
          const code = parsedUrl.query.code as string | undefined;
          const state = parsedUrl.query.state as string | undefined;
          const error = parsedUrl.query.error as string | undefined;

          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });

          if (error) {
            res.end(errorPage(error));
            clearTimeout(timeout);
            this.stop();
            reject(new Error(`OAuth error: ${error}`));
            return;
          }

          if (!code) {
            res.end(errorPage("No authorization code received"));
            clearTimeout(timeout);
            this.stop();
            reject(new Error("No authorization code received"));
            return;
          }

          // Success
          res.end(successPage);
          clearTimeout(timeout);
          this.stop();
          resolve({ code, state });
        } else {
          res.writeHead(404);
          res.end("Not found");
        }
      };

      this.server.on("request", handleRequest);
    });
  }

  /**
   * Get the redirect URI (only valid after start())
   */
  getRedirectUri(): string | null {
    if (!this.port) return null;
    return `http://127.0.0.1:${this.port}/callback`;
  }

  /**
   * Stop the server
   */
  stop(): void {
    if (this.server) {
      this.server.close();
      this.server = null;
      this.port = null;
      console.log("[OAuthCallbackServer] Stopped");
    }
  }
}
