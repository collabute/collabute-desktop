import { app, BrowserWindow, clipboard, dialog, nativeImage, shell } from "electron";
import { createWriteStream } from "node:fs";
import { rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import {
  parseFlowInsights,
  parseFlowLeaderboard,
  parseFlowPreferences,
  type FlowResult,
} from "../../shared/flow-insights";
import {
  filenameFromContentDisposition,
  parseTeamUsage,
  teamUsageCsvColumns,
  teamUsageSearch,
  type TeamUsageExportResult,
} from "../../shared/flow-team-usage";
import { IPC_CHANNELS } from "../../shared/types";
import { tMain } from "../i18n";
import { createFetchWithAuthRetry, type ApiFetch } from "../lib/fetch-with-auth-retry";
import type { AuthService } from "../services/auth";
import type { IpcHandlerRegistry } from "../utils/ipc-handler-registry";

interface FlowInsightsDeps {
  registry: Pick<IpcHandlerRegistry, "registerHandler">;
  auth: AuthService;
  /** Pooled fetch (Electron's net.fetch); auth and the 401 retry are added here. */
  fetch: ApiFetch;
  baseUrl: () => string;
  isOffline: () => boolean;
}

const REQUEST_TIMEOUT_MS = 15_000;
/** The team usage CSV is capped at 100k rows (a few MB). */
const EXPORT_TIMEOUT_MS = 5 * 60_000;
/** Share cards are 1200×630 PNGs; anything far bigger isn't one. */
const MAX_CARD_BYTES = 8 * 1024 * 1024;

/** Flow insights, the team leaderboard and its opt-out, the share card, and admins' team usage (Dictation page). */
export function registerFlowInsightsHandlers({ registry, auth, fetch, baseUrl, isOffline }: FlowInsightsDeps): void {
  // Each attempt (the first and the one after a 401 refresh) gets its own timeout.
  const apiFetch = createFetchWithAuthRetry(auth, (input, init) =>
    fetch(input, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
  );
  const request = async <T>(
    route: string,
    parse: (value: unknown) => T | null,
    init?: RequestInit
  ): Promise<FlowResult<T>> => {
    if (isOffline()) return { ok: false, error: "offline" };
    try {
      const response = await apiFetch(`${baseUrl()}/api/flow/${route}`, {
        ...init,
        headers: { Accept: "application/json", "Content-Type": "application/json" },
      });
      if (response.status === 401) return { ok: false, error: "signed_out" };
      if (response.status === 403) return { ok: false, error: "forbidden" };
      const data = response.ok ? parse(await response.json()) : null;
      return data ? { ok: true, data } : { ok: false, error: "failed" };
    } catch (error) {
      if (error instanceof Error && error.message === "Not authenticated") {
        return { ok: false, error: "signed_out" };
      }
      console.warn(`[Flow] ${route} failed:`, error);
      return { ok: false, error: "failed" };
    }
  };

  registry.registerHandler(IPC_CHANNELS.FLOW_GET_INSIGHTS, () => request("insights", parseFlowInsights));

  registry.registerHandler(IPC_CHANNELS.FLOW_GET_LEADERBOARD, (_, period: unknown) =>
    request(`leaderboard?period=${period === "all" ? "all" : "week"}`, parseFlowLeaderboard)
  );

  registry.registerHandler(IPC_CHANNELS.FLOW_SET_PREFERENCES, (_, hidden: unknown) =>
    typeof hidden === "boolean"
      ? request("preferences", parseFlowPreferences, {
          method: "PATCH",
          body: JSON.stringify({ flowLeaderboardHidden: hidden }),
        })
      : Promise.resolve({ ok: false, error: "failed" } as const)
  );

  registry.registerHandler(
    IPC_CHANNELS.FLOW_SHARE_CARD,
    async (event, png: unknown, action: unknown): Promise<boolean> => {
      if (!(png instanceof Uint8Array) || png.byteLength === 0 || png.byteLength > MAX_CARD_BYTES) return false;
      const bytes = Buffer.from(png);
      if (action === "copy") {
        const image = nativeImage.createFromBuffer(bytes);
        if (image.isEmpty()) return false;
        clipboard.writeImage(image);
        return true;
      }
      const options = {
        title: tMain("Save file"),
        defaultPath: path.join(app.getPath("downloads"), "collabute-flow.png"),
        filters: [{ name: "PNG", extensions: ["png"] }],
      };
      const owner = BrowserWindow.fromWebContents(event.sender);
      const destination = owner ? await dialog.showSaveDialog(owner, options) : await dialog.showSaveDialog(options);
      if (destination.canceled || !destination.filePath) return false;
      await writeFile(destination.filePath, bytes);
      return true;
    }
  );

  registry.registerHandler(IPC_CHANNELS.FLOW_GET_TEAM_USAGE, (_, query: unknown) =>
    request(`team-usage?${teamUsageSearch(query)}`, parseTeamUsage)
  );

  let lastExport: string | null = null;
  registry.registerHandler(
    IPC_CHANNELS.FLOW_EXPORT_TEAM_USAGE,
    async (event, query: unknown, columns: unknown): Promise<TeamUsageExportResult> => {
      const picked = teamUsageCsvColumns(Array.isArray(columns) ? columns : []);
      if (!picked) return { ok: false, error: "failed" };
      if (isOffline()) return { ok: false, error: "offline" };
      // Each attempt has REQUEST_TIMEOUT_MS until headers; the body then gets EXPORT_TIMEOUT_MS once saving starts.
      const controller = new AbortController();
      let timer: NodeJS.Timeout | undefined;
      const exportFetch = createFetchWithAuthRetry(auth, (input, init) => {
        timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
        return fetch(input, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
      });
      let response: Response;
      try {
        response = await exportFetch(`${baseUrl()}/api/flow/team-usage.csv?${teamUsageSearch(query, picked)}`, {
          headers: { Accept: "text/csv" },
        });
      } catch (error) {
        if (error instanceof Error && error.message === "Not authenticated") return { ok: false, error: "signed_out" };
        console.warn("[Flow] team-usage.csv failed:", error);
        return { ok: false, error: "failed" };
      }
      const discard = () => void response.body?.cancel().catch(() => undefined);
      if (!response.ok || !response.body) {
        discard();
        if (response.status === 401) return { ok: false, error: "signed_out" };
        return { ok: false, error: response.status === 403 ? "forbidden" : "failed" };
      }
      const filename = filenameFromContentDisposition(response.headers.get("content-disposition"));
      const options = {
        title: tMain("Save file"),
        defaultPath: path.join(app.getPath("downloads"), filename),
        filters: [{ name: "CSV", extensions: ["csv"] }],
      };
      const owner = BrowserWindow.fromWebContents(event.sender);
      const destination = owner ? await dialog.showSaveDialog(owner, options) : await dialog.showSaveDialog(options);
      if (destination.canceled || !destination.filePath) {
        discard();
        return { ok: false, error: "canceled" };
      }
      timer = setTimeout(() => controller.abort(), EXPORT_TIMEOUT_MS);
      try {
        await pipeline(Readable.fromWeb(response.body as WebReadableStream), createWriteStream(destination.filePath));
      } catch (error) {
        console.warn("[Flow] team-usage.csv download failed:", error);
        await rm(destination.filePath, { force: true }).catch(() => undefined);
        return { ok: false, error: "failed" };
      } finally {
        clearTimeout(timer);
      }
      lastExport = destination.filePath;
      return {
        ok: true,
        filename: path.basename(destination.filePath),
        truncated: response.headers.get("x-flow-csv-truncated") === "true",
      };
    }
  );

  // Only the file this app just saved; the renderer never passes a path.
  registry.registerHandler(IPC_CHANNELS.FLOW_SHOW_TEAM_USAGE_EXPORT, () => {
    if (!lastExport) return false;
    shell.showItemInFolder(lastExport);
    return true;
  });
}
