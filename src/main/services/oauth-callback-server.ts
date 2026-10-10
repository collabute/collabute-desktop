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

/** Which account the browser just signed in to. Drives the page copy. */
export type OAuthCallbackProvider = "google" | "microsoft";

export interface OAuthCallbackServerOptions {
  /** Leave unset and the pages stay neutral rather than guess a provider. */
  provider?: OAuthCallbackProvider;
}

interface ProviderCopy {
  /** "Signed in with …" */
  account: string | null;
  /** Eyebrow and body: the thing being connected. */
  calendar: string;
}

const PROVIDER_COPY: Record<OAuthCallbackProvider | "unknown", ProviderCopy> = {
  google: { account: "Google", calendar: "Google Calendar" },
  microsoft: { account: "Microsoft", calendar: "Outlook Calendar" },
  unknown: { account: null, calendar: "Calendar" },
};

/* ─────────────────────────────────────────────────────────
 * OAUTH CALLBACK PAGES
 *
 * A plain browser tab, so no app CSS and no network fonts: the Night palette
 * from index.css, the Fraunces stack falling back to New York / Georgia, and
 * a hand-drawn night landscape inlined as SVG to keep the page a few KB.
 *
 *    0ms   copy: opacity 0, 8px down
 *  420ms   copy settled (ease-settle); none under reduced motion
 * ───────────────────────────────────────────────────────── */
const OAUTH_TOKENS = {
  bg: "#0d0d0d",
  fg: "#efe8f2",
  mutedFg: "#a39ea6",
  lavender: "#b4a5f5",
  rose: "#f0a3bf",
  border: "#26252a",
  card: "#141414",
  display: `"Fraunces", "New York", Georgia, serif`,
  ui: `-apple-system, BlinkMacSystemFont, "Geist", "Segoe UI", Roboto, sans-serif`,
  mono: `ui-monospace, "SF Mono", Menlo, Consolas, monospace`,
  ease: "cubic-bezier(0.22, 1, 0.36, 1)",
} as const;

/** Collabute mark: three quarters of a disc and a tab with one soft corner. */
const MARK_SVG = `<svg class="mark" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2H22V7A5 5 0 0 1 17 12H22A10 10 0 1 1 12 2Z" fill="currentColor"/></svg>`;

/** Rolling hills under a night sky, with the pearl from the Home scene. */
const LANDSCAPE_SVG = `<svg class="land" viewBox="0 0 1440 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <defs>
    <radialGradient id="pearl" cx="0.36" cy="0.32" r="0.75">
      <stop offset="0" stop-color="#f6f1f8"/>
      <stop offset="1" stop-color="#8f86a0"/>
    </radialGradient>
    <linearGradient id="meadow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#2b2244"/>
      <stop offset="1" stop-color="#0f0e13"/>
    </linearGradient>
  </defs>
  <path d="M0 214C140 196 250 204 380 192S600 170 760 196 1060 210 1220 188 1380 192 1440 198V420H0Z" fill="#1f1a2c"/>
  <path d="M0 262C200 236 380 232 560 248S900 286 1120 262 1360 232 1440 238V420H0Z" fill="#251e37"/>
  <circle cx="1120" cy="248" r="16" fill="url(#pearl)"/>
  <path d="M0 318C240 284 470 282 700 300S1120 334 1440 296V420H0Z" fill="url(#meadow)"/>
</svg>`;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderPage(input: {
  documentTitle: string;
  tone: "success" | "error";
  eyebrow: string;
  headline: string;
  turn: string;
  body: string;
  detail?: string;
}): string {
  const accent =
    input.tone === "error" ? OAUTH_TOKENS.rose : OAUTH_TOKENS.lavender;
  const detail = input.detail
    ? `<p class="detail">${escapeHtml(input.detail)}</p>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="color-scheme" content="dark">
    <title>${escapeHtml(input.documentTitle)}</title>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html { background: ${OAUTH_TOKENS.bg}; }
      body {
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 48px 24px 30vh;
        font-family: ${OAUTH_TOKENS.ui};
        color: ${OAUTH_TOKENS.fg};
        background:
          radial-gradient(70% 38% at 62% 74%, rgb(180 165 245 / 0.16), transparent 70%),
          radial-gradient(120% 60% at 50% 100%, #2c2246 0%, #17131f 48%, ${OAUTH_TOKENS.bg} 78%);
        -webkit-font-smoothing: antialiased;
        overflow-x: hidden;
      }
      .land {
        position: fixed;
        left: 0;
        right: 0;
        bottom: 0;
        width: 100%;
        height: 34vh;
        min-height: 180px;
        pointer-events: none;
      }
      main {
        position: relative;
        width: 100%;
        max-width: 540px;
        animation: settle 420ms ${OAUTH_TOKENS.ease} both;
      }
      @keyframes settle {
        from { opacity: 0; transform: translateY(8px); }
        to { opacity: 1; transform: none; }
      }
      @media (prefers-reduced-motion: reduce) {
        main { animation: none; }
      }
      .eyebrow {
        display: flex;
        align-items: center;
        gap: 10px;
        font-size: 10.5px;
        line-height: 1;
        font-weight: 600;
        letter-spacing: 0.14em;
        text-transform: uppercase;
        color: ${accent};
      }
      .moon {
        position: fixed;
        top: 12vh;
        right: 14vw;
        width: 22px;
        height: 22px;
        border-radius: 50%;
        box-shadow: inset -6px 3px 0 0 #e6dfeb;
        transform: rotate(-20deg);
        opacity: 0.9;
        pointer-events: none;
      }
      .mark { width: 18px; height: 18px; color: ${OAUTH_TOKENS.fg}; }
      h1 {
        margin-top: 22px;
        font-family: ${OAUTH_TOKENS.display};
        font-weight: 400;
        font-size: 44px;
        line-height: 1.04;
        letter-spacing: -0.025em;
      }
      h1 em { display: block; font-style: italic; color: rgb(239 232 242 / 0.86); }
      .body {
        margin-top: 18px;
        max-width: 400px;
        font-size: 15px;
        line-height: 1.6;
        color: ${OAUTH_TOKENS.mutedFg};
      }
      .detail {
        display: inline-block;
        margin-top: 18px;
        padding: 6px 12px;
        border: 1px solid ${OAUTH_TOKENS.border};
        border-radius: 999px;
        background: ${OAUTH_TOKENS.card};
        font-family: ${OAUTH_TOKENS.mono};
        font-size: 12px;
        color: ${OAUTH_TOKENS.mutedFg};
      }
    </style>
  </head>
  <body>
    <div class="moon" aria-hidden="true"></div>
    ${LANDSCAPE_SVG}
    <main>
      <p class="eyebrow">${MARK_SVG}<span>${escapeHtml(input.eyebrow)}</span></p>
      <h1>${escapeHtml(input.headline)}<em>${escapeHtml(input.turn)}</em></h1>
      <p class="body">${escapeHtml(input.body)}</p>
      ${detail}
    </main>
  </body>
</html>
`;
}

export function renderOAuthSuccessPage(
  provider: OAuthCallbackProvider | undefined
): string {
  const copy = PROVIDER_COPY[provider ?? "unknown"];
  const calendar = provider ? copy.calendar : "your calendar";
  return renderPage({
    documentTitle: "Signed in · Collabute",
    tone: "success",
    eyebrow: copy.calendar,
    headline: copy.account ? `Signed in with ${copy.account}.` : "Signed in.",
    turn: "Back to Collabute.",
    // The code exchange still runs in the app, so don't claim it's connected.
    body: `Collabute is finishing the connection to ${calendar}. You can close this tab and head back to the app.`,
  });
}

export function renderOAuthErrorPage(
  provider: OAuthCallbackProvider | undefined,
  error: string
): string {
  const copy = PROVIDER_COPY[provider ?? "unknown"];
  const calendar = provider ? `your ${copy.calendar}` : "your calendar";
  const declined = error === "access_denied";
  const body = declined
    ? `You chose not to give Collabute access to ${calendar}. To connect it later, start again from Collabute.`
    : `${copy.account ?? "The sign-in page"} didn’t give Collabute access to ${calendar}. Close this tab and try again from Collabute.`;
  return renderPage({
    documentTitle: "Couldn’t connect · Collabute",
    tone: "error",
    eyebrow: copy.calendar,
    headline: declined ? "Access declined." : "That didn’t work.",
    turn: "Nothing was connected.",
    body,
    detail: declined ? undefined : error,
  });
}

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
  private readonly provider: OAuthCallbackProvider | undefined;

  constructor(options: OAuthCallbackServerOptions = {}) {
    this.provider = options.provider;
  }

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
            res.end(renderOAuthErrorPage(this.provider, error));
            clearTimeout(timeout);
            this.stop();
            reject(new Error(`OAuth error: ${error}`));
            return;
          }

          if (!code) {
            res.end(
              renderOAuthErrorPage(
                this.provider,
                "No authorization code received"
              )
            );
            clearTimeout(timeout);
            this.stop();
            reject(new Error("No authorization code received"));
            return;
          }

          // Success
          res.end(renderOAuthSuccessPage(this.provider));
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
