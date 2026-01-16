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

// Collabute logo as inline SVG
const LOGO_SVG = `
<svg width="48" height="48" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
  <circle cx="50" cy="50" r="45" fill="url(#gradient)"/>
  <path d="M35 45 L45 55 L65 35" stroke="white" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <defs>
    <linearGradient id="gradient" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#8B5CF6"/>
      <stop offset="100%" style="stop-color:#6366F1"/>
    </linearGradient>
  </defs>
</svg>
`;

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
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        background: linear-gradient(135deg, #0a0a0a 0%, #171717 100%);
        min-height: 100vh;
        display: flex;
        justify-content: center;
        align-items: center;
        color: white;
      }

      .card {
        background: rgba(255, 255, 255, 0.03);
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 24px;
        padding: 48px;
        max-width: 420px;
        width: 90%;
        text-align: center;
        backdrop-filter: blur(20px);
      }

      .logo {
        margin-bottom: 24px;
      }

      .logo svg {
        filter: drop-shadow(0 4px 12px rgba(139, 92, 246, 0.3));
      }

      .success-icon {
        width: 64px;
        height: 64px;
        background: linear-gradient(135deg, #22c55e 0%, #16a34a 100%);
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        margin: 0 auto 24px;
        box-shadow: 0 8px 24px rgba(34, 197, 94, 0.3);
      }

      .success-icon svg {
        width: 32px;
        height: 32px;
      }

      h1 {
        font-size: 24px;
        font-weight: 600;
        margin-bottom: 12px;
        background: linear-gradient(135deg, #fff 0%, #a1a1aa 100%);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        background-clip: text;
      }

      p {
        color: #71717a;
        font-size: 15px;
        line-height: 1.6;
        margin-bottom: 8px;
      }

      .services {
        display: flex;
        justify-content: center;
        gap: 12px;
        margin: 24px 0;
      }

      .service-badge {
        display: flex;
        align-items: center;
        gap: 8px;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.1);
        padding: 8px 16px;
        border-radius: 100px;
        font-size: 13px;
        color: #d4d4d8;
      }

      .service-badge img {
        width: 18px;
        height: 18px;
      }

      .divider {
        height: 1px;
        background: rgba(255, 255, 255, 0.08);
        margin: 24px 0;
      }

      .hint {
        font-size: 13px;
        color: #52525b;
      }

      .brand {
        margin-top: 32px;
        font-size: 13px;
        color: #3f3f46;
      }

      .brand strong {
        color: #71717a;
      }
    </style>
  </head>
  <body>
    <div class="card">
      <div class="success-icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="20 6 9 17 4 12"></polyline>
        </svg>
      </div>

      <h1>Successfully Connected</h1>
      <p>Your Google account has been linked to Collabute.</p>

      <div class="services">
        <div class="service-badge">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <rect x="3" y="4" width="18" height="18" rx="2" stroke="#60a5fa" stroke-width="2"/>
            <line x1="3" y1="10" x2="21" y2="10" stroke="#60a5fa" stroke-width="2"/>
            <line x1="9" y1="4" x2="9" y2="10" stroke="#60a5fa" stroke-width="2"/>
          </svg>
          Calendar
        </div>
        <div class="service-badge">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <rect x="2" y="4" width="20" height="16" rx="2" stroke="#f87171" stroke-width="2"/>
            <polyline points="22,6 12,13 2,6" stroke="#f87171" stroke-width="2" fill="none"/>
          </svg>
          Gmail
        </div>
      </div>

      <div class="divider"></div>

      <p class="hint">You can close this window and return to the app.</p>

      <div class="brand">
        Powered by <strong>Collabute</strong>
      </div>
    </div>
  </body>
</html>
`;

const errorPage = (errorMessage: string) => `
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Connection Failed</title>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }

      body {
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        background: linear-gradient(135deg, #0a0a0a 0%, #171717 100%);
        min-height: 100vh;
        display: flex;
        justify-content: center;
        align-items: center;
        color: white;
      }

      .card {
        background: rgba(255, 255, 255, 0.03);
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 24px;
        padding: 48px;
        max-width: 420px;
        width: 90%;
        text-align: center;
        backdrop-filter: blur(20px);
      }

      .error-icon {
        width: 64px;
        height: 64px;
        background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%);
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        margin: 0 auto 24px;
        box-shadow: 0 8px 24px rgba(239, 68, 68, 0.3);
      }

      .error-icon svg {
        width: 32px;
        height: 32px;
      }

      h1 {
        font-size: 24px;
        font-weight: 600;
        margin-bottom: 12px;
        color: #fecaca;
      }

      p {
        color: #71717a;
        font-size: 15px;
        line-height: 1.6;
        margin-bottom: 8px;
      }

      .error-message {
        background: rgba(239, 68, 68, 0.1);
        border: 1px solid rgba(239, 68, 68, 0.2);
        border-radius: 12px;
        padding: 12px 16px;
        margin: 20px 0;
        font-size: 13px;
        color: #fca5a5;
        font-family: monospace;
      }

      .divider {
        height: 1px;
        background: rgba(255, 255, 255, 0.08);
        margin: 24px 0;
      }

      .hint {
        font-size: 13px;
        color: #52525b;
      }

      .brand {
        margin-top: 32px;
        font-size: 13px;
        color: #3f3f46;
      }

      .brand strong {
        color: #71717a;
      }
    </style>
  </head>
  <body>
    <div class="card">
      <div class="error-icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <line x1="18" y1="6" x2="6" y2="18"></line>
          <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>
      </div>

      <h1>Connection Failed</h1>
      <p>We couldn't connect your Google account.</p>

      <div class="error-message">${errorMessage}</div>

      <div class="divider"></div>

      <p class="hint">Please close this window and try again from the app.</p>

      <div class="brand">
        Powered by <strong>Collabute</strong>
      </div>
    </div>
  </body>
</html>
`;

/**
 * Local HTTP server for receiving OAuth callbacks.
 * Google OAuth for desktop apps requires localhost redirect URIs.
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

      // Listen on port 0 to get a random available port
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
