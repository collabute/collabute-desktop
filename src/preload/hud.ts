/**
 * Preload for the Windows voice HUD window (src/main/services/notch/
 * windows-hud.ts). Deliberately narrow: it takes HUD views and levels from
 * main (and where the pointer is with each view) and sends back only the
 * ready signal, the hovered id and action ids, which main
 * checks against the view on screen. Built to hud-preload.js by
 * vite.preload.config.ts.
 */
import { contextBridge, ipcRenderer } from "electron";
import { HUD_CHANNELS, type HudView } from "../shared/windows-hud";

const actionId = (id: unknown): string | null =>
  typeof id === "string" && id.length > 0 && id.length <= 200 ? id : null;

let viewListener: ((view: HudView) => void) | null = null;
let levelListener: ((level: number) => void) | null = null;
let pressedListener: ((id: string) => void) | null = null;
let pointerListener: ((point: { x: number; y: number } | null) => void) | null =
  null;

ipcRenderer.on(HUD_CHANNELS.view, (_event, view: HudView) => {
  if (view && typeof view === "object") viewListener?.(view);
});
ipcRenderer.on(HUD_CHANNELS.pointer, (_event, point: unknown) => {
  const valid =
    point !== null &&
    typeof point === "object" &&
    Number.isFinite((point as { x?: unknown }).x) &&
    Number.isFinite((point as { y?: unknown }).y)
      ? {
          x: (point as { x: number }).x,
          y: (point as { y: number }).y,
        }
      : null;
  pointerListener?.(valid);
});
ipcRenderer.on(HUD_CHANNELS.pressed, (_event, id: unknown) => {
  const valid = actionId(id);
  if (valid) pressedListener?.(valid);
});
ipcRenderer.on(HUD_CHANNELS.level, (_event, level: unknown) => {
  if (typeof level === "number" && Number.isFinite(level)) {
    levelListener?.(level);
  }
});

contextBridge.exposeInMainWorld("collabuteHud", {
  /** One listener: the page draws every view it's given. */
  onView: (listener: (view: HudView) => void) => {
    if (typeof listener === "function") viewListener = listener;
  },
  onLevel: (listener: (level: number) => void) => {
    if (typeof listener === "function") levelListener = listener;
  },
  /** A press landed on this id (Windows never shows the page the press). */
  onPressed: (listener: (id: string) => void) => {
    if (typeof listener === "function") pressedListener = listener;
  },
  /** Where the pointer really is, sent before each view; null when off the window. */
  onPointer: (listener: (point: { x: number; y: number } | null) => void) => {
    if (typeof listener === "function") pointerListener = listener;
  },
  ready: () => ipcRenderer.send(HUD_CHANNELS.ready),
  /** The action id under the pointer, or null; clicks fall through without one. */
  hover: (id: unknown) => ipcRenderer.send(HUD_CHANNELS.hover, actionId(id)),
  action: (id: unknown) => {
    const valid = actionId(id);
    if (valid) ipcRenderer.send(HUD_CHANNELS.action, valid);
  },
});
