import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  type NativeImage,
} from "electron";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import {
  dictationDayKey,
  type DictationStats,
} from "../../shared/dictation-stats";
import {
  parseFlowInsights,
  type FlowInsights,
} from "../../shared/flow-insights";
import {
  buildPosterSpec,
  isYearInReviewChapter,
  parseYearInReview2026,
  POSTER_HEIGHT,
  POSTER_WIDTH,
  YEAR_IN_REVIEW_YEAR,
  type PosterSpec,
  type YearInReview2026,
  type YearInReviewData,
  type YearInReviewShareResult,
} from "../../shared/year-in-review";
import { computeLocalFlowYear } from "../../shared/year-in-review-flow";
import { sampleYearInReview } from "../../shared/year-in-review-sample";
import { IPC_CHANNELS } from "../../shared/types";
import { tMain } from "../i18n";
import {
  createFetchWithAuthRetry,
  type ApiFetch,
} from "../lib/fetch-with-auth-retry";
import type { AuthService } from "../services/auth";
import type { IpcHandlerRegistry } from "../utils/ipc-handler-registry";

/** The poster window's preload, built by vite.preload.config.ts next to preload.js. */
export const YEAR_IN_REVIEW_POSTER_PRELOAD_FILE =
  "year-in-review-poster-preload.js";

const REQUEST_TIMEOUT_MS = 15_000;
/** The poster window loads the renderer, fonts and one background; this is plenty. */
const POSTER_TIMEOUT_MS = 20_000;

interface YearInReviewDeps {
  registry: Pick<IpcHandlerRegistry, "registerHandler" | "cleanupWindow">;
  auth: AuthService;
  /** Pooled fetch (Electron's net.fetch); auth and the 401 retry are added here. */
  fetch: ApiFetch;
  baseUrl: () => string;
  isOffline: () => boolean;
  /** This Mac's dictation counters. */
  loadStats: () => DictationStats | null;
  isPackaged: () => boolean;
  /** The poster window's own preload (year-in-review-poster-preload.js): only its spec and ready signal. */
  posterPreloadPath: () => string;
  /** The renderer's index.html with `query` appended (dev server or collabute-app://). */
  rendererUrl: (query: string) => string;
}

const headers = { Accept: "application/json" };

/**
 * "Your 2026 in Collabute". One call merges the gateway's year (meetings, people, talk, action items, Flow
 * apps) with this Mac's Flow word counts and the speed from Flow insights. Local counts never leave the
 * Mac. Share posters are drawn in an offscreen window and only ever copied or saved here; nothing is uploaded.
 */
export function registerYearInReviewHandlers(deps: YearInReviewDeps): void {
  const apiFetch = createFetchWithAuthRetry(deps.auth, (input, init) =>
    deps.fetch(input, {
      ...init,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
  );

  const getJson = async (url: string): Promise<unknown> => {
    try {
      const response = await apiFetch(url, { headers });
      // 404 (not deployed yet), 401 (signed out) and the rest all mean "no server data".
      if (!response.ok) {
        void response.body?.cancel().catch(() => undefined);
        return null;
      }
      return await response.json();
    } catch (error) {
      if (!(error instanceof Error && error.message === "Not authenticated")) {
        console.warn(
          "[YearInReview] request failed:",
          url.replace(/\?.*$/, ""),
          error
        );
      }
      return null;
    }
  };

  const fetchServer = async (): Promise<YearInReview2026 | null> => {
    if (deps.isOffline()) return null;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    return parseYearInReview2026(
      await getJson(
        `${deps.baseUrl()}/api/year-in-review/${YEAR_IN_REVIEW_YEAR}?tz=${encodeURIComponent(tz)}`
      )
    );
  };

  const fetchInsights = async (): Promise<FlowInsights | null> =>
    deps.isOffline()
      ? null
      : parseFlowInsights(await getJson(`${deps.baseUrl()}/api/flow/insights`));

  const sampleAllowed = () => !deps.isPackaged();

  /** The last year shown, so a poster is built from the same numbers the user saw. */
  let lastData: YearInReviewData | null = null;
  // Someone else's year must never become a poster after a sign-out or an account switch.
  const forget = () => {
    lastData = null;
  };
  deps.auth.on("logout", forget);
  deps.auth.on("accountSwitched", forget);

  deps.registry.registerHandler(
    IPC_CHANNELS.YEAR_IN_REVIEW_GET,
    async (_event, options: unknown): Promise<YearInReviewData> => {
      const wantsSample =
        (options as { sample?: unknown } | null)?.sample === true ||
        process.env.COLLABUTE_YEAR_IN_REVIEW_SAMPLE === "1";
      if (wantsSample && sampleAllowed()) {
        lastData = sampleYearInReview();
        return lastData;
      }
      const [server, insights] = await Promise.all([
        fetchServer(),
        fetchInsights(),
      ]);
      let stats: DictationStats | null = null;
      try {
        stats = deps.loadStats();
      } catch (error) {
        console.warn("[YearInReview] Could not read dictation stats:", error);
      }
      const flow = computeLocalFlowYear({
        stats,
        serverDays: insights?.days ?? [],
        serverTotal: insights?.totalWords ?? 0,
        today: dictationDayKey(new Date()),
        year: YEAR_IN_REVIEW_YEAR,
      });
      const speed =
        insights && (insights.wpm !== null || insights.wpmPercentile !== null)
          ? { wpm: insights.wpm, percentile: insights.wpmPercentile }
          : null;
      lastData = { server, flow, speed };
      return lastData;
    }
  );

  // ---- Posters ----

  let pending: {
    webContentsId: number;
    spec: PosterSpec;
    ready: () => void;
  } | null = null;
  let queue: Promise<unknown> = Promise.resolve();

  deps.registry.registerHandler(
    IPC_CHANNELS.YEAR_IN_REVIEW_POSTER_SPEC,
    (event) =>
      pending && event.sender.id === pending.webContentsId ? pending.spec : null
  );

  deps.registry.registerHandler(
    IPC_CHANNELS.YEAR_IN_REVIEW_POSTER_READY,
    (event) => {
      if (pending && event.sender.id === pending.webContentsId) pending.ready();
      return true;
    }
  );

  const capture = async (
    window: BrowserWindow,
    ready: Promise<void>,
    frame: () => NativeImage | null
  ): Promise<NativeImage | null> => {
    await window.loadURL(deps.rendererUrl("overlay=year-in-review-poster"));
    await ready;
    // One more frame after the page says it's drawn.
    await new Promise((resolve) => setTimeout(resolve, 120));
    let image = await window.webContents.capturePage();
    const last = frame();
    if (image.isEmpty() && last) image = last;
    if (image.isEmpty()) return null;
    const size = image.getSize();
    if (size.width !== POSTER_WIDTH || size.height !== POSTER_HEIGHT) {
      image = image.resize({
        width: POSTER_WIDTH,
        height: POSTER_HEIGHT,
        quality: "best",
      });
    }
    return image;
  };

  /**
   * Loads, waits for and captures the poster, all under one timeout. On a timeout the window is destroyed,
   * which also ends a hung load, so the share queue always moves on.
   */
  const renderPoster = async (
    spec: PosterSpec
  ): Promise<NativeImage | null> => {
    const window = new BrowserWindow({
      show: false,
      width: POSTER_WIDTH,
      height: POSTER_HEIGHT,
      useContentSize: true,
      enableLargerThanScreen: true,
      frame: false,
      webPreferences: {
        preload: deps.posterPreloadPath(),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        offscreen: { deviceScaleFactor: 1 },
      },
    });
    const webContentsId = window.webContents.id;
    let lastFrame: NativeImage | null = null;
    window.webContents.on("paint", (_event, _dirty, image) => {
      lastFrame = image;
    });
    window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    window.webContents.on("will-navigate", (event) => event.preventDefault());

    const ready = new Promise<void>((resolve) => {
      pending = { webContentsId, spec, ready: resolve };
    });
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error("Poster timed out")),
        POSTER_TIMEOUT_MS
      );
    });
    const work = capture(window, ready, () => lastFrame);
    // A load that fails after the timeout (the window is gone by then) has nobody waiting on it.
    work.catch(() => undefined);
    try {
      return await Promise.race([work, timeout]);
    } finally {
      clearTimeout(timer);
      if (pending?.webContentsId === webContentsId) pending = null;
      if (!window.isDestroyed()) window.destroy();
      deps.registry.cleanupWindow(webContentsId);
    }
  };

  deps.registry.registerHandler(
    IPC_CHANNELS.YEAR_IN_REVIEW_SHARE,
    (
      event,
      chapter: unknown,
      action: unknown
    ): Promise<YearInReviewShareResult> => {
      const run = async (): Promise<YearInReviewShareResult> => {
        if (
          !isYearInReviewChapter(chapter) ||
          (action !== "copy" && action !== "save") ||
          !lastData
        ) {
          return { ok: false, error: "unavailable" };
        }
        const spec = buildPosterSpec(chapter, lastData);
        if (!spec) return { ok: false, error: "unavailable" };
        let image: NativeImage | null;
        try {
          image = await renderPoster(spec);
        } catch (error) {
          console.warn("[YearInReview] Poster failed:", error);
          return { ok: false, error: "failed" };
        }
        if (!image) return { ok: false, error: "failed" };
        if (action === "copy") {
          clipboard.writeImage(image);
          return { ok: true };
        }
        const options = {
          title: tMain("Save file"),
          defaultPath: path.join(
            app.getPath("downloads"),
            `collabute-${YEAR_IN_REVIEW_YEAR}-${chapter}.png`
          ),
          filters: [{ name: "PNG", extensions: ["png"] }],
        };
        const owner = BrowserWindow.fromWebContents(event.sender);
        const destination = owner
          ? await dialog.showSaveDialog(owner, options)
          : await dialog.showSaveDialog(options);
        if (destination.canceled || !destination.filePath)
          return { ok: false, error: "canceled" };
        try {
          await writeFile(destination.filePath, image.toPNG());
        } catch (error) {
          console.warn("[YearInReview] Save failed:", error);
          return { ok: false, error: "failed" };
        }
        return { ok: true };
      };
      // One poster window at a time.
      const result = queue.then(run, run);
      queue = result.catch(() => undefined);
      return result;
    }
  );
}
