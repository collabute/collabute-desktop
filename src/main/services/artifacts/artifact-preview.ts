import {
  BrowserWindow,
  session,
  type Session,
  type WebContents,
} from "electron";
import { randomUUID } from "node:crypto";

/**
 * Agent-written HTML is untrusted (it can carry text from web pages, email,
 * or MCP results). Previews load from this scheme: a separate origin with a
 * CSP that allows no network, and frames the renderer sandboxes further.
 */
export const ARTIFACT_SCHEME = "collabute-artifact";

/** Standard + secure for a real origin. No CSP bypass, no fetch, no CORS. */
export const ARTIFACT_SCHEME_PRIVILEGES = {
  scheme: ARTIFACT_SCHEME,
  privileges: { standard: true, secure: true },
} as const;

const ARTIFACT_CSP =
  "default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; font-src data:; script-src 'unsafe-inline'";

// Spec limit for sources is 2 MB; leave room for multi-byte text.
const MAX_PREVIEW_CHARS = 4 * 1024 * 1024;
const TOKEN_PATTERN = /^[a-z0-9-]{16,64}$/;

export function isArtifactUrl(url: string | undefined | null): boolean {
  return Boolean(url?.startsWith(`${ARTIFACT_SCHEME}:`));
}

// The CSP blocks navigating away, but a blocked navigation still swaps the
// frame for an error page. Drop link clicks that would leave the page;
// in-page anchors (#section) keep working.
const LINK_GUARD = `<script>document.addEventListener("click",function(e){var a=e.target instanceof Element&&e.target.closest("a[href]");if(a&&!(a.getAttribute("href")||"").startsWith("#"))e.preventDefault()},true)</script>`;

/** Insert the link guard after <head> or <html>, never before a doctype. */
export function withLinkGuard(html: string): string {
  const anchor = /<head[^>]*>/i.exec(html) ?? /<html[^>]*>/i.exec(html);
  if (anchor) {
    const at = anchor.index + anchor[0].length;
    return html.slice(0, at) + LINK_GUARD + html.slice(at);
  }
  const doctype = /^\s*<!doctype[^>]*>/i.exec(html);
  const at = doctype ? doctype[0].length : 0;
  return html.slice(0, at) + LINK_GUARD + html.slice(at);
}

function htmlResponse(html: string, frameAncestors: string): Response {
  return new Response(withLinkGuard(html), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": `${ARTIFACT_CSP}; frame-ancestors ${frameAncestors}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}

function serve(
  target: Session,
  lookup: (token: string) => string | undefined,
  frameAncestors: string
): void {
  target.protocol.handle(ARTIFACT_SCHEME, (request) => {
    const html = lookup(new URL(request.url).hostname);
    return html === undefined
      ? new Response("Not found", { status: 404 })
      : htmlResponse(html, frameAncestors);
  });
}

/** In-memory HTML per preview token, owned by the renderer that set it. */
class ArtifactPreviewStore {
  private readonly previews = new Map<
    string,
    { html: string; owner: number }
  >();
  private readonly watched = new Set<number>();

  set(owner: WebContents, token: string, html: string): void {
    if (!TOKEN_PATTERN.test(token)) throw new Error("Invalid preview token.");
    if (typeof html !== "string" || html.length > MAX_PREVIEW_CHARS)
      throw new Error("This preview is too large to show.");
    const existing = this.previews.get(token);
    if (existing && existing.owner !== owner.id)
      throw new Error("Invalid preview token.");
    this.previews.set(token, { html, owner: owner.id });
    if (!this.watched.has(owner.id)) {
      this.watched.add(owner.id);
      const ownerId = owner.id;
      owner.once("destroyed", () => {
        this.watched.delete(ownerId);
        for (const [key, entry] of this.previews)
          if (entry.owner === ownerId) this.previews.delete(key);
      });
    }
  }

  release(owner: WebContents, token: string): void {
    if (this.previews.get(token)?.owner === owner.id)
      this.previews.delete(token);
  }

  get(token: string): string | undefined {
    return this.previews.get(token)?.html;
  }
}

export const artifactPreviews = new ArtifactPreviewStore();

/**
 * Serve previews to the app's windows. `appOrigins` are the only pages that
 * may frame them (frame-ancestors).
 */
export function registerArtifactProtocol(appOrigins: string[]): void {
  serve(
    session.defaultSession,
    (token) => artifactPreviews.get(token),
    appOrigins.join(" ")
  );
}

/**
 * Preview frames may not leave the scheme: links and scripted navigations
 * to the web are dropped. Popups are already blocked by the frame sandbox.
 */
export function guardArtifactFrames(contents: WebContents): void {
  contents.on("will-frame-navigate", (event) => {
    if (event.isMainFrame || isArtifactUrl(event.url)) return;
    if (isArtifactUrl(event.frame?.url) || isArtifactUrl(event.initiator?.url))
      event.preventDefault();
  });
}

const PRINT_PARTITION = "collabute-artifact-print";
const PRINT_TIMEOUT_MS = 60_000;
let printSession: Session | null = null;
const printJobs = new Map<string, string>();

function getPrintSession(): Session {
  if (printSession) return printSession;
  // In-memory partition: no cookies, cache, or storage shared with the app.
  const target = session.fromPartition(PRINT_PARTITION, { cache: false });
  target.webRequest.onBeforeRequest((details, callback) => {
    const allowed =
      isArtifactUrl(details.url) || details.url.startsWith("data:");
    callback({ cancel: !allowed });
  });
  target.setPermissionRequestHandler((_contents, _permission, callback) =>
    callback(false)
  );
  serve(target, (token) => printJobs.get(token), "'none'");
  printSession = target;
  return target;
}

/**
 * Print agent HTML to PDF locally, for PDFs stored without a rendered file.
 * The window is hidden, sandboxed, has no preload, and its session blocks
 * every request except the artifact scheme and data: URLs.
 */
export async function printArtifactHtmlToPdf(html: string): Promise<Buffer> {
  const token = randomUUID();
  printJobs.set(token, html);
  const window = new BrowserWindow({
    show: false,
    webPreferences: {
      session: getPrintSession(),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      javascript: true,
      webSecurity: true,
      spellcheck: false,
    },
  });
  const contents = window.webContents;
  contents.setWindowOpenHandler(() => ({ action: "deny" }));
  contents.on("will-navigate", (event) => event.preventDefault());
  guardArtifactFrames(contents);

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      contents.loadURL(`${ARTIFACT_SCHEME}://${token}/`),
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("Printing the PDF timed out.")),
          PRINT_TIMEOUT_MS
        );
      }),
    ]);
    return await contents.printToPDF({
      printBackground: true,
      preferCSSPageSize: true,
    });
  } finally {
    clearTimeout(timer);
    printJobs.delete(token);
    if (!window.isDestroyed()) window.destroy();
  }
}
