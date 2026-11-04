/**
 * Preload for the Windows voice HUD window (src/main/services/notch/
 * windows-hud.ts). Deliberately narrow: it takes HUD views and levels from
 * main and sends back only the ready signal and action ids, which main
 * checks against the view on screen. Built to hud-preload.js by
 * vite.preload.config.ts.
 */
import { contextBridge, ipcRenderer } from "electron";
import { HUD_CHANNELS, type HudView } from "../shared/windows-hud";

let viewListener: ((view: HudView) => void) | null = null;
let levelListener: ((level: number) => void) | null = null;

ipcRenderer.on(HUD_CHANNELS.view, (_event, view: HudView) => {
  if (view && typeof view === "object") viewListener?.(view);
});
ipcRenderer.on(HUD_CHANNELS.level, (_event, level: unknown) => {
  if (typeof level === "number" && Number.isFinite(level)) {
    levelListener?.(level);
  }
});

const actionId = (id: unknown): string | null =>
  typeof id === "string" && id.length > 0 && id.length <= 200 ? id : null;

contextBridge.exposeInMainWorld("collabuteHud", {
  /** One listener: the page draws every view it's given. */
  onView: (listener: (view: HudView) => void) => {
    if (typeof listener === "function") viewListener = listener;
  },
  onLevel: (listener: (level: number) => void) => {
    if (typeof listener === "function") levelListener = listener;
  },
  ready: () => ipcRenderer.send(HUD_CHANNELS.ready),
  /** The action id under the pointer, or null; clicks fall through without one. */
  hover: (id: unknown) => ipcRenderer.send(HUD_CHANNELS.hover, actionId(id)),
  action: (id: unknown) => {
    const valid = actionId(id);
    if (valid) ipcRenderer.send(HUD_CHANNELS.action, valid);
  },
});
