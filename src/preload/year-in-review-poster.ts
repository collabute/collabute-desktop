/**
 * Preload for the offscreen year-in-review poster window (src/main/ipc/year-in-review.ts). Deliberately
 * narrow: the page can only ask for the poster it should draw and say when it's drawn. Built to
 * year-in-review-poster-preload.js by vite.preload.config.ts.
 */
import { contextBridge, ipcRenderer } from "electron";
import { YEAR_IN_REVIEW_POSTER_CHANNELS } from "../shared/year-in-review-channels";

contextBridge.exposeInMainWorld("collabutePoster", {
  spec: (): Promise<unknown> =>
    ipcRenderer.invoke(YEAR_IN_REVIEW_POSTER_CHANNELS.spec),
  ready: (): Promise<boolean> =>
    ipcRenderer.invoke(YEAR_IN_REVIEW_POSTER_CHANNELS.ready),
});
