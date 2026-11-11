import { app, BrowserWindow, clipboard, dialog, nativeImage } from "electron";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import {
  parseFlowInsights,
  parseFlowLeaderboard,
  parseFlowPreferences,
  type FlowResult,
} from "../../shared/flow-insights";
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
/** Share cards are 1200×630 PNGs; anything far bigger isn't one. */
const MAX_CARD_BYTES = 8 * 1024 * 1024;

/** Flow insights, the team leaderboard and its opt-out, and the share card (Dictation page). */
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
}
